import { useCallback, useEffect, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  GamificationApi,
  type LeaderboardEntry,
  type LeaderboardPeriod,
  type LeaderboardResponse,
  type LeaderboardType,
} from '@api/gamification';
import Avatar from '@components/Avatar';
import UserProfileSheet from '@components/UserProfileSheet';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme';
import { getLeaderboardTabMeta, getRankBadgeStyle } from '@utils/gamification';
import { safeGoBack } from '@utils/navigation';

const PERIODS: Array<{ key: LeaderboardPeriod; label: string }> = [
  { key: 'MONTH', label: 'Tháng này' },
  { key: 'WEEK', label: 'Tuần này' },
  { key: 'ALL', label: 'Tất cả' },
];

const TYPES: LeaderboardType[] = ['MENTOR', 'LEARNER', 'VOLUNTEER'];

export default function LeaderboardScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [type, setType] = useState<LeaderboardType>('MENTOR');
  const [period, setPeriod] = useState<LeaderboardPeriod>('MONTH');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | undefined>(undefined);

  const loadLeaderboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await GamificationApi.getLeaderboard(type, period);
      setData(res.data?.data ?? null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Không thể tải bảng vinh danh. Vui lòng thử lại.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [type, period]);

  useEffect(() => {
    void loadLeaderboard(false);
  }, [loadLeaderboard]);

  const entries = data?.entries ?? [];
  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);
  const myEntry = data?.currentUserEntry ?? null;
  const showMyStickyCard = Boolean(myEntry && myEntry.rank > 10);

  const renderPodiumCard = (entry: LeaderboardEntry, elevated: boolean) => {
    const badge = getRankBadgeStyle(entry.rank);
    return (
      <TouchableOpacity
        key={entry.userId}
        style={[
          styles.podiumCard,
          elevated && styles.podiumCenter,
          {
            backgroundColor: colors.surfaceCard,
            borderColor: entry.currentUser
              ? colors.primary
              : isDark
                ? `${badge.border}88`
                : badge.border,
          },
        ]}
        onPress={() => setSelectedUserId(entry.userId)}
        activeOpacity={0.82}
      >
        <View
          style={[
            styles.rankPill,
            { backgroundColor: isDark ? `${badge.border}33` : badge.bg, borderColor: badge.border },
          ]}
        >
          <Ionicons name="trophy" size={11} color={isDark ? badge.border : badge.text} />
          <Text style={[styles.rankPillText, { color: isDark ? '#F8FAFC' : badge.text }]}>
            {`#${entry.rank}`}
          </Text>
        </View>
        <Avatar uri={entry.avatarUrl ?? undefined} name={entry.fullName} size={elevated ? 54 : 44} />
        <Text style={[styles.podiumName, { color: colors.onSurface }]} numberOfLines={1}>
          {entry.fullName}
        </Text>
        <Text style={[styles.podiumMetric, { color: colors.primary }]} numberOfLines={1}>
          {entry.metricLabel}
        </Text>
        <Text style={[styles.podiumSub, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
          {entry.secondaryLabel}
        </Text>
      </TouchableOpacity>
    );
  };

  const orderedPodium =
    topThree.length === 3
      ? [
          { entry: topThree[1], elevated: false },
          { entry: topThree[0], elevated: true },
          { entry: topThree[2], elevated: false },
        ]
      : topThree.map((entry) => ({ entry, elevated: entry.rank === 1 }));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant },
        ]}
      >
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)/explore')}
          accessibilityLabel="Quay lại"
          hitSlop={10}
          style={styles.headerBtn}
        >
          <Ionicons name="arrow-back" size={24} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={styles.headerTextCol}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Bảng Vinh Danh</Text>
          {!!data?.periodLabel && (
            <Text style={[styles.headerSub, { color: colors.onSurfaceVariant }]}>
              {data.periodLabel}
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => void loadLeaderboard(true)}
          accessibilityLabel="Làm mới"
          hitSlop={10}
          style={styles.headerBtn}
        >
          <Ionicons name="refresh-outline" size={22} color={colors.onSurface} />
        </TouchableOpacity>
      </View>

      {/* Tabs vai trò */}
      <View style={[styles.tabsWrap, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        <View style={styles.typeRow}>
          {TYPES.map((item) => {
            const meta = getLeaderboardTabMeta(item);
            const active = type === item;
            return (
              <TouchableOpacity
                key={item}
                style={[
                  styles.typeChip,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : colors.surfaceContainer,
                    borderColor: active ? colors.primary : colors.outlineVariant,
                  },
                ]}
                onPress={() => setType(item)}
              >
                <Ionicons
                  name={meta.icon}
                  size={15}
                  color={active ? colors.onPrimary : colors.onSurfaceVariant}
                />
                <Text
                  style={[
                    styles.typeChipText,
                    { color: active ? colors.onPrimary : colors.onSurface },
                  ]}
                >
                  {meta.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.periodRow}>
          {PERIODS.map((p) => {
            const active = period === p.key;
            return (
              <TouchableOpacity
                key={p.key}
                style={[
                  styles.periodPill,
                  {
                    backgroundColor: active
                      ? (isDark ? 'rgba(245, 158, 11, 0.22)' : '#FEF3C7')
                      : 'transparent',
                    borderColor: active
                      ? (isDark ? '#F59E0B' : '#F59E0B')
                      : colors.outlineVariant,
                  },
                ]}
                onPress={() => setPeriod(p.key)}
              >
                <Text
                  style={[
                    styles.periodPillText,
                    {
                      color: active
                        ? (isDark ? '#FDE68A' : '#B45309')
                        : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadLeaderboard(true)}
            tintColor={colors.primary}
          />
        }
      >
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
              Đang tổng hợp bảng xếp hạng...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={44} color={colors.danger} />
            <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>{error}</Text>
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: colors.primary }]}
              onPress={() => void loadLeaderboard(false)}
            >
              <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Thử lại</Text>
            </TouchableOpacity>
          </View>
        ) : entries.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="trophy-outline" size={48} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
              Chưa có thành viên nổi bật trong kỳ này
            </Text>
            <Text style={[styles.stateText, { color: colors.onSurfaceVariant }]}>
              Hãy hoàn thành buổi học, bài tập hoặc hoạt động cộng đồng để lên bảng vinh danh!
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.podiumRow}>
              {orderedPodium.map(({ entry, elevated }) => renderPodiumCard(entry, elevated))}
            </View>

            {rest.length > 0 && (
              <View style={[styles.listCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
                {rest.map((entry, idx) => (
                  <TouchableOpacity
                    key={entry.userId}
                    style={[
                      styles.rankRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineVariant },
                      entry.currentUser && {
                        backgroundColor: isDark ? 'rgba(13,148,136,0.16)' : '#F0FDFA',
                      },
                    ]}
                    onPress={() => setSelectedUserId(entry.userId)}
                    activeOpacity={0.78}
                  >
                    <Text style={[styles.rankNumber, { color: colors.onSurfaceVariant }]}>
                      {`#${entry.rank}`}
                    </Text>
                    <Avatar uri={entry.avatarUrl ?? undefined} name={entry.fullName} size={40} />
                    <View style={styles.rowInfo}>
                      <View style={styles.rowNameWrap}>
                        <Text style={[styles.rowName, { color: colors.onSurface }]} numberOfLines={1}>
                          {entry.fullName}
                        </Text>
                        {entry.currentUser && (
                          <View style={[styles.meTag, { backgroundColor: colors.primaryContainer }]}>
                            <Text style={[styles.meTagText, { color: colors.primary }]}>Bạn</Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.rowMeta, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                        {`${entry.secondaryLabel} · Uy tín ${entry.reputationScore.toFixed(1)}`}
                      </Text>
                    </View>
                    <Text style={[styles.rowMetric, { color: colors.primary }]}>{entry.metricLabel}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {showMyStickyCard && myEntry && (
        <View
          style={[
            styles.stickyMyCard,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={styles.stickyMyInner}>
            <Text style={[styles.rankNumber, { color: colors.primary }]}>{`#${myEntry.rank}`}</Text>
            <Avatar uri={myEntry.avatarUrl ?? undefined} name={myEntry.fullName} size={36} />
            <View style={styles.rowInfo}>
              <Text style={[styles.rowName, { color: colors.onSurface }]} numberOfLines={1}>
                Thứ hạng của bạn
              </Text>
              <Text style={[styles.rowMeta, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                {myEntry.secondaryLabel}
              </Text>
            </View>
            <Text style={[styles.rowMetric, { color: colors.primary }]}>{myEntry.metricLabel}</Text>
          </View>
        </View>
      )}

      <UserProfileSheet
        visible={Boolean(selectedUserId)}
        userId={selectedUserId}
        onClose={() => setSelectedUserId(undefined)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBtn: { padding: 4 },
  headerTextCol: { flex: 1, marginLeft: 10 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  headerSub: { fontSize: 12, marginTop: 1 },
  tabsWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  typeChipText: { fontSize: 13, fontWeight: '700' },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  periodPillText: { fontSize: 12.5, fontWeight: '600' },
  scrollContent: { padding: Spacing.md, paddingBottom: 36, gap: 14 },
  centerState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64, gap: 10, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  stateText: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: Radius.md, marginTop: 6 },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
  },
  podiumCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1.5,
    gap: 5,
  },
  podiumCenter: {
    paddingVertical: 18,
    marginBottom: 4,
  },
  rankPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
    marginBottom: 2,
  },
  rankPillText: { fontSize: 11, fontWeight: '800' },
  podiumName: { fontSize: 12.5, fontWeight: '700', textAlign: 'center', width: '100%' },
  podiumMetric: { fontSize: 12.5, fontWeight: '800' },
  podiumSub: { fontSize: 10.5, textAlign: 'center', width: '100%' },
  listCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rankNumber: { width: 28, fontSize: 13.5, fontWeight: '800', textAlign: 'center' },
  rowInfo: { flex: 1 },
  rowNameWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  meTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.full },
  meTagText: { fontSize: 10.5, fontWeight: '700' },
  rowMeta: { fontSize: 12, marginTop: 2 },
  rowMetric: { fontSize: 13, fontWeight: '800' },
  stickyMyCard: {
    borderTopWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
  },
  stickyMyInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
