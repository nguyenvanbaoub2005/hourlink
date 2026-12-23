import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { useNetwork } from '../../offline/NetworkContext';
import { safeGoBack } from '@utils/navigation';
import type { AssignmentAnalyticsEntity } from '@domain/entities/Assignment';
import { formatScore } from '@utils/assignmentGrading';
import {
  computeBarHeightPercent,
  computeDeltaMeta,
  formatHoursVi,
  formatPercentVi,
  formatShortDateVi,
  getSkillProgressPercent,
  getTrendBarColor,
  truncateLabel,
} from '@utils/learningAnalytics';

type RoleTab = 'LEARNER' | 'MENTOR';

export default function LearningAnalyticsScreen() {
  const params = useLocalSearchParams<{ role?: string }>();
  const { colors, isDark } = useTheme();
  const { isOffline } = useNetwork();
  const router = useRouter();

  const initialRole: RoleTab = params.role === 'MENTOR' ? 'MENTOR' : 'LEARNER';
  const [role, setRole] = useState<RoleTab>(initialRole);
  const [analytics, setAnalytics] = useState<AssignmentAnalyticsEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAnalytics = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const data = await container.assignmentRepository.getMyAnalytics(role);
        setAnalytics(data);
      } catch (err: any) {
        setErrorMsg(
          err?.response?.data?.message ||
            (isOffline
              ? 'Bạn đang ngoại tuyến. Vui lòng kết nối mạng để tải số liệu thống kê mới nhất.'
              : 'Không thể tải thống kê lúc này. Vui lòng thử lại.')
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [role, isOffline]
  );

  useFocusEffect(
    useCallback(() => {
      void loadAnalytics();
    }, [loadAnalytics])
  );

  const isMentor = role === 'MENTOR';
  const deltaMeta = useMemo(
    () => computeDeltaMeta(analytics?.scoreDelta),
    [analytics?.scoreDelta]
  );

  const heroGradient: [string, string] = isMentor
    ? isDark
      ? ['#4C1D95', '#1E3A8A']
      : ['#6D28D9', '#2563EB']
    : isDark
      ? ['#065F46', '#0F766E']
      : ['#059669', '#0D9488'];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant },
        ]}
      >
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/profile/assignments')}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Tiến bộ học tập</Text>
          <Text style={[styles.headerSub, { color: colors.onSurfaceVariant }]}>
            {isMentor
              ? 'Theo dõi hiệu quả hướng dẫn & chấm bài'
              : 'Biểu đồ điểm số, kỹ năng & thành tích nổi bật'}
          </Text>
        </View>
      </View>

      {/* Role Switcher */}
      <View style={[styles.roleBar, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        <View
          style={[
            styles.roleSegmentWrap,
            { backgroundColor: isDark ? colors.surfaceContainer : '#EEF2F6' },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.roleBtn,
              role === 'LEARNER' && [styles.roleBtnActive, { backgroundColor: colors.surfaceCard }],
            ]}
            onPress={() => setRole('LEARNER')}
          >
            <Ionicons
              name="school-outline"
              size={15}
              color={role === 'LEARNER' ? colors.primary : colors.onSurfaceVariant}
            />
            <Text
              style={[
                styles.roleBtnText,
                { color: role === 'LEARNER' ? colors.primary : colors.onSurfaceVariant },
              ]}
            >
              Tôi học
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleBtn,
              role === 'MENTOR' && [styles.roleBtnActive, { backgroundColor: colors.surfaceCard }],
            ]}
            onPress={() => setRole('MENTOR')}
          >
            <Ionicons
              name="analytics-outline"
              size={15}
              color={role === 'MENTOR' ? colors.primary : colors.onSurfaceVariant}
            />
            <Text
              style={[
                styles.roleBtnText,
                { color: role === 'MENTOR' ? colors.primary : colors.onSurfaceVariant },
              ]}
            >
              Tôi hướng dẫn
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.emptySub, { color: colors.onSurfaceVariant, marginTop: 10 }]}>
            Đang tổng hợp dữ liệu thật...
          </Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={52} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Chưa tải được thống kê</Text>
          <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>{errorMsg}</Text>
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={() => void loadAnalytics()}
          >
            <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : !analytics || analytics.totalAssignments === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadAnalytics(true)}
              tintColor={colors.primary}
            />
          }
        >
          <Ionicons name="bar-chart-outline" size={60} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
            {isMentor ? 'Chưa có bài tập đã giao' : 'Chưa có dữ liệu học tập'}
          </Text>
          <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
            {isMentor
              ? 'Khi bạn giao và chấm bài tập cho học viên, biểu đồ tiến bộ và thời gian phản hồi sẽ hiển thị tại đây.'
              : 'Khi mentor giao bài và chấm điểm cho bạn, biểu đồ điểm số, kỹ năng và hồ sơ thành tích sẽ tự động cập nhật.'}
          </Text>
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={() =>
              router.push(
                (isMentor ? '/assignment/create' : '/profile/assignments') as any
              )
            }
          >
            <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
              {isMentor ? 'Giao bài tập đầu tiên' : 'Xem danh sách bài tập'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadAnalytics(true)}
              tintColor={colors.primary}
            />
          }
        >
          {/* Hero KPI Banner */}
          <LinearGradient
            colors={heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroEyebrow}>
                  {isMentor ? 'ĐIỂM TB HỌC VIÊN ĐẠT ĐƯỢC' : 'ĐIỂM TRUNG BÌNH CỦA BẠN'}
                </Text>
                <View style={styles.heroScoreRow}>
                  <Text style={styles.heroScoreValue}>
                    {analytics.averageScore != null ? formatScore(analytics.averageScore) : '—'}
                  </Text>
                  <Text style={styles.heroScoreMax}>/ 10</Text>
                </View>
              </View>

              <View style={styles.heroBadgeCol}>
                {!!analytics.averageGradeLabel && (
                  <View style={styles.heroGradeBadge}>
                    <Text style={styles.heroGradeBadgeText}>{analytics.averageGradeLabel}</Text>
                  </View>
                )}
                <Text style={styles.heroSubCount}>
                  {`${analytics.gradedCount}/${analytics.totalAssignments} bài đã chấm`}
                </Text>
              </View>
            </View>

            <View style={styles.heroFooterRow}>
              {!isMentor && deltaMeta.direction !== 'none' ? (
                <View style={styles.heroChip}>
                  <Ionicons
                    name={
                      deltaMeta.direction === 'up'
                        ? 'arrow-up-outline'
                        : deltaMeta.direction === 'down'
                          ? 'arrow-down-outline'
                          : 'remove-outline'
                    }
                    size={13}
                    color="#FFFFFF"
                  />
                  <Text style={styles.heroChipText}>{deltaMeta.text}</Text>
                </View>
              ) : null}

              {isMentor && analytics.avgGradingHours != null ? (
                <View style={styles.heroChip}>
                  <Ionicons name="time-outline" size={13} color="#FFFFFF" />
                  <Text style={styles.heroChipText}>
                    {`Phản hồi TB: ${formatHoursVi(analytics.avgGradingHours)}`}
                  </Text>
                </View>
              ) : null}

              {analytics.overdueCount > 0 && (
                <View style={[styles.heroChip, styles.heroWarnChip]}>
                  <Ionicons name="alert-circle-outline" size={13} color="#FEF3C7" />
                  <Text style={[styles.heroChipText, { color: '#FEF3C7' }]}>
                    {`${analytics.overdueCount} bài quá hạn`}
                  </Text>
                </View>
              )}

              {isMentor && analytics.pendingGradeOver7DaysCount > 0 && (
                <View style={[styles.heroChip, styles.heroWarnChip]}>
                  <Ionicons name="hourglass-outline" size={13} color="#FEF3C7" />
                  <Text style={[styles.heroChipText, { color: '#FEF3C7' }]}>
                    {`${analytics.pendingGradeOver7DaysCount} bài chờ > 7 ngày`}
                  </Text>
                </View>
              )}
            </View>
          </LinearGradient>

          {/* 2x2 KPI Grid */}
          <View style={styles.kpiGrid}>
            <View
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <View style={[styles.kpiIcon, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#D1FAE5' }]}>
                <Ionicons name="checkmark-circle-outline" size={18} color={isDark ? '#34D399' : '#059669'} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.onSurface }]}>
                {formatPercentVi(analytics.passRatePercent)}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.onSurfaceVariant }]}>Tỷ lệ đạt</Text>
              <Text style={[styles.kpiHint, { color: colors.textMuted }]}>
                {`${analytics.passedCount}/${analytics.gradedCount} bài đã chấm`}
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <View style={[styles.kpiIcon, { backgroundColor: isDark ? 'rgba(56,189,248,0.2)' : '#E0F2FE' }]}>
                <Ionicons name="calendar-outline" size={18} color={isDark ? '#38BDF8' : '#0284C7'} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.onSurface }]}>
                {formatPercentVi(analytics.onTimeRatePercent)}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.onSurfaceVariant }]}>Nộp đúng hạn</Text>
              <Text style={[styles.kpiHint, { color: colors.textMuted }]}>
                {`${analytics.totalSubmissions - analytics.lateSubmissions}/${analytics.totalSubmissions} lượt nộp`}
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <View style={[styles.kpiIcon, { backgroundColor: isDark ? 'rgba(245,158,11,0.2)' : '#FEF3C7' }]}>
                <Ionicons
                  name={isMentor ? 'hourglass-outline' : 'trophy-outline'}
                  size={18}
                  color={isDark ? '#FBBF24' : '#D97706'}
                />
              </View>
              <Text style={[styles.kpiValue, { color: colors.onSurface }]}>
                {isMentor
                  ? String(analytics.waitingGradeCount)
                  : analytics.bestScore != null
                    ? `${formatScore(analytics.bestScore)}/10`
                    : '—'}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.onSurfaceVariant }]}>
                {isMentor ? 'Đang chờ chấm' : 'Điểm cao nhất'}
              </Text>
              <Text style={[styles.kpiHint, { color: colors.textMuted }]}>
                {isMentor
                  ? `${analytics.notSubmittedCount} bài học viên chưa nộp`
                  : `${analytics.requiredAssignments} bài bắt buộc`}
              </Text>
            </View>

            <View
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <View style={[styles.kpiIcon, { backgroundColor: isDark ? 'rgba(139,92,246,0.2)' : '#EDE9FE' }]}>
                <Ionicons name="layers-outline" size={18} color={isDark ? '#A78BFA' : '#7C3AED'} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.onSurface }]}>
                {String(analytics.totalAssignments)}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.onSurfaceVariant }]}>
                {isMentor ? 'Tổng bài đã giao' : 'Tổng bài tập'}
              </Text>
              <Text style={[styles.kpiHint, { color: colors.textMuted }]}>
                {`${analytics.needsRevisionCount} cần sửa · ${analytics.failedCount} chưa đạt`}
              </Text>
            </View>
          </View>

          {/* Biểu đồ Xu hướng Điểm số */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                  Xu hướng điểm số
                </Text>
                <Text style={[styles.sectionSub, { color: colors.onSurfaceVariant }]}>
                  Tối đa 10 bài chấm gần nhất (thang 10)
                </Text>
              </View>
              <Text style={[styles.refLabel, { color: colors.textMuted }]}>Mốc đạt: 5.0</Text>
            </View>

            {analytics.scoreTrend.length === 0 ? (
              <View style={styles.inlineEmpty}>
                <Ionicons name="stats-chart-outline" size={28} color={colors.textMuted} />
                <Text style={[styles.inlineEmptyText, { color: colors.onSurfaceVariant }]}>
                  Chưa có bài nào được chấm điểm để vẽ biểu đồ.
                </Text>
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chartScroll}
              >
                <View style={styles.chartArea}>
                  {/* Đường mốc 5.0/10 */}
                  <View
                    style={[
                      styles.passLine,
                      {
                        borderColor: isDark
                          ? 'rgba(148,163,184,0.35)'
                          : 'rgba(100,116,139,0.32)',
                      },
                    ]}
                  />
                  <View style={styles.barsRow}>
                    {analytics.scoreTrend.map((pt) => {
                      const heightPct = computeBarHeightPercent(pt.score, 10);
                      const barColor = getTrendBarColor(pt.score, pt.status);
                      return (
                        <TouchableOpacity
                          key={pt.assignmentId}
                          style={styles.barCol}
                          activeOpacity={0.75}
                          onPress={() =>
                            router.push({
                              pathname: '/assignment/[id]',
                              params: { id: pt.assignmentId },
                            } as any)
                          }
                        >
                          <Text style={[styles.barValue, { color: barColor }]}>
                            {formatScore(pt.score)}
                          </Text>
                          <View
                            style={[
                              styles.barTrack,
                              {
                                backgroundColor: isDark
                                  ? 'rgba(148,163,184,0.12)'
                                  : '#F1F5F9',
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.barFill,
                                { height: `${heightPct}%`, backgroundColor: barColor },
                              ]}
                            />
                          </View>
                          <Text
                            style={[styles.barDate, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {formatShortDateVi(pt.gradedAt)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </ScrollView>
            )}
          </View>

          {/* Phân bố xếp loại */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Phân bố xếp loại</Text>
            <Text style={[styles.sectionSub, { color: colors.onSurfaceVariant, marginBottom: 12 }]}>
              Dựa trên xếp loại thực tế của từng bài đã chấm
            </Text>

            {analytics.gradedCount === 0 ? (
              <Text style={[styles.inlineEmptyText, { color: colors.onSurfaceVariant }]}>
                Chưa có bài chấm để thống kê phân bố.
              </Text>
            ) : (
              <View style={styles.distList}>
                {analytics.gradeDistribution.map((b) => (
                  <View key={b.key} style={styles.distRow}>
                    <View style={styles.distLabelWrap}>
                      <View style={[styles.distDot, { backgroundColor: b.color }]} />
                      <Text style={[styles.distLabel, { color: colors.onSurface }]} numberOfLines={1}>
                        {b.label}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.distTrack,
                        { backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9' },
                      ]}
                    >
                      <View
                        style={[
                          styles.distFill,
                          {
                            width: `${Math.min(100, Math.max(0, b.percent))}%`,
                            backgroundColor: b.color,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.distValue, { color: colors.onSurfaceVariant }]}>
                      {`${b.count} (${formatPercentVi(b.percent)})`}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Tiến bộ theo kỹ năng */}
          {analytics.skillBreakdown.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                Tiến bộ theo kỹ năng
              </Text>
              <Text style={[styles.sectionSub, { color: colors.onSurfaceVariant, marginBottom: 12 }]}>
                {`${analytics.skillBreakdown.length} kỹ năng có bài tập`}
              </Text>

              <View style={styles.skillList}>
                {analytics.skillBreakdown.map((sk) => {
                  const pct = getSkillProgressPercent(sk.passedCount, sk.totalCount);
                  const barColor =
                    sk.averageScore != null
                      ? getTrendBarColor(sk.averageScore)
                      : colors.primary;
                  return (
                    <View
                      key={sk.skillName}
                      style={[
                        styles.skillCard,
                        {
                          backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC',
                          borderColor: colors.outlineVariant,
                        },
                      ]}
                    >
                      <View style={styles.skillTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.skillName, { color: colors.onSurface }]}
                            numberOfLines={1}
                          >
                            {sk.skillName}
                          </Text>
                          {!!sk.categoryName && (
                            <Text style={[styles.skillCat, { color: colors.textMuted }]}>
                              {sk.categoryName}
                            </Text>
                          )}
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[styles.skillScore, { color: barColor }]}>
                            {sk.averageScore != null ? `${formatScore(sk.averageScore)}/10` : 'Chưa chấm'}
                          </Text>
                          {!!sk.averageGradeLabel && (
                            <Text style={[styles.skillGradeLabel, { color: colors.textMuted }]}>
                              {sk.averageGradeLabel}
                            </Text>
                          )}
                        </View>
                      </View>

                      <View
                        style={[
                          styles.skillProgressTrack,
                          { backgroundColor: isDark ? 'rgba(148,163,184,0.18)' : '#E2E8F0' },
                        ]}
                      >
                        <View
                          style={[
                            styles.skillProgressFill,
                            { width: `${pct}%`, backgroundColor: barColor },
                          ]}
                        />
                      </View>

                      <Text style={[styles.skillMeta, { color: colors.onSurfaceVariant }]}>
                        {`Đã đạt ${sk.passedCount}/${sk.totalCount} bài (${pct}%) · ${sk.gradedCount} bài đã chấm`}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Hồ sơ thành tích (Portfolio) */}
          {analytics.highlights.length > 0 && (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                {isMentor ? 'Bài làm nổi bật học viên đạt' : 'Hồ sơ thành tích (Portfolio)'}
              </Text>
              <Text style={[styles.sectionSub, { color: colors.onSurfaceVariant, marginBottom: 12 }]}>
                Top bài tập đạt điểm cao nhất (chạm để xem chi tiết)
              </Text>

              <View style={styles.portfolioList}>
                {analytics.highlights.map((item) => (
                  <TouchableOpacity
                    key={item.assignmentId}
                    activeOpacity={0.78}
                    style={[
                      styles.portfolioItem,
                      {
                        backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC',
                        borderColor: colors.outlineVariant,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/assignment/[id]',
                        params: { id: item.assignmentId },
                      } as any)
                    }
                  >
                    <View
                      style={[
                        styles.portfolioScoreBox,
                        {
                          backgroundColor: isDark
                            ? 'rgba(16, 185, 129, 0.2)'
                            : '#D1FAE5',
                        },
                      ]}
                    >
                      <Text style={[styles.portfolioScoreText, { color: isDark ? '#34D399' : '#059669' }]}>
                        {formatScore(item.score)}
                      </Text>
                      <Text style={[styles.portfolioScoreSub, { color: isDark ? '#6EE7B7' : '#059669' }]}>
                        /10
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.portfolioTitle, { color: colors.onSurface }]}
                        numberOfLines={1}
                      >
                        {truncateLabel(item.title, 42)}
                      </Text>
                      <Text
                        style={[styles.portfolioMeta, { color: colors.onSurfaceVariant }]}
                        numberOfLines={1}
                      >
                        {`${item.skillName} · ${isMentor ? 'HV' : 'Mentor'}: ${item.partnerName}`}
                      </Text>
                      <Text style={[styles.portfolioDate, { color: colors.textMuted }]}>
                        {`${item.gradeLabel || 'Đạt'} · ${formatShortDateVi(item.gradedAt)}`}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 1 },
  roleBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  roleSegmentWrap: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
  },
  roleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  roleBtnActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  roleBtnText: { fontSize: 13.5, fontWeight: '700' },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 40,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', marginTop: 14, textAlign: 'center' },
  emptySub: { fontSize: 13.5, lineHeight: 20, marginTop: 6, textAlign: 'center' },
  primaryBtn: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  content: { padding: 14, gap: 14, paddingBottom: 36 },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: 'rgba(255,255,255,0.82)',
  },
  heroScoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 4,
  },
  heroScoreValue: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  heroScoreMax: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  heroBadgeCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  heroGradeBadge: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroGradeBadgeText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  heroSubCount: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontWeight: '600',
  },
  heroFooterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroWarnChip: {
    backgroundColor: 'rgba(180,83,9,0.55)',
  },
  heroChipText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kpiValue: { fontSize: 20, fontWeight: '800' },
  kpiLabel: { fontSize: 12.5, fontWeight: '700' },
  kpiHint: { fontSize: 11 },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  sectionSub: { fontSize: 12, marginTop: 2 },
  refLabel: { fontSize: 11, fontWeight: '700' },
  inlineEmpty: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 8,
  },
  inlineEmptyText: { fontSize: 13, textAlign: 'center' },
  chartScroll: { paddingBottom: 4 },
  chartArea: {
    position: 'relative',
    minWidth: '100%',
    paddingTop: 6,
  },
  passLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 21 + 55,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    paddingHorizontal: 4,
  },
  barCol: {
    width: 38,
    alignItems: 'center',
    gap: 5,
  },
  barValue: {
    fontSize: 11,
    fontWeight: '800',
  },
  barTrack: {
    width: 24,
    height: 110,
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 8,
  },
  barDate: {
    fontSize: 10.5,
    fontWeight: '600',
    height: 16,
  },
  distList: { gap: 10 },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  distLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    width: 104,
  },
  distDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  distLabel: { fontSize: 12.5, fontWeight: '600' },
  distTrack: {
    flex: 1,
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  distFill: {
    height: '100%',
    borderRadius: 999,
  },
  distValue: {
    width: 72,
    textAlign: 'right',
    fontSize: 11.5,
    fontWeight: '700',
  },
  skillList: { gap: 10 },
  skillCard: {
    borderRadius: 13,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  skillTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  skillName: { fontSize: 14, fontWeight: '700' },
  skillCat: { fontSize: 11, marginTop: 1 },
  skillScore: { fontSize: 14, fontWeight: '800' },
  skillGradeLabel: { fontSize: 10.5, fontWeight: '600' },
  skillProgressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  skillProgressFill: {
    height: '100%',
    borderRadius: 999,
  },
  skillMeta: { fontSize: 11.5, fontWeight: '500' },
  portfolioList: { gap: 10 },
  portfolioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 13,
    borderWidth: 1,
    padding: 11,
  },
  portfolioScoreBox: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portfolioScoreText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#059669',
  },
  portfolioScoreSub: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#059669',
    marginTop: -2,
  },
  portfolioTitle: { fontSize: 13.5, fontWeight: '700' },
  portfolioMeta: { fontSize: 12, marginTop: 2 },
  portfolioDate: { fontSize: 11, marginTop: 2 },
});
