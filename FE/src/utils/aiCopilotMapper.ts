import type {
  AiCopilotSource,
  AiGeneratedAssignmentEntity,
  AiGradeSuggestionEntity,
  AssignmentCriterionEntity,
} from '@domain/entities/Assignment';
import { formatScore, roundTwo } from '@utils/assignmentGrading';

export interface MappedEditableCriterion {
  key: string;
  name: string;
  description: string;
  maxScoreText: string;
}

export interface MappedGradingFormState {
  rawScoreText: string;
  criterionInputs: Record<string, { scoreText: string; comment: string }>;
  mentorFeedback: string;
  strengths: string;
  improvements: string;
}

/**
 * Chuyển danh sách tiêu chí từ AI Co-pilot sang mảng chỉnh sửa được trong BaremEditor.
 */
export function mapAiDraftToCriteria(
  draft: AiGeneratedAssignmentEntity,
  seed: number = Date.now()
): MappedEditableCriterion[] {
  if (!Array.isArray(draft.criteria)) return [];
  return draft.criteria
    .filter((c) => Boolean(c?.name && c.name.trim()))
    .slice(0, 6)
    .map((c, idx) => ({
      key: `ai_${seed}_${idx}`,
      name: c.name.trim(),
      description: (c.description || '').trim(),
      maxScoreText: formatScore(Math.max(0.5, roundTwo(Number(c.maxScore) || 2.5))),
    }));
}

/**
 * Ánh xạ gợi ý chấm điểm từ AI Co-pilot sang state form của GradingPanel,
 * luôn kẹp điểm an toàn trong [0, maxScore] để không bao giờ vượt giới hạn.
 */
export function mapAiGradeToFormState(
  suggestion: AiGradeSuggestionEntity,
  criteria: AssignmentCriterionEntity[],
  maxScore: number
): MappedGradingFormState {
  const safeMax = Number.isFinite(maxScore) && maxScore > 0 ? maxScore : 10;
  const clampedRaw = roundTwo(Math.max(0, Math.min(safeMax, Number(suggestion.suggestedRawScore) || 0)));

  const byId = new Map(
    (suggestion.criterionSuggestions ?? []).map((item) => [item.criterionId, item])
  );
  const criterionInputs: Record<string, { scoreText: string; comment: string }> = {};
  for (const crit of criteria) {
    const found = byId.get(crit.id);
    if (found) {
      const clampedCrit = roundTwo(
        Math.max(0, Math.min(crit.maxScore, Number(found.suggestedScore) || 0))
      );
      criterionInputs[crit.id] = {
        scoreText: formatScore(clampedCrit),
        comment: (found.comment || '').trim(),
      };
    } else {
      criterionInputs[crit.id] = { scoreText: '', comment: '' };
    }
  }

  return {
    rawScoreText: formatScore(clampedRaw),
    criterionInputs,
    mentorFeedback: (suggestion.mentorFeedback || '').trim(),
    strengths: (suggestion.strengths || '').trim(),
    improvements: (suggestion.improvements || '').trim(),
  };
}

/**
 * Trả về nhãn nguồn minh bạch để hiển thị cho Mentor (Gemini thật hay Gợi ý mẫu nội bộ).
 */
export function getAiSourceMeta(source: AiCopilotSource, model?: string): {
  isGemini: boolean;
  badgeText: string;
  caption: string;
} {
  if (source === 'GEMINI') {
    return {
      isGemini: true,
      badgeText: 'Gemini AI',
      caption: model ? `Được tạo bởi ${model}` : 'Được tạo bởi Gemini AI',
    };
  }
  return {
    isGemini: false,
    badgeText: 'Gợi ý thông minh',
    caption: 'Tạo bởi bộ phân tích mẫu HourLink (chưa bật GEMINI_API_KEY)',
  };
}
