import {
  getAiSourceMeta,
  mapAiDraftToCriteria,
  mapAiGradeToFormState,
} from '@utils/aiCopilotMapper';
import type {
  AiGeneratedAssignmentEntity,
  AiGradeSuggestionEntity,
  AssignmentCriterionEntity,
} from '@domain/entities/Assignment';

describe('aiCopilotMapper', () => {
  it('chuyển đổi tối đa 6 tiêu chí từ AI draft và đảm bảo điểm tối thiểu 0.5', () => {
    const draft: AiGeneratedAssignmentEntity = {
      title: 'Bài tập React',
      description: 'Xây dựng ứng dụng nhỏ',
      assignmentType: 'PRACTICE',
      gradingMode: 'CRITERIA_SUM',
      maxScore: 10,
      passingScore: 5,
      source: 'GEMINI',
      model: 'gemini-2.0-flash',
      criteria: [
        { name: '  Chức năng  ', description: ' Chạy đúng ', maxScore: 4 },
        { name: 'Code sạch', maxScore: 0.1 },
        { name: '   ', maxScore: 2 },
        { name: 'Mục 3', maxScore: 1.5 },
        { name: 'Mục 4', maxScore: 1.5 },
        { name: 'Mục 5', maxScore: 1 },
        { name: 'Mục 6', maxScore: 1 },
        { name: 'Mục 7 (vượt giới hạn)', maxScore: 1 },
      ],
    };

    const mapped = mapAiDraftToCriteria(draft, 100);
    expect(mapped).toHaveLength(6);
    expect(mapped[0]).toEqual({
      key: 'ai_100_0',
      name: 'Chức năng',
      description: 'Chạy đúng',
      maxScoreText: '4',
    });
    expect(mapped[1].maxScoreText).toBe('0.5');
  });

  it('kẹp điểm gợi ý từ AI trong khoảng hợp lệ [0, maxScore] và khớp đúng criterionId', () => {
    const criteria: AssignmentCriterionEntity[] = [
      { id: 'c1', orderIndex: 1, name: 'Phát âm', maxScore: 4 },
      { id: 'c2', orderIndex: 2, name: 'Ngữ pháp', maxScore: 6 },
    ];
    const suggestion: AiGradeSuggestionEntity = {
      suggestedRawScore: 15, // vượt maxScore 10 → kẹp về 10
      suggestedNormalizedScore: 10,
      criterionSuggestions: [
        { criterionId: 'c1', criterionName: 'Phát âm', criterionMaxScore: 4, suggestedScore: 5.5, comment: ' Rõ ràng ' },
        { criterionId: 'c2', criterionName: 'Ngữ pháp', criterionMaxScore: 6, suggestedScore: -1, comment: 'Cần ôn lại' },
      ],
      mentorFeedback: '  Bài làm có cố gắng  ',
      strengths: '  Đúng hạn  ',
      improvements: '  Luyện thêm ngữ pháp  ',
      source: 'GEMINI',
      model: 'gemini-2.0-flash',
    };

    const form = mapAiGradeToFormState(suggestion, criteria, 10);
    expect(form.rawScoreText).toBe('10');
    expect(form.criterionInputs.c1).toEqual({ scoreText: '4', comment: 'Rõ ràng' });
    expect(form.criterionInputs.c2).toEqual({ scoreText: '0', comment: 'Cần ôn lại' });
    expect(form.mentorFeedback).toBe('Bài làm có cố gắng');
    expect(form.strengths).toBe('Đúng hạn');
    expect(form.improvements).toBe('Luyện thêm ngữ pháp');
  });

  it('hiển thị nhãn nguồn minh bạch giữa GEMINI và RULE_BASED', () => {
    const gemini = getAiSourceMeta('GEMINI', 'gemini-2.0-flash');
    expect(gemini.isGemini).toBe(true);
    expect(gemini.badgeText).toBe('Gemini AI');
    expect(gemini.caption).toContain('gemini-2.0-flash');

    const rule = getAiSourceMeta('RULE_BASED');
    expect(rule.isGemini).toBe(false);
    expect(rule.badgeText).toBe('Gợi ý thông minh');
    expect(rule.caption).toContain('GEMINI_API_KEY');
  });
});
