import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import type { AssignmentAnalyticsEntity } from '@domain/entities/Assignment';
import { formatScore } from '@utils/assignmentGrading';
import {
  computeBarHeightPercent,
  formatHoursVi,
  formatPercentVi,
  getTrendBarColor,
} from '@utils/learningAnalytics';

interface LearningAnalyticsSummaryCardProps {
  analytics: AssignmentAnalyticsEntity;
  role: 'LEARNER' | 'MENTOR';
  onOpenDetail: () => void;
}

/**
 * Thẻ tóm tắt tiến bộ học tập (Học viên) hoặc hiệu quả hướng dẫn (Mentor)
 * gắn gọn đầu màn hình Bài tập — dựng hoàn toàn bằng View thuần 60fps.
 */
export default function LearningAnalyticsSummaryCard({
  analytics,
  role,
  onOpenDetail,
}: LearningAnalyticsSummaryCardProps) {
  const { colors, isDark } = useTheme();
  const isMentor = role === 'MENTOR';
  const trendSlice = analytics.scoreTrend.slice(-6);

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onOpenDetail}
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceCard,
          borderColor: isDark ? 'rgba(52, 211, 153, 0.28)' : '#A7F3D0',
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={isMentor ? 'Xem thống kê hướng dẫn' : 'Xem thống kê tiến bộ học tập'}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <View
            style={[
              styles.iconBox,
              {
                backgroundColor: isDark
                  ? 'rgba(16, 185, 129, 0.18)'
                  : '#ECFDF5',
              },
            ]}
          >
            <Ionicons
              name={isMentor ? 'analytics-outline' : 'trending-up-outline'}
              size={18}
              color={colors.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.onSurface }]} numberOfLines={1}>
              {isMentor ? 'Tổng quan hướng dẫn' : 'Tiến bộ học tập'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
              {`${analytics.gradedCount}/${analytics.totalAssignments} bài đã chấm`}
            </Text>
          </View>
        </View>

        <View style={styles.ctaRow}>
          <Text style={[styles.ctaText, { color: colors.primary }]}>Chi tiết</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.primary} />
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View
          style={[
            styles.metricPill,
            { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC' },
          ]}
        >
          <Text style={[styles.metricValue, { color: colors.onSurface }]}>
            {analytics.averageScore != null ? `${formatScore(analytics.averageScore)}/10` : '—'}
          </Text>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            {isMentor ? 'TB học viên' : 'Điểm TB'}
          </Text>
        </View>

        <View
          style={[
            styles.metricPill,
            { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC' },
          ]}
        >
          <Text style={[styles.metricValue, { color: colors.primary }]}>
            {formatPercentVi(analytics.passRatePercent)}
          </Text>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>Tỷ lệ đạt</Text>
        </View>

        <View
          style={[
            styles.metricPill,
            { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC' },
          ]}
        >
          <Text style={[styles.metricValue, { color: isDark ? '#38BDF8' : '#0284C7' }]}>
            {isMentor
              ? formatHoursVi(analytics.avgGradingHours)
              : formatPercentVi(analytics.onTimeRatePercent)}
          </Text>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            {isMentor ? 'Phản hồi TB' : 'Đúng hạn'}
          </Text>
        </View>

        {trendSlice.length > 0 && (
          <View style={styles.sparkWrap}>
            {trendSlice.map((pt) => {
              const barColor = getTrendBarColor(pt.score, pt.status);
              const pct = computeBarHeightPercent(pt.score, 18);
              return (
                <View key={pt.assignmentId} style={styles.sparkTrack}>
                  <View
                    style={[
                      styles.sparkBar,
                      { height: `${pct}%`, backgroundColor: barColor },
                    ]}
                  />
                </View>
              );
            })}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 11,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  ctaText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  metricPill: {
    flex: 1,
    borderRadius: 11,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 2,
  },
  sparkWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    paddingLeft: 2,
    height: 44,
    alignSelf: 'center',
  },
  sparkTrack: {
    width: 6,
    height: '100%',
    justifyContent: 'flex-end',
  },
  sparkBar: {
    width: '100%',
    borderRadius: 3,
  },
});
