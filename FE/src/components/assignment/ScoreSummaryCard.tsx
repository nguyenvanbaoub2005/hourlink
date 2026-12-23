import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import type {
  AssignmentCriterionEntity,
  AssignmentEntity,
  AssignmentSubmissionEntity,
} from '@domain/entities/Assignment';
import { formatScore, getGradeMeta, roundTwo } from '@utils/assignmentGrading';

interface Props {
  assignment: AssignmentEntity;
  submission: AssignmentSubmissionEntity;
  criteria?: AssignmentCriterionEntity[];
  previousScore?: number | null;
}

export default function ScoreSummaryCard({ assignment, submission, criteria, previousScore }: Props) {
  const { colors, isDark } = useTheme();
  if (submission.score === undefined || submission.score === null) return null;

  const isFailed = submission.resultStatus === 'FAILED';
  const meta = getGradeMeta(submission.score, assignment.passingScore ?? 5, isFailed);
  const delta =
    previousScore !== undefined && previousScore !== null
      ? roundTwo(submission.score - previousScore)
      : null;

  const showRaw =
    submission.rawScore !== undefined &&
    submission.rawScore !== null &&
    Math.abs((assignment.maxScore || 10) - 10) > 0.001;

  const orderedCriterionScores = React.useMemo(() => {
    const rawScores = submission.criterionScores ?? [];
    if (rawScores.length <= 1 || !criteria?.length) return rawScores;
    const orderById = new Map<string, number>();
    const orderByName = new Map<string, number>();
    criteria.forEach((c, idx) => {
      const order = c.orderIndex ?? idx + 1;
      orderById.set(c.id, order);
      orderByName.set(c.name, order);
    });
    return [...rawScores].sort((a, b) => {
      const oa =
        (a.criterionId ? orderById.get(a.criterionId) : undefined) ??
        orderByName.get(a.criterionName) ??
        Number.MAX_SAFE_INTEGER;
      const ob =
        (b.criterionId ? orderById.get(b.criterionId) : undefined) ??
        orderByName.get(b.criterionName) ??
        Number.MAX_SAFE_INTEGER;
      return oa - ob;
    });
  }, [submission.criterionScores, criteria]);

  return (
    <View style={[styles.card, { backgroundColor: isDark ? meta.darkBg : meta.bg, borderColor: meta.color }]}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.caption, { color: meta.color }]}>
            Kết quả chấm · Lần nộp {submission.attemptNo}
          </Text>
          <View style={styles.scoreLine}>
            <Text style={[styles.bigScore, { color: meta.color }]}>
              {formatScore(submission.score)}
              <Text style={styles.outOf}> / 10</Text>
            </Text>
            {delta !== null && delta !== 0 && (
              <View
                style={[
                  styles.deltaBadge,
                  { backgroundColor: delta > 0 ? '#059669' : '#DC2626' },
                ]}
              >
                <Ionicons
                  name={delta > 0 ? 'trending-up' : 'trending-down'}
                  size={12}
                  color="#FFF"
                />
                <Text style={styles.deltaText}>
                  {delta > 0 ? `+${formatScore(delta)}` : formatScore(delta)}
                </Text>
              </View>
            )}
          </View>
          {showRaw && (
            <Text style={[styles.rawText, { color: meta.color }]}>
              Điểm gốc: {formatScore(submission.rawScore)} / {formatScore(assignment.maxScore)}đ
            </Text>
          )}
        </View>

        <View style={[styles.pill, { backgroundColor: meta.color }]}>
          <Text style={styles.pillText}>{submission.gradeLabel || meta.label}</Text>
        </View>
      </View>

      {/* Thanh tiến trình tổng điểm */}
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${Math.min(100, submission.score * 10)}%`, backgroundColor: meta.color },
          ]}
        />
      </View>

      {/* Breakdown từng mục barem (nếu có) */}
      {orderedCriterionScores.length > 0 && (
        <View style={[styles.breakdownWrap, { backgroundColor: colors.surfaceCard }]}>
          <Text style={[styles.breakdownTitle, { color: colors.onSurface }]}>Chi tiết từng mục điểm</Text>
          {orderedCriterionScores.map((cs) => {
            const pct = cs.criterionMaxScore > 0 ? Math.min(100, (cs.score / cs.criterionMaxScore) * 100) : 0;
            const orderedCriterionScores = React.useMemo(() => {
    const rawScores = submission.criterionScores ?? [];
    if (rawScores.length <= 1 || !criteria?.length) return rawScores;
    const orderById = new Map<string, number>();
    const orderByName = new Map<string, number>();
    criteria.forEach((c, idx) => {
      const order = c.orderIndex ?? idx + 1;
      orderById.set(c.id, order);
      orderByName.set(c.name, order);
    });
    return [...rawScores].sort((a, b) => {
      const oa =
        (a.criterionId ? orderById.get(a.criterionId) : undefined) ??
        orderByName.get(a.criterionName) ??
        Number.MAX_SAFE_INTEGER;
      const ob =
        (b.criterionId ? orderById.get(b.criterionId) : undefined) ??
        orderByName.get(b.criterionName) ??
        Number.MAX_SAFE_INTEGER;
      return oa - ob;
    });
  }, [submission.criterionScores, criteria]);

  return (
              <View key={cs.id || cs.criterionName} style={styles.critItem}>
                <View style={styles.critRow}>
                  <Text style={[styles.critName, { color: colors.onSurface }]} numberOfLines={1}>
                    {cs.criterionName}
                  </Text>
                  <Text style={[styles.critScore, { color: meta.color }]}>
                    {formatScore(cs.score)} / {formatScore(cs.criterionMaxScore)}đ
                  </Text>
                </View>
                <View style={[styles.miniTrack, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]}>
                  <View style={[styles.miniFill, { width: `${pct}%`, backgroundColor: meta.color }]} />
                </View>
                {!!cs.comment && (
                  <Text style={[styles.critComment, { color: colors.onSurfaceVariant }]}>
                    💬 {cs.comment}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Nhận xét chi tiết */}
      {!!submission.mentorFeedback && (
        <View style={[styles.feedbackBox, { backgroundColor: colors.surfaceCard }]}>
          <Text style={[styles.feedbackLabel, { color: colors.onSurfaceVariant }]}>
            Nhận xét của {assignment.mentorName}:
          </Text>
          <Text style={[styles.feedbackBody, { color: colors.onSurface }]}>
            {submission.mentorFeedback}
          </Text>
        </View>
      )}

      {!!submission.strengths && (
        <View style={[styles.tagBox, { backgroundColor: isDark ? 'rgba(5,150,105,0.18)' : '#ECFDF5' }]}>
          <Text style={[styles.tagHeading, { color: '#059669' }]}>✓ Điểm làm tốt</Text>
          <Text style={[styles.tagBody, { color: colors.onSurface }]}>{submission.strengths}</Text>
        </View>
      )}

      {!!submission.improvements && (
        <View style={[styles.tagBox, { backgroundColor: isDark ? 'rgba(217,119,6,0.18)' : '#FFFBEB' }]}>
          <Text style={[styles.tagHeading, { color: '#D97706' }]}>! Cần cải thiện</Text>
          <Text style={[styles.tagBody, { color: colors.onSurface }]}>{submission.improvements}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1.2,
    padding: 14,
    marginTop: 12,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  caption: { fontSize: 12, fontWeight: '700' },
  scoreLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  bigScore: { fontSize: 28, fontWeight: '800' },
  outOf: { fontSize: 15, fontWeight: '600' },
  rawText: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
  },
  deltaText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  pill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 12 },
  pillText: { color: '#FFF', fontSize: 12, fontWeight: '800' },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.1)',
    overflow: 'hidden',
    marginTop: 10,
  },
  fill: { height: '100%', borderRadius: 4 },
  breakdownWrap: {
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    gap: 10,
  },
  breakdownTitle: { fontSize: 13, fontWeight: '700' },
  critItem: { gap: 4 },
  critRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  critName: { flex: 1, fontSize: 13, fontWeight: '600' },
  critScore: { fontSize: 13, fontWeight: '700' },
  miniTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  miniFill: { height: '100%', borderRadius: 3 },
  critComment: { fontSize: 12, marginTop: 2 },
  feedbackBox: {
    borderRadius: 12,
    padding: 11,
    marginTop: 10,
  },
  feedbackLabel: { fontSize: 12, fontWeight: '600', marginBottom: 3 },
  feedbackBody: { fontSize: 13.5, lineHeight: 19 },
  tagBox: {
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  tagHeading: { fontSize: 12, fontWeight: '800', marginBottom: 2 },
  tagBody: { fontSize: 13, lineHeight: 18 },
});
