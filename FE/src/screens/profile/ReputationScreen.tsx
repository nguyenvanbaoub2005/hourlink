import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import RatingApi from '@api/rating';
import UserApi from '@api/user';
import { useAuthStore } from '@store/authStore';
import type { RatingResponse, BadgeResponse, UserResponse } from '@types';
import Avatar from '@components/Avatar';
import { getBadgeVisual } from '@utils/badgeVisual';
import { safeGoBack } from '@utils/navigation';

export default function ReputationScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { tab } = useLocalSearchParams<{ tab?: string | string[] }>();
  const requestedTab = Array.isArray(tab) ? tab[0] : tab;
  const { user } = useAuthStore();

  const [profile, setProfile] = useState<UserResponse | null>(null);
  const [ratings, setRatings] = useState<RatingResponse[]>([]);
  const [badges, setBadges] = useState<BadgeResponse[]>([]);
  const [systemBadges, setSystemBadges] = useState<BadgeResponse[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'RATINGS' | 'BADGES'>(
    requestedTab === 'BADGES' ? 'BADGES' : 'RATINGS'
  );

  React.useEffect(() => {
    setActiveTab(requestedTab === 'BADGES' ? 'BADGES' : 'RATINGS');
  }, [requestedTab]);

  const fetchData = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const [profRes, ratRes, badgRes, sysBadgRes] = await Promise.all([
        UserApi.getMyProfile(),
        RatingApi.getRatingsReceived(user.id, 0, 50),
        RatingApi.getUserBadges(user.id),
        RatingApi.getAllSystemBadges(),
      ]);
      setProfile(profRes.data?.data || null);
      setRatings(ratRes.data?.data?.content || []);
      setBadges(badgRes.data?.data || []);

      const sortedSys = (sysBadgRes.data?.data || []).sort((a, b) => {
        if (a.category !== b.category) return (a.category || '').localeCompare(b.category || '');
        return (a.level || 0) - (b.level || 0);
      });
      setSystemBadges(sortedSys);
    } catch (e) {
      console.warn('Error fetching reputation data', e);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchData();
  }, [user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const renderRating = ({ item }: { item: RatingResponse }) => (
    <TouchableOpacity
      style={styles.ratingCard}
      onPress={() => router.push(`/appointment/${item.appointmentId}` as any)}
      activeOpacity={0.7}
    >
      <View style={styles.ratingHeader}>
        <Avatar uri={item.reviewerAvatarUrl} name={item.reviewerName} size={40} />
        <View style={styles.ratingInfo}>
          <Text style={styles.reviewerName}>{item.reviewerName}</Text>
          {item.appointmentTitle && (
            <Text style={{ fontSize: 13, color: colors.primary, marginTop: 2, fontWeight: '500' }}>
              {item.appointmentTitle}
            </Text>
          )}
          <Text style={styles.ratingDate}>
            {new Date(item.createdAt).toLocaleDateString('vi-VN')}
          </Text>
        </View>
        <View style={styles.starsWrap}>
          {[1, 2, 3, 4, 5].map(s => (
            <Ionicons
              key={s}
              name={s <= item.overallStars ? 'star' : 'star-outline'}
              size={14}
              color="#F59E0B"
            />
          ))}
        </View>
      </View>
      {item.comment ? (
        <Text style={styles.ratingComment}>"{item.comment}"</Text>
      ) : (
        <Text style={[styles.ratingComment, { color: colors.textMuted, fontStyle: 'italic' }]}>
          Không có nhận xét
        </Text>
      )}

      {/* Các tiêu chí đánh giá phụ */}
      {(item.punctualityScore !== undefined || item.attitudeScore !== undefined || item.communicationScore !== undefined || item.qualityScore !== undefined) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
          {item.punctualityScore !== undefined && item.punctualityScore !== null && (
            <View style={styles.metricItem}><Ionicons name="time-outline" size={13} color={colors.textSecondary} /><Text style={styles.metricText}>Đúng giờ: <Text style={{ fontWeight: '600' }}>{item.punctualityScore}</Text></Text></View>
          )}
          {item.attitudeScore !== undefined && item.attitudeScore !== null && (
            <View style={styles.metricItem}><Ionicons name="happy-outline" size={13} color={colors.textSecondary} /><Text style={styles.metricText}>Thái độ: <Text style={{ fontWeight: '600' }}>{item.attitudeScore}</Text></Text></View>
          )}
          {item.communicationScore !== undefined && item.communicationScore !== null && (
            <View style={styles.metricItem}><Ionicons name="chatbubbles-outline" size={13} color={colors.textSecondary} /><Text style={styles.metricText}>Giao tiếp: <Text style={{ fontWeight: '600' }}>{item.communicationScore}</Text></Text></View>
          )}
          {item.qualityScore !== undefined && item.qualityScore !== null && (
            <View style={styles.metricItem}><Ionicons name="school-outline" size={13} color={colors.textSecondary} /><Text style={styles.metricText}>Chất lượng: <Text style={{ fontWeight: '600' }}>{item.qualityScore}</Text></Text></View>
          )}
        </View>
      )}

      <Text style={{ fontSize: 12, color: colors.primary, marginTop: 12, textAlign: 'right', fontWeight: '600' }}>
        Xem chi tiết lịch hẹn →
      </Text>
    </TouchableOpacity>
  );

  const renderBadge = ({ item }: { item: BadgeResponse }) => {
    // Xác định trạng thái của huy hiệu
    const myBadgeInSameCategory = badges.find(b => b.category === item.category);
    let status: 'EARNED' | 'PASSED' | 'LOCKED' = 'LOCKED';
    let awardedAtStr = '';

    if (myBadgeInSameCategory) {
      const myLevel = myBadgeInSameCategory.level || 0;
      const itemLevel = item.level || 0;
      if (item.id === myBadgeInSameCategory.id || item.code === myBadgeInSameCategory.code) {
        status = 'EARNED';
        awardedAtStr = myBadgeInSameCategory.awardedAt || '';
      } else if (itemLevel < myLevel) {
        status = 'PASSED';
      }
    }

    const opacity = status === 'LOCKED' ? 0.5 : 1;
    const bgColor = status === 'LOCKED'
      ? (isDark ? colors.surfaceContainer : '#F1F5F9')
      : status === 'PASSED'
        ? (isDark ? colors.surfaceContainerHigh : '#F8FAFC')
        : (isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7');
    const borderColor = status === 'LOCKED'
      ? colors.border
      : status === 'PASSED'
        ? colors.border
        : (isDark ? 'rgba(251, 191, 36, 0.55)' : '#FCD34D');
    const visual = getBadgeVisual(item.code);

    return (
      <View style={[styles.badgeCard, { opacity, borderColor, backgroundColor: status === 'EARNED' ? colors.surfaceCard : (isDark ? colors.surface : '#FAFAFA') }]}>
        <View style={[styles.badgeIconWrap, { backgroundColor: bgColor }]}>
          <Ionicons name={visual.icon} size={27} color={status === 'LOCKED' ? colors.textMuted : visual.color} />
        </View>
        <View style={styles.badgeInfo}>
          <Text style={[styles.badgeName, status === 'LOCKED' && { color: colors.textMuted }]}>
            {item.name}
          </Text>
          <Text style={styles.badgeDesc}>{item.description}</Text>
          {status === 'EARNED' && awardedAtStr ? (
            <Text style={styles.badgeDate}>
              Đạt được: {new Date(awardedAtStr).toLocaleDateString('vi-VN')}
            </Text>
          ) : status === 'PASSED' ? (
            <Text style={styles.badgeDate}>Đã vượt qua</Text>
          ) : (
            <Text style={styles.badgeDate}>Chưa đạt</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/profile')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Đánh giá & Uy tín</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={(activeTab === 'RATINGS' ? ratings : systemBadges) as Array<RatingResponse | BadgeResponse>}
        keyExtractor={item => item.id}
        renderItem={({ item }) => activeTab === 'RATINGS'
          ? renderRating({ item: item as RatingResponse })
          : renderBadge({ item: item as BadgeResponse })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {/* Overview Card */}
            <View style={styles.overviewCard}>
              <Text style={styles.overviewLabel}>ĐIỂM UY TÍN HIỆN TẠI</Text>
              <View style={styles.scoreRow}>
                <Text style={styles.scoreText}>
                  {profile?.reputationScore?.toFixed(1) || '0.0'}
                </Text>
                <Text style={styles.scoreMax}>/ 5.0</Text>
              </View>
              <View style={styles.starsRowOverview}>
                {[1, 2, 3, 4, 5].map(s => (
                  <Ionicons
                    key={s}
                    name={s <= Math.round(profile?.reputationScore || 0) ? 'star' : 'star-outline'}
                    size={24}
                    color="#F59E0B"
                  />
                ))}
              </View>
              <Text style={styles.overviewSub}>
                Dựa trên {ratings.length} đánh giá
              </Text>
            </View>

            {/* Tabs */}
            <View style={styles.tabContainer}>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'RATINGS' && styles.tabActive]}
                onPress={() => setActiveTab('RATINGS')}
              >
                <Text style={[styles.tabText, activeTab === 'RATINGS' && styles.tabTextActive]}>
                  Đánh giá ({ratings.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'BADGES' && styles.tabActive]}
                onPress={() => setActiveTab('BADGES')}
              >
                <Text style={[styles.tabText, activeTab === 'BADGES' && styles.tabTextActive]}>
                  Huy hiệu
                </Text>
              </TouchableOpacity>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons
              name={activeTab === 'RATINGS' ? 'chatbubble-ellipses-outline' : 'medal-outline'}
              size={64}
              color={colors.border}
            />
            <Text style={styles.emptyText}>
              Chưa có {activeTab === 'RATINGS' ? 'đánh giá' : 'huy hiệu'} nào
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bgScreen },
  container: { flex: 1, backgroundColor: colors.bgScreen },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  listContent: { padding: Spacing.md, gap: Spacing.md },

  // Overview
  overviewCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.xl,
    borderWidth: isDark ? 1 : 0,
    borderColor: colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: Spacing.md,
  },
  overviewLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, letterSpacing: 1, marginBottom: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 4 },
  scoreText: { fontSize: 48, fontWeight: '800', color: colors.textPrimary },
  scoreMax: { fontSize: 20, fontWeight: '600', color: colors.textMuted, marginLeft: 4 },
  starsRowOverview: { flexDirection: 'row', gap: 4, marginBottom: 12 },
  overviewSub: { fontSize: 14, color: colors.textSecondary },

  // Tabs
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9',
    borderRadius: Radius.lg,
    padding: 4,
    marginBottom: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: Radius.md,
  },
  tabActive: {
    backgroundColor: colors.surfaceCard,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  tabTextActive: { color: colors.primary },

  // Empty
  emptyContainer: { alignItems: 'center', paddingVertical: Spacing.xl * 2 },
  emptyText: { fontSize: 15, color: colors.textMuted, marginTop: 12 },

  // Rating item
  ratingCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: Spacing.sm,
  },
  ratingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  ratingInfo: { flex: 1, marginLeft: 10 },
  reviewerName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  ratingDate: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  starsWrap: { flexDirection: 'row' },
  ratingComment: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  metricItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metricText: { fontSize: 12, color: colors.textSecondary },

  // Badge item
  badgeCard: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: Spacing.sm,
    alignItems: 'center',
  },
  badgeIconWrap: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  badgeInfo: { flex: 1 },
  badgeName: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 2 },
  badgeDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  badgeDate: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
});
