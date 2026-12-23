import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { showAppAlert } from '@components/AppAlertModal';
import type {
  AssignmentCriterionEntity,
  AssignmentEntity,
  AssignmentSubmissionEntity,
} from '@domain/entities/Assignment';
import type { GradeSubmissionPayload } from '@api/assignment';
import {
  formatScore,
  getGradeMeta,
  normalizeToTen,
  parseDecimalInput,
  roundTwo,
  sumBaremScores,
} from '@utils/assignmentGrading';
import { getAiSourceMeta, mapAiGradeToFormState } from '@utils/aiCopilotMapper';

interface Props {
  assignment: AssignmentEntity;
  criteria: AssignmentCriterionEntity[];
  submission: AssignmentSubmissionEntity;
  isRegrade?: boolean;
  saving: boolean;
  onSubmitGrade: (payload: GradeSubmissionPayload) => Promise<void>;
  onCancelRegrade?: () => void;
}

const QUICK_SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function GradingPanel({
  assignment,
  criteria,
  submission,
  isRegrade = false,
  saving,
  onSubmitGrade,
  onCancelRegrade,
}: Props) {
  const { colors, isDark } = useTheme();
  const isBarem = assignment.gradingMode === 'CRITERIA_SUM' && criteria.length > 0;
  const maxScore = assignment.maxScore || 10;
  const passingScore = assignment.passingScore ?? 5;

  const [rawScoreText, setRawScoreText] = useState<string>(
    submission.rawScore !== undefined && submission.rawScore !== null
      ? formatScore(submission.rawScore)
      : ''
  );

  const [criterionInputs, setCriterionInputs] = useState<Record<string, { scoreText: string; comment: string }>>({});
  const [mentorFeedback, setMentorFeedback] = useState<string>(submission.mentorFeedback ?? '');
  const [strengths, setStrengths] = useState<string>(submission.strengths ?? '');
  const [improvements, setImprovements] = useState<string>(submission.improvements ?? '');
  const [showDetailedFeedback, setShowDetailedFeedback] = useState<boolean>(
    Boolean(submission.strengths || submission.improvements)
  );
  const [aiLoading, setAiLoading] = useState(false);
  const [aiBanner, setAiBanner] = useState<{ badgeText: string; summaryNote: string } | null>(null);

  useEffect(() => {
    if (isBarem) {
      const existingByCritId = new Map(
        (submission.criterionScores ?? []).map((cs) => [cs.criterionId, cs])
      );
      const init: Record<string, { scoreText: string; comment: string }> = {};
      criteria.forEach((c) => {
        const old = existingByCritId.get(c.id);
        init[c.id] = {
          scoreText: old ? formatScore(old.score) : '',
          comment: old?.comment ?? '',
        };
      });
      setCriterionInputs(init);
    } else {
      setRawScoreText(
        submission.rawScore !== undefined && submission.rawScore !== null
          ? formatScore(submission.rawScore)
          : ''
      );
    }
    setMentorFeedback(submission.mentorFeedback ?? '');
    setStrengths(submission.strengths ?? '');
    setImprovements(submission.improvements ?? '');
    setAiBanner(null);
  }, [submission.id, isRegrade]);

  const handleAiSuggestGrade = async () => {
    if (aiLoading || saving) return;
    setAiLoading(true);
    try {
      const suggestion = await container.assignmentRepository.suggestGradeWithAi(
        assignment.id,
        submission.id
      );
      const mapped = mapAiGradeToFormState(suggestion, criteria, maxScore);
      if (isBarem) {
        setCriterionInputs(mapped.criterionInputs);
      } else {
        setRawScoreText(mapped.rawScoreText);
      }
      setMentorFeedback(mapped.mentorFeedback);
      setStrengths(mapped.strengths);
      setImprovements(mapped.improvements);
      if (mapped.strengths || mapped.improvements) {
        setShowDetailedFeedback(true);
      }

      const meta = getAiSourceMeta(suggestion.source, suggestion.model);
      setAiBanner({
        badgeText: meta.badgeText,
        summaryNote:
          suggestion.summaryNote ||
          'Điểm và nhận xét trên chỉ là gợi ý nháp — bạn hãy kiểm tra kỹ trước khi chốt điểm.',
      });
    } catch (e: any) {
      showAppAlert({
        type: 'error',
        title: 'Không thể tạo gợi ý chấm bài',
        message: e?.response?.data?.message || 'Trợ lý AI đang bận, bạn vui lòng thử lại sau.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  // Tính preview điểm theo thời gian thực
  let previewRaw: number | null = null;
  let allCriteriaEntered = true;
  if (isBarem) {
    const vals: number[] = [];
    for (const c of criteria) {
      const parsed = parseDecimalInput(criterionInputs[c.id]?.scoreText ?? '');
      if (parsed === null || parsed > c.maxScore) {
        allCriteriaEntered = false;
      } else {
        vals.push(parsed);
      }
    }
    previewRaw = vals.length > 0 ? sumBaremScores(vals) : null;
  } else {
    const parsed = parseDecimalInput(rawScoreText);
    if (parsed !== null && parsed <= maxScore) {
      previewRaw = parsed;
    }
  }

  const previewNormalized = previewRaw !== null ? normalizeToTen(previewRaw, maxScore) : null;
  const isLastAttempt = assignment.maxAttempts !== null && assignment.maxAttempts !== undefined
    && assignment.attemptCount >= assignment.maxAttempts;
  const previewMeta = previewNormalized !== null
    ? getGradeMeta(previewNormalized, passingScore, isLastAttempt)
    : null;
  const needsFeedback = previewNormalized !== null && previewNormalized < passingScore;

  const adjustTotalScore = (delta: number) => {
    const cur = parseDecimalInput(rawScoreText) ?? 0;
    const next = roundTwo(Math.max(0, Math.min(maxScore, cur + delta)));
    setRawScoreText(formatScore(next));
  };

  const updateCriterionScore = (critId: string, scoreText: string) => {
    setCriterionInputs((prev) => ({
      ...prev,
      [critId]: { ...(prev[critId] ?? { scoreText: '', comment: '' }), scoreText },
    }));
  };

  const updateCriterionComment = (critId: string, comment: string) => {
    setCriterionInputs((prev) => ({
      ...prev,
      [critId]: { ...(prev[critId] ?? { scoreText: '', comment: '' }), comment },
    }));
  };

  const handleConfirmGrade = () => {
    if (isBarem) {
      if (!allCriteriaEntered) {
        showAppAlert({
          type: 'warning',
          title: 'Điểm chưa hợp lệ',
          message: 'Vui lòng nhập đầy đủ điểm cho từng mục (tối đa 2 chữ số thập phân, không vượt điểm tối đa của mục).',
        });
        return;
      }
    } else {
      const parsed = parseDecimalInput(rawScoreText);
      if (parsed === null || parsed < 0 || parsed > maxScore) {
        showAppAlert({
          type: 'warning',
          title: 'Điểm chưa hợp lệ',
          message: `Vui lòng nhập điểm từ 0 đến ${formatScore(maxScore)} (tối đa 2 chữ số thập phân, VD: 7.75).`,
        });
        return;
      }
    }

    if (needsFeedback && !mentorFeedback.trim() && !improvements.trim()) {
      showAppAlert({
        type: 'warning',
        title: 'Cần nhập nhận xét',
        message: 'Vì điểm thấp hơn ngưỡng đạt, vui lòng nhập nhận xét hoặc điểm cần cải thiện để học viên biết cách sửa bài.',
      });
      return;
    }

    const payload: GradeSubmissionPayload = isBarem
      ? {
          criterionScores: criteria.map((c) => ({
            criterionId: c.id,
            score: parseDecimalInput(criterionInputs[c.id]?.scoreText ?? '') ?? 0,
            comment: criterionInputs[c.id]?.comment?.trim() || undefined,
          })),
          mentorFeedback: mentorFeedback.trim() || undefined,
          strengths: strengths.trim() || undefined,
          improvements: improvements.trim() || undefined,
        }
      : {
          rawScore: parseDecimalInput(rawScoreText) ?? 0,
          mentorFeedback: mentorFeedback.trim() || undefined,
          strengths: strengths.trim() || undefined,
          improvements: improvements.trim() || undefined,
        };

    const scoreLabel = previewNormalized !== null ? `${formatScore(previewNormalized)}/10` : '';
    const statusDesc = previewMeta?.passed
      ? `Xếp loại: ${previewMeta.label} — Bài tập sẽ chuyển sang Đã đạt và khóa nộp.`
      : isLastAttempt
        ? `Xếp loại: Chưa đạt (hết lượt nộp) — Bạn vẫn có thể cấp thêm 1 lượt sau đó.`
        : `Xếp loại: Cần làm lại — Học viên sẽ nhận góp ý và được nộp lại.`;

    showAppAlert({
      type: previewMeta?.passed ? 'success' : 'warning',
      title: isRegrade ? `Cập nhật điểm ${scoreLabel}?` : `Xác nhận chấm ${scoreLabel}?`,
      message: `${statusDesc}\nBạn có thể sửa điểm trong vòng 24 giờ nếu bấm nhầm.`,
      confirmText: isRegrade ? 'Lưu điểm mới' : 'Xác nhận chấm',
      cancelText: 'Xem lại',
      onConfirm: () => {
        void onSubmitGrade(payload);
      },
    });
  };

  const inputBg = isDark ? colors.surfaceContainerHigh : '#F8FAFC';

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
          <Ionicons name="create-outline" size={20} color={colors.primary} />
          <Text style={[styles.heading, { color: colors.onSurface }]} numberOfLines={1}>
            {isRegrade ? `Sửa điểm (Lần ${submission.attemptNo})` : `Chấm điểm bài nộp (Lần ${submission.attemptNo})`}
          </Text>
        </View>
        {isRegrade && onCancelRegrade && (
          <TouchableOpacity onPress={onCancelRegrade}>
            <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600' }}>Hủy</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Thanh trợ lý AI gợi ý chấm điểm & nhận xét nháp */}
      <TouchableOpacity
        style={[
          styles.aiSuggestBtn,
          {
            backgroundColor: isDark ? 'rgba(124, 58, 237, 0.16)' : '#F5F3FF',
            borderColor: isDark ? 'rgba(167, 139, 250, 0.4)' : '#DDD6FE',
            opacity: aiLoading || saving ? 0.65 : 1,
          },
        ]}
        onPress={handleAiSuggestGrade}
        disabled={aiLoading || saving}
        activeOpacity={0.8}
      >
        {aiLoading ? (
          <>
            <ActivityIndicator size="small" color={isDark ? '#C4B5FD' : '#7C3AED'} />
            <Text style={[styles.aiSuggestText, { color: isDark ? '#EDE9FE' : '#5B21B6' }]}>
              AI đang đọc bài nộp và soạn gợi ý...
            </Text>
          </>
        ) : (
          <>
            <Ionicons name="sparkles" size={16} color={isDark ? '#C4B5FD' : '#7C3AED'} />
            <Text style={[styles.aiSuggestText, { color: isDark ? '#EDE9FE' : '#5B21B6' }]}>
              AI Gợi ý điểm & nhận xét nháp
            </Text>
          </>
        )}
      </TouchableOpacity>

      {aiBanner && (
        <View
          style={[
            styles.aiNoteBox,
            {
              backgroundColor: isDark ? 'rgba(124, 58, 237, 0.12)' : '#FAF5FF',
              borderColor: isDark ? 'rgba(167, 139, 250, 0.35)' : '#E9D5FF',
            },
          ]}
        >
          <View style={styles.aiNoteHead}>
            <Ionicons name="sparkles" size={14} color={isDark ? '#C4B5FD' : '#7C3AED'} />
            <Text style={[styles.aiNoteBadge, { color: isDark ? '#DDD6FE' : '#6D28D9' }]}>
              {aiBanner.badgeText}
            </Text>
          </View>
          <Text style={[styles.aiNoteText, { color: colors.onSurfaceVariant }]}>
            {aiBanner.summaryNote}
          </Text>
        </View>
      )}

      {/* CHẾ ĐỘ 1: Chấm 1 điểm tổng */}
      {!isBarem && (
        <View>
          <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>
            Nhập điểm (thang 0 – {formatScore(maxScore)}, chấp nhận số thập phân như 7.75):
          </Text>

          <View style={styles.directScoreRow}>
            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
              onPress={() => adjustTotalScore(-0.5)}
            >
              <Text style={[styles.stepBtnText, { color: colors.onSurface }]}>-0.5</Text>
            </TouchableOpacity>

            <View style={styles.bigInputWrap}>
              <TextInput
                style={[styles.bigScoreInput, { backgroundColor: inputBg, borderColor: colors.primary, color: colors.onSurface }]}
                value={rawScoreText}
                onChangeText={setRawScoreText}
                keyboardType="decimal-pad"
                placeholder="0.0"
                placeholderTextColor={colors.textMuted}
                maxLength={7}
              />
              <Text style={[styles.maxScoreSuffix, { color: colors.onSurfaceVariant }]}>
                / {formatScore(maxScore)}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.stepBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
              onPress={() => adjustTotalScore(0.5)}
            >
              <Text style={[styles.stepBtnText, { color: colors.onSurface }]}>+0.5</Text>
            </TouchableOpacity>
          </View>

          {/* Chọn nhanh 0..10 khi thang là 10 */}
          {Math.abs(maxScore - 10) < 0.001 && (
            <View style={styles.quickGrid}>
              {QUICK_SCORES.map((num) => {
                const active = parseDecimalInput(rawScoreText) === num;
                return (
                  <TouchableOpacity
                    key={num}
                    style={[
                      styles.quickPill,
                      {
                        backgroundColor: active ? colors.primary : inputBg,
                        borderColor: active ? colors.primary : colors.outline,
                      },
                    ]}
                    onPress={() => setRawScoreText(String(num))}
                  >
                    <Text style={[styles.quickPillText, { color: active ? '#FFF' : colors.onSurface }]}>
                      {num}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* CHẾ ĐỘ 2: Chấm theo barem nhiều mục */}
      {isBarem && (
        <View style={{ gap: 10 }}>
          {criteria.map((c, idx) => {
            const cur = criterionInputs[c.id] ?? { scoreText: '', comment: '' };
            const parsed = parseDecimalInput(cur.scoreText);
            const invalid = cur.scoreText.trim().length > 0 && (parsed === null || parsed > c.maxScore);
            return (
              <View
                key={c.id}
                style={[styles.critBox, { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC', borderColor: invalid ? colors.error : colors.outlineVariant }]}
              >
                <View style={styles.critHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.critTitle, { color: colors.onSurface }]}>
                      {idx + 1}. {c.name}
                    </Text>
                    {!!c.description && (
                      <Text style={[styles.critDesc, { color: colors.onSurfaceVariant }]}>
                        {c.description}
                      </Text>
                    )}
                  </View>
                  <View style={styles.critInputWrap}>
                    <TextInput
                      style={[
                        styles.critScoreInput,
                        {
                          backgroundColor: colors.surfaceCard,
                          borderColor: invalid ? colors.error : colors.outline,
                          color: colors.onSurface,
                        },
                      ]}
                      value={cur.scoreText}
                      onChangeText={(v) => updateCriterionScore(c.id, v)}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textMuted}
                      maxLength={7}
                    />
                    <Text style={[styles.critMaxText, { color: colors.onSurfaceVariant }]}>
                      /{formatScore(c.maxScore)}
                    </Text>
                  </View>
                </View>

                {/* Mức nhanh cho từng mục: 0 / 50% / 75% / Đủ điểm */}
                <View style={styles.critQuickRow}>
                  {[
                    { label: '0', val: 0 },
                    { label: '50%', val: roundTwo(c.maxScore * 0.5) },
                    { label: '75%', val: roundTwo(c.maxScore * 0.75) },
                    { label: 'Đủ điểm', val: c.maxScore },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.label}
                      style={[styles.miniPill, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
                      onPress={() => updateCriterionScore(c.id, formatScore(opt.val))}
                    >
                      <Text style={[styles.miniPillText, { color: colors.onSurfaceVariant }]}>
                        {opt.label} ({formatScore(opt.val)})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TextInput
                  style={[styles.critCommentInput, { backgroundColor: colors.surfaceCard, borderColor: colors.outline, color: colors.onSurface }]}
                  value={cur.comment}
                  onChangeText={(v) => updateCriterionComment(c.id, v)}
                  placeholder="Ghi chú riêng cho mục này (tùy chọn)"
                  placeholderTextColor={colors.textMuted}
                  maxLength={500}
                />
              </View>
            );
          })}
        </View>
      )}

      {/* Preview tổng điểm & Xếp loại trực quan */}
      {previewNormalized !== null && previewMeta && (
        <View style={[styles.previewBox, { backgroundColor: isDark ? previewMeta.darkBg : previewMeta.bg }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[styles.previewCaption, { color: previewMeta.color }]}>
                {Math.abs(maxScore - 10) > 0.001
                  ? `Điểm gốc: ${formatScore(previewRaw)}/${formatScore(maxScore)} → Quy đổi thang 10`
                  : 'Tổng điểm dự kiến'}
              </Text>
              <Text style={[styles.previewScore, { color: previewMeta.color }]}>
                {formatScore(previewNormalized)} / 10
              </Text>
            </View>
            <View style={[styles.gradePill, { backgroundColor: previewMeta.color }]}>
              <Text style={styles.gradePillText}>{previewMeta.label}</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, previewNormalized * 10)}%`, backgroundColor: previewMeta.color },
              ]}
            />
          </View>
          <Text style={[styles.previewSub, { color: previewMeta.color }]}>
            Ngưỡng đạt: {formatScore(passingScore)}/10 ·{' '}
            {previewMeta.passed
              ? 'Sẽ chuyển sang: Đã đạt'
              : isLastAttempt
                ? 'Hết lượt nộp → Chưa đạt'
                : 'Sẽ mở cho học viên làm lại'}
          </Text>
        </View>
      )}

      {/* Nhận xét chung */}
      <Text style={[styles.label, { color: colors.onSurface, marginTop: 12 }]}>
        Nhận xét {needsFeedback ? '(bắt buộc khi chưa đạt *)' : '(khuyên nhập)'}
      </Text>
      <TextInput
        style={[styles.textArea, { backgroundColor: inputBg, borderColor: needsFeedback && !mentorFeedback.trim() && !improvements.trim() ? '#D97706' : colors.outline, color: colors.onSurface }]}
        value={mentorFeedback}
        onChangeText={setMentorFeedback}
        multiline
        placeholder="Nhận xét tổng quan về bài làm của học viên..."
        placeholderTextColor={colors.textMuted}
        maxLength={3000}
      />

      <TouchableOpacity
        style={styles.toggleDetailBtn}
        onPress={() => setShowDetailedFeedback((v) => !v)}
      >
        <Ionicons
          name={showDetailedFeedback ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={colors.primary}
        />
        <Text style={[styles.toggleDetailText, { color: colors.primary }]}>
          {showDetailedFeedback ? 'Ẩn mục Điểm mạnh / Cần cải thiện' : 'Thêm mục Điểm mạnh & Cần cải thiện (tùy chọn)'}
        </Text>
      </TouchableOpacity>

      {showDetailedFeedback && (
        <View style={{ gap: 8, marginTop: 4 }}>
          <TextInput
            style={[styles.smallArea, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
            value={strengths}
            onChangeText={setStrengths}
            multiline
            placeholder="Điểm làm tốt (VD: Trình bày rõ, hiểu bản chất...)"
            placeholderTextColor={colors.textMuted}
            maxLength={2000}
          />
          <TextInput
            style={[styles.smallArea, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
            value={improvements}
            onChangeText={setImprovements}
            multiline
            placeholder="Điểm cần cải thiện (VD: Bổ sung xử lý lỗi rỗng...)"
            placeholderTextColor={colors.textMuted}
            maxLength={2000}
          />
        </View>
      )}

      {/* Nút chốt điểm đổi màu thông minh */}
      <TouchableOpacity
        style={[
          styles.submitBtn,
          {
            backgroundColor: previewMeta
              ? previewMeta.passed
                ? '#059669'
                : isLastAttempt
                  ? '#DC2626'
                  : '#D97706'
              : colors.primary,
            opacity: saving ? 0.65 : 1,
          },
        ]}
        onPress={handleConfirmGrade}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator size="small" color="#FFF" />
        ) : (
          <>
            <Ionicons name="checkmark-done-outline" size={18} color="#FFF" />
            <Text style={styles.submitBtnText}>
              {previewNormalized !== null && previewMeta
                ? isRegrade
                  ? `Lưu điểm mới (${formatScore(previewNormalized)}/10)`
                  : previewMeta.passed
                    ? `Xác nhận chấm Đạt (${formatScore(previewNormalized)}/10)`
                    : isLastAttempt
                      ? `Chốt điểm Chưa đạt (${formatScore(previewNormalized)}/10)`
                      : `Trả bài — Yêu cầu làm lại (${formatScore(previewNormalized)}/10)`
                : 'Chốt điểm'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  heading: { fontSize: 15.5, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  directScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  stepBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  stepBtnText: { fontSize: 14, fontWeight: '700' },
  bigInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bigScoreInput: {
    minWidth: 92,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  maxScoreSuffix: { fontSize: 16, fontWeight: '700' },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  quickPill: {
    minWidth: 38,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickPillText: { fontSize: 13, fontWeight: '700' },
  critBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  critHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  critTitle: { fontSize: 13.5, fontWeight: '700' },
  critDesc: { fontSize: 12, marginTop: 2 },
  critInputWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  critScoreInput: {
    width: 60,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  critMaxText: { fontSize: 12.5, fontWeight: '600' },
  critQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  miniPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniPillText: { fontSize: 11, fontWeight: '600' },
  critCommentInput: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12.5,
  },
  previewBox: {
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  previewCaption: { fontSize: 11.5, fontWeight: '600' },
  previewScore: { fontSize: 24, fontWeight: '800', marginTop: 2 },
  gradePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  gradePillText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  progressTrack: {
    height: 7,
    backgroundColor: 'rgba(0,0,0,0.1)',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: { height: '100%', borderRadius: 4 },
  previewSub: { fontSize: 11.5, fontWeight: '600', marginTop: 6 },
  textArea: {
    minHeight: 82,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  toggleDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 4,
  },
  toggleDetailText: { fontSize: 12.5, fontWeight: '600' },
  smallArea: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 10,
    padding: 9,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  submitBtn: {
    marginTop: 14,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: { color: '#FFF', fontSize: 14.5, fontWeight: '700' },
  aiSuggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  aiSuggestText: { fontSize: 13, fontWeight: '800' },
  aiNoteBox: {
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    gap: 4,
  },
  aiNoteHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  aiNoteBadge: { fontSize: 12, fontWeight: '800' },
  aiNoteText: { fontSize: 12, lineHeight: 17 },
});
