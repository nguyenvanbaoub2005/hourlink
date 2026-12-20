import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { useNetwork } from '../../offline/NetworkContext';
import {
  getLocalAssignments,
  saveAssignmentsToLocal,
} from '../../offline/database';
import OfflineCacheNotice from '@components/OfflineCacheNotice';
import { showAppAlert } from '@components/AppAlertModal';
import { safeGoBack } from '@utils/navigation';
import {
  deriveOfflineDashboardSummary,
  shouldFallbackToOfflineCache,
} from '@utils/offlineCache';
import type {
  AssignmentAnalyticsEntity,
  AssignmentDashboardSummaryEntity,
  AssignmentEntity,
} from '@domain/entities/Assignment';
import LearningAnalyticsSummaryCard from '@components/assignment/LearningAnalyticsSummaryCard';
import {
  ASSIGNMENT_STATUS_META,
  ASSIGNMENT_TYPE_LABEL,
  countAssignmentsByTab,
  formatDeadlineVi,
  formatScore,
  matchesAssignmentTab,
} from '@utils/assignmentGrading';

type RoleTab = 'LEARNER' | 'MENTOR';

const LEARNER_TABS = [
  { id: 'TODO', label: 'Cần làm' },
  { id: 'WAITING', label: 'Chờ chấm' },
  { id: 'DONE', label: 'Đã xong' },
  { id: 'ALL', label: 'Tất cả' },
];

const MENTOR_TABS = [
  { id: 'TO_GRADE', label: 'Cần chấm' },
  { id: 'ACTIVE', label: 'Đang giao' },
  { id: 'DONE', label: 'Đã chấm' },
  { id: 'ALL', label: 'Tất cả' },
];

export default function AssignmentsScreen() {
  const params = useLocalSearchParams<{ role?: string; tab?: string }>();
  const { colors, isDark } = useTheme();
  const { isOffline } = useNetwork();
  const router = useRouter();

  const initialRole: RoleTab = params.role === 'MENTOR' ? 'MENTOR' : 'LEARNER';
  const [role, setRole] = useState<RoleTab>(initialRole);
  const [filterTab, setFilterTab] = useState<string>(
    params.tab || (initialRole === 'MENTOR' ? 'TO_GRADE' : 'TODO')
  );
  const [allItems, setAllItems] = useState<AssignmentEntity[]>([]);
  const [summary, setSummary] = useState<AssignmentDashboardSummaryEntity | null>(null);
  const [analytics, setAnalytics] = useState<AssignmentAnalyticsEntity | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<number | null>(null);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const [list, dash, stats] = await Promise.all([
          container.assignmentRepository.getMyAssignments(role, 'ALL'),
          container.assignmentRepository.getDashboardSummary(),
          container.assignmentRepository.getMyAnalytics(role).catch(() => null),
        ]);
        setAllItems(list);
        setSummary(dash);
        setAnalytics(stats);
        setIsFromCache(false);
        setCacheUpdatedAt(null);
        void saveAssignmentsToLocal(role, list).catch(() => {});
      } catch (err) {
        const otherRole: RoleTab = role === 'LEARNER' ? 'MENTOR' : 'LEARNER';
        const [cachedCurrent, cachedOther] = await Promise.all([
          getLocalAssignments(role),
          getLocalAssignments(otherRole),
        ]);
        if (shouldFallbackToOfflineCache(err, isOffline) || cachedCurrent.items.length > 0) {
          const learnerList = role === 'LEARNER' ? cachedCurrent.items : cachedOther.items;
          const mentorList = role === 'MENTOR' ? cachedCurrent.items : cachedOther.items;
          setAllItems(cachedCurrent.items);
          setSummary(deriveOfflineDashboardSummary(learnerList, mentorList));
          setAnalytics(null);
          setIsFromCache(true);
          setCacheUpdatedAt(cachedCurrent.updatedAt);
        } else {
          setAllItems([]);
          setAnalytics(null);
          setIsFromCache(false);
          setCacheUpdatedAt(null);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [role, isOffline]
  );

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const switchRole = (next: RoleTab) => {
    if (next === role) return;
    setAllItems([]);
    setAnalytics(null);
    setIsFromCache(false);
    setCacheUpdatedAt(null);
    setRole(next);
    setFilterTab(next === 'MENTOR' ? 'TO_GRADE' : 'TODO');
  };

  const openAnalyticsScreen = useCallback(() => {
    router.push({ pathname: '/profile/learning-analytics', params: { role } } as any);
  }, [router, role]);

  const tabs = role === 'MENTOR' ? MENTOR_TABS : LEARNER_TABS;
  const tabCounts = useMemo(() => countAssignmentsByTab(allItems, role), [allItems, role]);
  const items = useMemo(
    () => allItems.filter((item) => matchesAssignmentTab(item.status, role, filterTab)),
    [allItems, role, filterTab]
  );

  const renderItem = ({ item }: { item: AssignmentEntity }) => {
    const st = ASSIGNMENT_STATUS_META[item.status] ?? ASSIGNMENT_STATUS_META.ASSIGNED;
    const dl = item.dueAt ? formatDeadlineVi(item.dueAt) : null;
    const partnerLabel = role === 'MENTOR' ? `Học viên: ${item.learnerName}` : `Mentor: ${item.mentorName}`;
    const attemptsLabel = item.maxAttempts != null
      ? `Lượt nộp: ${item.attemptCount}/${item.maxAttempts}`
      : `Đã nộp: ${item.attemptCount} lần`;

    return (
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant },
        ]}
        activeOpacity={0.78}
        onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: item.id } } as any)}
      >
        {/* Top badges */}
        <View style={styles.badgeRow}>
          <View style={[styles.typeChip, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}>
            <Text style={[styles.typeText, { color: colors.onSurfaceVariant }]}>
              {ASSIGNMENT_TYPE_LABEL[item.assignmentType]}
            </Text>
          </View>
          {!item.required && (
            <View style={[styles.typeChip, { backgroundColor: isDark ? 'rgba(148,163,184,0.16)' : '#F8FAFC' }]}>
              <Text style={[styles.typeText, { color: colors.textMuted }]}>Luyện thêm</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <View style={[styles.statusChip, { backgroundColor: isDark ? st.darkBg : st.bg }]}>
            <Ionicons name={st.icon as any} size={13} color={st.color} />
            <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
          </View>
        </View>

        <Text style={[styles.cardTitle, { color: colors.onSurface }]} numberOfLines={2}>
          {item.title}
        </Text>

        <Text style={[styles.metaSub, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
          {item.skillName || item.appointmentTitle} · {partnerLabel}
        </Text>

        {/* Điểm nếu đã chấm */}
        {item.latestScore != null && (
          <View style={[styles.scoreStrip, { backgroundColor: isDark ? st.darkBg : st.bg }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.scoreVal, { color: st.color }]}>
                {formatScore(item.latestScore)} / 10
                {item.latestGradeLabel ? ` · ${item.latestGradeLabel}` : ''}
              </Text>
              {item.latestRawScore != null && Math.abs((item.maxScore || 10) - 10) > 0.001 && (
                <Text style={[styles.rawScoreHint, { color: st.color }]}>
                  Điểm gốc: {formatScore(item.latestRawScore)}/{formatScore(item.maxScore)}đ
                </Text>
              )}
            </View>
            <View style={styles.miniTrack}>
              <View
                style={[
                  styles.miniFill,
                  { width: `${Math.min(100, item.latestScore * 10)}%`, backgroundColor: st.color },
                ]}
              />
            </View>
          </View>
        )}

        {/* Footer: hạn nộp & số lượt */}
        <View style={styles.footerRow}>
          <Text
            style={[
              styles.footerText,
              { color: item.overdue ? '#DC2626' : dl?.isSoon ? '#D97706' : colors.textMuted },
            ]}
            numberOfLines={1}
          >
            {dl ? `⏰ ${dl.text}` : 'Không giới hạn hạn nộp'}
          </Text>
          <Text style={[styles.footerText, { color: colors.textMuted }]}>{attemptsLabel}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)/home')}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Bài tập</Text>
          <Text style={[styles.headerSub, { color: colors.onSurfaceVariant }]}>
            Theo dõi bài tập, hạn nộp và kết quả học tập
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.createHeaderBtn, { backgroundColor: colors.primary }]}
          onPress={() => {
            if (isOffline) {
              showAppAlert({
                type: 'offline',
                title: 'Đang ngoại tuyến',
                message: 'Cần kết nối mạng để giao bài tập mới cho học viên.',
              });
              return;
            }
            router.push('/assignment/create' as any);
          }}
        >
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <Text style={[styles.createHeaderBtnText, { color: colors.onPrimary }]}>Giao bài</Text>
        </TouchableOpacity>
      </View>

      {/* Role Segmented Switch */}
      <View style={[styles.roleBar, { backgroundColor: colors.surface }]}>
        <View style={[styles.roleSegmentWrap, { backgroundColor: isDark ? colors.surfaceContainer : '#EEF2F6' }]}>
          <TouchableOpacity
            style={[
              styles.roleBtn,
              role === 'LEARNER' && [styles.roleBtnActive, { backgroundColor: colors.surfaceCard }],
            ]}
            onPress={() => switchRole('LEARNER')}
          >
            <Text
              style={[
                styles.roleBtnText,
                { color: role === 'LEARNER' ? colors.primary : colors.onSurfaceVariant },
              ]}
            >
              Tôi học
            </Text>
            {(summary?.learnerTodoCount ?? 0) > 0 && (
              <View style={[styles.countPill, { backgroundColor: colors.primary }]}>
                <Text style={[styles.countPillText, { color: colors.onPrimary }]}>{summary?.learnerTodoCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleBtn,
              role === 'MENTOR' && [styles.roleBtnActive, { backgroundColor: colors.surfaceCard }],
            ]}
            onPress={() => switchRole('MENTOR')}
          >
            <Text
              style={[
                styles.roleBtnText,
                { color: role === 'MENTOR' ? colors.primary : colors.onSurfaceVariant },
              ]}
            >
              Tôi hướng dẫn
            </Text>
            {(summary?.mentorToGradeCount ?? 0) > 0 && (
              <View style={[styles.countPill, { backgroundColor: '#7C3AED' }]}>
                <Text style={styles.countPillText}>{summary?.mentorToGradeCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={[styles.tabRow, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        {tabs.map((t) => {
          const active = filterTab === t.id;
          const count = tabCounts[t.id] ?? 0;
          return (
            <TouchableOpacity
              key={t.id}
              style={[styles.tabItem, active && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
              onPress={() => setFilterTab(t.id)}
            >
              <View style={styles.tabLabelRow}>
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? colors.primary : colors.onSurfaceVariant, fontWeight: active ? '700' : '500' },
                  ]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
                {count > 0 && (
                  <View
                    style={[
                      styles.tabCountBadge,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : isDark
                            ? colors.surfaceContainerHigh
                            : '#E2E8F0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabCountText,
                        { color: active ? colors.onPrimary : colors.onSurfaceVariant },
                      ]}
                    >
                      {count > 99 ? '99+' : count}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Thông báo khi đang xem dữ liệu lưu ngoại tuyến */}
      {isFromCache && (
        <OfflineCacheNotice
          updatedAt={cacheUpdatedAt}
          subtitle="Bạn vẫn có thể mở xem các bài tập đã lưu. Cần mạng để giao, nộp hoặc chấm bài."
          onRetry={() => void loadData(true)}
          retrying={refreshing}
          style={{ marginHorizontal: 14, marginTop: 10 }}
        />
      )}

      {/* Content */}
      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.emptySub, { color: colors.onSurfaceVariant, marginTop: 10 }]}>
            Đang tải danh sách bài tập...
          </Text>
        </View>
      ) : items.length === 0 ? (
        <View style={{ flex: 1 }}>
          {analytics && analytics.totalAssignments > 0 && (
            <View style={{ paddingHorizontal: 14, paddingTop: 14 }}>
              <LearningAnalyticsSummaryCard
                analytics={analytics}
                role={role}
                onOpenDetail={openAnalyticsScreen}
              />
            </View>
          )}
          <View style={styles.centerBox}>
            <Ionicons
              name={isOffline && allItems.length === 0 ? 'cloud-offline-outline' : 'clipboard-outline'}
              size={56}
              color={colors.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
              {isOffline && allItems.length === 0
                ? 'Đang ngoại tuyến'
                : allItems.length > 0
                  ? 'Không có bài tập nào trong mục này'
                  : 'Chưa có bài tập nào'}
            </Text>
            <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
              {isOffline && allItems.length === 0
                ? 'Chưa có bài tập nào được lưu trên máy. Hãy kết nối mạng và mở lại mục này một lần.'
                : allItems.length > 0
                  ? 'Hãy chuyển sang các tab trạng thái khác để xem bài tập đã lưu.'
                  : role === 'MENTOR'
                    ? 'Bạn có thể bấm nút "Giao bài" ở góc trên hoặc vào Chi tiết lịch hẹn để giao bài tập cho học viên.'
                    : 'Các bài tập người hướng dẫn giao cho bạn sẽ xuất hiện tại đây.'}
            </Text>
          </View>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={
            analytics && analytics.totalAssignments > 0 ? (
              <LearningAnalyticsSummaryCard
                analytics={analytics}
                role={role}
                onOpenDetail={openAnalyticsScreen}
              />
            ) : undefined
          }
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadData(true)}
              tintColor={colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        />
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
  createHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  createHeaderBtnText: { color: '#FFF', fontSize: 12.5, fontWeight: '700' },
  roleBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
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
  countPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingHorizontal: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tabText: { fontSize: 12.5 },
  tabCountBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountText: { fontSize: 10.5, lineHeight: 12, fontWeight: '700' },
  listContent: { padding: 14, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 14,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  typeChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  typeText: { fontSize: 11, fontWeight: '600' },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusText: { fontSize: 11.5, fontWeight: '700' },
  cardTitle: { fontSize: 15.5, fontWeight: '700', lineHeight: 21 },
  metaSub: { fontSize: 12.5, marginTop: 4 },
  scoreStrip: {
    marginTop: 10,
    padding: 9,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scoreVal: { fontSize: 13.5, fontWeight: '800' },
  rawScoreHint: { fontSize: 11, marginTop: 1 },
  miniTrack: {
    width: 72,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(0,0,0,0.12)',
    overflow: 'hidden',
  },
  miniFill: { height: '100%', borderRadius: 3 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  footerText: { fontSize: 11.5, flexShrink: 1 },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 12 },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
});
