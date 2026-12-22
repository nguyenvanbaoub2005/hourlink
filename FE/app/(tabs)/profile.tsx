import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator, RefreshControl
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '@constants/Colors';
import { useTheme } from '@theme';
import { ThemeSelectorModal } from '@components/ThemeSelectorModal';
import { showAppAlert } from '@components/AppAlertModal';
import UserApi from '@api/user';
import SkillApi from '@api/skill';
import HelpRequestApi from '@api/helprequest';
import NotificationApi from '@api/notification';
import RatingApi from '@api/rating';
import { useAuthStore } from '@store/authStore';
import { useNotificationStore } from '@store/notificationStore';
import { container } from '@di/container';
import { useWalletStore } from '@store/walletStore';
import type { UserResponse, BadgeResponse } from '@types';
import { getBadgeVisual } from '@utils/badgeVisual';

type SkillItem = { id: string; name: string; status: string };
type RequestItem = { id: string; title: string; categoryName?: string; status: string };

export default function ProfileScreen() {
  const router = useRouter();
  const { logout } = useAuthStore();
  const { unreadCount, setUnreadCount } = useNotificationStore();
  const [profile, setProfile] = useState<UserResponse | null>(null);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [badges, setBadges] = useState<BadgeResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { wallet, fetchWallet } = useWalletStore();
  const { colors, isDark } = useTheme();
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [assignmentBadge, setAssignmentBadge] = useState(0);

  const handleMenuPress = (label: string, isLogout?: boolean) => {
    if (label === 'Giao diện & Dark Mode') {
      setShowThemeModal(true);
      return;
    }
    if (isLogout) {
      showAppAlert({
        type: 'logout',
        title: 'Đăng xuất khỏi HourLink?',
        message: 'Bạn sẽ cần đăng nhập lại để tiếp tục kết nối và nhận thông báo lịch hẹn.',
        cancelText: 'Ở lại',
        confirmText: 'Đăng xuất',
        onConfirm: async () => {
          await logout();
          router.replace('/(auth)/login');
        },
      });
      return;
    }
    if (label === 'Ví Time Credit') {
      router.push('/profile/wallet' as any);
      return;
    }
    if (label === 'Yêu cầu của tôi') {
      router.push('/profile/help-requests' as any);
      return;
    }
    if (label === 'Lời mời') {
      router.push('/profile/invitations' as any);
      return;
    }
    if (label === 'Đánh giá & Uy tín') {
      router.push('/profile/reputation' as any);
      return;
    }
    if (label === 'Huy hiệu của tôi') {
      router.push({ pathname: '/profile/reputation', params: { tab: 'BADGES' } } as any);
      return;
    }
    if (label === 'Bài tập') {
      router.push('/profile/assignments' as any);
      return;
    }
    if (label === 'Tiến bộ học tập') {
      router.push('/profile/learning-analytics' as any);
      return;
    }
    if (label === 'Lịch rảnh theo tuần') {
      router.push('/profile/availability' as any);
      return;
    }
    if (label === 'Chứng nhận kỹ năng') {
      router.push('/profile/certificates' as any);
      return;
    }
    if (label === 'Báo cáo của tôi') {
      router.push('/report/my-reports' as any);
      return;
    }
    if (label === 'Thông báo') {
      router.push('/notifications' as any);
      return;
    }
    if (label === 'Bảo mật') {
      router.push('/profile/security' as any);
      return;
    }
    if (label === 'Quyền riêng tư') {
      router.push('/profile/privacy' as any);
      return;
    }
    if (label === 'Trợ giúp & FAQ') {
      router.push('/profile/help' as any);
      return;
    }
    if (label === 'Điều khoản dịch vụ') {
      router.push('/legal/terms' as any);
      return;
    }
    showAppAlert({
      type: 'info',
      title: 'Thông báo',
      message: `Tính năng "${label}" đang được phát triển.`,
    });
  };

  const fetchAll = async () => {
    try {
      const { user } = useAuthStore.getState();
      const [profileRes, skillsRes, requestsRes, badgesRes] = await Promise.all([
        UserApi.getMyProfile(),
        SkillApi.getMySkills(),
        HelpRequestApi.getMyRequests(),
        user?.id ? RatingApi.getUserBadges(user.id) : Promise.resolve({ data: { data: [] } }),
        fetchWallet(),
      ]);
      setProfile(profileRes.data.data);
      setSkills(skillsRes.data.data ?? []);
      setRequests(requestsRes.data.data ?? []);
      setBadges(badgesRes.data?.data ?? []);
    } catch (e) {
      console.log('Lỗi tải hồ sơ:', e);
    } finally {
      setLoading(false);
    }
    // Poll unread notification count
    try {
      const nRes = await NotificationApi.getUnreadCount();
      const count = nRes.data?.data?.count ?? 0;
      setUnreadCount(Number(count));
    } catch {
      // ignore silently
    }
    try {
      const dash = await container.assignmentRepository.getDashboardSummary();
      setAssignmentBadge(dash?.totalActionNeeded ?? 0);
    } catch {
      // ignore silently
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchAll();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background, paddingHorizontal: 24, gap: 12 }]}>
        <Ionicons name="alert-circle-outline" size={44} color={colors.textMuted} />
        <Text style={{ color: colors.textMuted, fontSize: 15, textAlign: 'center' }}>Không thể tải hồ sơ</Text>
        <TouchableOpacity
          onPress={() => {
            setLoading(true);
            void fetchAll();
          }}
          style={{
            marginTop: 4,
            paddingHorizontal: 20,
            paddingVertical: 10,
            borderRadius: 12,
            backgroundColor: colors.primary,
          }}
          activeOpacity={0.85}
        >
          <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 14 }}>Thử lại</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const joinDate = profile.createdAt ? new Date(profile.createdAt) : new Date();
  const joinMonthYear = `T${joinDate.getMonth() + 1}/${joinDate.getFullYear()}`;
  const visibleSkills = skills.filter(s => s.status === 'VISIBLE');
  const activeRequests = requests.filter(r => r.status === 'SEARCHING' || r.status === 'ASSIGNED');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Cá nhân</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {/* Bell icon với badge thông báo thực */}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push('/notifications' as any)}
          >
            <Ionicons name="notifications-outline" size={24} color={colors.onSurface} />
            {unreadCount > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>
                  {unreadCount > 9 ? '9+' : String(unreadCount)}
                </Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push('/profile/settings' as any)}
            accessibilityRole="button"
            accessibilityLabel="Mở cài đặt"
          >
            <Ionicons name="settings-outline" size={24} color={colors.onSurface} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Avatar + Info */}
        <View style={styles.infoRow}>
          <View style={styles.avatarWrap}>
            {profile.avatarUrl ? (
              <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarBg]}>
                <Text style={styles.avatarLetter}>
                  {profile.fullName?.charAt(0).toUpperCase() ?? '?'}
                </Text>
              </View>
            )}
            <TouchableOpacity style={styles.editBadge} onPress={() => router.push('/profile/edit' as any)}>
              <Ionicons name="pencil" size={12} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.onSurface }]}>{profile.fullName}</Text>
            <Text style={[styles.subtext, { color: colors.onSurfaceVariant }]}>
              {profile.region ? `${profile.region} · ` : ''}Tham gia từ {joinMonthYear}
            </Text>
            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map(s => (
                <Ionicons
                  key={s}
                  name={s <= Math.round(profile.reputationScore) ? 'star' : 'star-outline'}
                  size={15}
                  color="#F59E0B"
                />
              ))}
              <Text style={[styles.ratingText, { color: colors.onSurface }]}>{profile.reputationScore?.toFixed(1) ?? '0.0'}</Text>
            </View>
          </View>
        </View>

        {/* Stats Row */}
        <View style={[styles.statsRow, { borderColor: colors.outline }]}>
          {[
            { label: 'Số dư',   value: wallet?.balance?.toFixed(1) ?? '-', color: colors.primary },
            { label: 'Đã cho',  value: wallet?.totalUsed?.toFixed(1) ?? '-', color: '#3B82F6' },
            { label: 'Đã nhận', value: wallet?.totalEarned?.toFixed(1) ?? '-', color: '#F59E0B' },
            { label: 'Buổi học', value: String(profile.completedSessions ?? 0), color: '#8B5CF6' },
          ].map((stat, i, arr) => (
            <React.Fragment key={stat.label}>
              <View style={styles.statCell}>
                <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
                <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>{stat.label}</Text>
              </View>
              {i < arr.length - 1 && <View style={[styles.divider, { backgroundColor: colors.outline }]} />}
            </React.Fragment>
          ))}
        </View>

        {/* Skills section */}
        <View style={styles.section}>
          {/* Kỹ năng chia sẻ */}
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Kỹ năng chia sẻ</Text>
            <TouchableOpacity onPress={() => router.push('/profile/skills' as any)}>
              <Text style={styles.actionLink}>Quản lý</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.chipWrap}>
            {visibleSkills.length > 0 ? (
              visibleSkills.map(skill => (
                <View key={skill.id} style={[styles.chipBlue, isDark && { backgroundColor: 'rgba(59,130,246,0.2)' }]}>
                  <Text style={[styles.chipBlueText, isDark && { color: '#93C5FD' }]}>{skill.name}</Text>
                </View>
              ))
            ) : (
              <TouchableOpacity
                style={[styles.emptyChipHint, isDark && { borderColor: colors.outline, backgroundColor: colors.surfaceVariant }]}
                onPress={() => router.push('/(tabs)/post' as any)}
              >
                <Text style={[styles.emptyChipText, isDark && { color: colors.primary }]}>+ Thêm kỹ năng</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Muốn học */}
          <View style={[styles.sectionHeaderRow, { marginTop: Spacing.lg }]}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Muốn học</Text>
            <TouchableOpacity onPress={() => router.push('/profile/help-requests' as any)}>
              <Text style={[styles.actionLink, isDark && { color: colors.primary }]}>Quản lý</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.chipWrap}>
            {activeRequests.length > 0 ? (
              activeRequests.map(req => (
                <View key={req.id} style={[styles.chipOrange, isDark && { backgroundColor: 'rgba(249,115,22,0.2)' }]}>
                  <Text style={[styles.chipOrangeText, isDark && { color: '#FDBA74' }]}>{req.title || req.categoryName || 'Khác'}</Text>
                </View>
              ))
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có dữ liệu</Text>
            )}
          </View>

          {/* Huy hiệu */}
          <View style={[styles.sectionHeaderRow, { marginTop: Spacing.lg }]}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Huy hiệu</Text>
            <TouchableOpacity
              style={styles.badgeActionButton}
              onPress={() => router.push({ pathname: '/profile/reputation', params: { tab: 'BADGES' } } as any)}
            >
              <Ionicons name="ribbon-outline" size={15} color={colors.secondary} />
              <Text style={[styles.actionLink, isDark && { color: colors.primary }]}>Xem tất cả</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.badgeRow}>
            {badges.length > 0 ? (
              badges.slice(0, 3).map(b => {
                const visual = getBadgeVisual(b.code);
                return (
                  <View key={b.id} style={[styles.badgeCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                    <View style={[styles.badgeIcon, { backgroundColor: isDark ? `${visual.color}28` : visual.background }]}>
                      <Ionicons name={visual.icon} size={24} color={visual.color} />
                    </View>
                    <Text style={[styles.badgeLabel, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{b.name}</Text>
                  </View>
                );
              })
            ) : (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>Chưa có huy hiệu nào</Text>
            )}
          </View>
        </View>

        {/* Nghề nghiệp & Ngôn ngữ */}
        {Boolean(profile.occupation?.trim() || profile.languages?.trim()) && (
          <View style={styles.section}>
            {Boolean(profile.occupation?.trim()) && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Nghề nghiệp</Text>
                <View style={styles.chipWrap}>
                  <View style={styles.chipBlue}>
                    <Text style={styles.chipBlueText}>{profile.occupation}</Text>
                  </View>
                </View>
              </>
            )}
            {Boolean(profile.languages?.trim()) && (
              <>
                <Text style={[styles.sectionTitle, { color: colors.onSurface, marginTop: Spacing.md }]}>Ngôn ngữ</Text>
                <View style={styles.chipWrap}>
                  <View style={styles.chipOrange}>
                    <Text style={styles.chipOrangeText}>{profile.languages}</Text>
                  </View>
                </View>
              </>
            )}
          </View>
        )}

        {/* Menu Items (Theo ảnh 3) */}
        <View style={styles.menuSection}>
          <Text style={[styles.sectionTitle, { color: colors.onSurface, marginBottom: Spacing.md, marginTop: Spacing.sm }]}>Cài đặt & Tiện ích</Text>

          {/* Nhóm 1: Hoạt động & Uy tín */}
          {[
            { icon: 'wallet-outline', color: '#059669', bg: '#D1FAE5', label: 'Ví Time Credit', badge: 0 },
            { icon: 'document-text-outline', color: '#2563EB', bg: '#DBEAFE', label: 'Bài tập', badge: assignmentBadge },
            { icon: 'stats-chart-outline', color: '#0D9488', bg: '#CCFBF1', label: 'Tiến bộ học tập', badge: 0 },
            { icon: 'calendar-outline', color: '#10B981', bg: '#D1FAE5', label: 'Lịch rảnh theo tuần', badge: 0 },
            { icon: 'book-outline', color: '#0284C7', bg: '#E0F2FE', label: 'Yêu cầu của tôi', badge: 0 },
            { icon: 'star-outline', color: '#D97706', bg: '#FFEDD5', label: 'Đánh giá & Uy tín', badge: 0 },
            { icon: 'ribbon-outline', color: '#7C3AED', bg: '#EDE9FE', label: 'Huy hiệu của tôi', badge: 0 },
            { icon: 'school-outline', color: '#0D9488', bg: '#CCFBF1', label: 'Chứng nhận kỹ năng', badge: 0 },
            { icon: 'people-outline', color: '#9333EA', bg: '#F3E8FF', label: 'Lời mời', badge: 0 },
          ].map(item => (
            <TouchableOpacity key={item.label} style={[styles.menuItem, { backgroundColor: isDark ? colors.surfaceCard : '#F8FAFC', borderColor: colors.outline }]} onPress={() => handleMenuPress(item.label)}>
              <View style={[styles.menuIconWrap, { backgroundColor: isDark ? `${item.color}26` : item.bg }]}>
                <Ionicons name={item.icon as any} size={20} color={item.color} />
              </View>
              <Text style={[styles.menuLabel, { color: colors.onSurface }]}>{item.label}</Text>
              {item.badge > 0 && (
                <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center', marginRight: 6 }}>
                  <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }}>{item.badge > 99 ? '99+' : item.badge}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}

          <View style={[styles.menuDivider, { backgroundColor: colors.outline }]} />

          {/* Nhóm 2: Cài đặt tài khoản & Giao diện */}
          {[
            { icon: 'moon-outline', color: '#8B5CF6', bg: '#EDE9FE', label: 'Giao diện & Dark Mode' },
            { icon: 'notifications-outline', color: '#EA580C', bg: '#FFEDD5', label: 'Thông báo' },
            { icon: 'lock-closed-outline', color: '#2563EB', bg: '#E0F2FE', label: 'Bảo mật' },
            { icon: 'eye-off-outline', color: '#64748B', bg: '#F1F5F9', label: 'Quyền riêng tư' },
          ].map(item => (
            <TouchableOpacity key={item.label} style={[styles.menuItem, { backgroundColor: isDark ? colors.surfaceCard : '#F8FAFC', borderColor: colors.outline }]} onPress={() => handleMenuPress(item.label)}>
              <View style={[styles.menuIconWrap, { backgroundColor: isDark ? `${item.color}26` : item.bg }]}>
                <Ionicons name={item.icon as any} size={20} color={item.color} />
              </View>
              <Text style={[styles.menuLabel, { color: colors.onSurface }]}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}

          <View style={[styles.menuDivider, { backgroundColor: colors.outline }]} />

          {/* Nhóm 3: Hỗ trợ & Khác */}
          {[
            { icon: 'help-circle-outline', color: '#10B981', bg: '#D1FAE5', label: 'Trợ giúp & FAQ' },
            { icon: 'document-text-outline', color: '#64748B', bg: '#F1F5F9', label: 'Điều khoản dịch vụ' },
            { icon: 'alert-circle-outline', color: '#DC2626', bg: '#FEE2E2', label: 'Báo cáo của tôi' },
          ].map(item => (
            <TouchableOpacity key={item.label} style={[styles.menuItem, { backgroundColor: isDark ? colors.surfaceCard : '#F8FAFC', borderColor: colors.outline }]} onPress={() => handleMenuPress(item.label)}>
              <View style={[styles.menuIconWrap, { backgroundColor: isDark ? `${item.color}26` : item.bg }]}>
                <Ionicons name={item.icon as any} size={20} color={item.color} />
              </View>
              <Text style={[styles.menuLabel, { color: colors.onSurface }]}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}

          <View style={[styles.menuDivider, { backgroundColor: colors.outline }]} />

          {/* Đăng xuất */}
          <TouchableOpacity style={[styles.menuItem, { backgroundColor: isDark ? 'rgba(239,68,68,0.14)' : '#FEF2F2', borderColor: isDark ? 'rgba(248,113,113,0.35)' : '#FEE2E2' }]} onPress={() => handleMenuPress('Đăng xuất', true)}>
            <View style={[styles.menuIconWrap, { backgroundColor: isDark ? 'rgba(239,68,68,0.22)' : '#FEE2E2' }]}>
              <Ionicons name="log-out-outline" size={20} color={isDark ? '#FCA5A5' : '#DC2626'} />
            </View>
            <Text style={[styles.menuLabel, { color: isDark ? '#FCA5A5' : '#DC2626', fontWeight: 'bold' }]}>Đăng xuất</Text>
            <Ionicons name="chevron-forward" size={18} color={isDark ? '#FCA5A5' : '#EF4444'} />
          </TouchableOpacity>
        </View>
      </ScrollView>
      <ThemeSelectorModal visible={showThemeModal} onClose={() => setShowThemeModal(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center:       { flex: 1, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  container:    { flex: 1, backgroundColor: '#fff' },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: '#fff' },
  headerTitle:  { fontSize: 24, fontWeight: 'bold', color: Colors.textPrimary },
  iconBtn:      { marginLeft: Spacing.md, position: 'relative' },
  content:      { paddingBottom: 40 },

  // Notification badge
  notifBadge: {
    position: 'absolute', top: -4, right: -6,
    minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff',
  },
  notifBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // Avatar
  infoRow:      { flexDirection: 'row', paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, alignItems: 'center' },
  avatarWrap:   { position: 'relative', marginRight: Spacing.md },
  avatar:       { width: 78, height: 78, borderRadius: 39 },
  avatarBg:     { backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { color: '#fff', fontSize: 30, fontWeight: 'bold' },
  editBadge:    { position: 'absolute', bottom: 0, right: 0, backgroundColor: Colors.primary, width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },

  name:         { fontSize: 20, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: 3 },
  subtext:      { fontSize: 13, color: Colors.textMuted, marginBottom: 6 },
  ratingRow:    { flexDirection: 'row', alignItems: 'center' },
  ratingText:   { marginLeft: 6, fontSize: 14, fontWeight: 'bold', color: Colors.textPrimary },

  // Stats
  statsRow:     { flexDirection: 'row', paddingVertical: Spacing.md, marginHorizontal: Spacing.md, borderTopWidth: 1, borderBottomWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md },
  statCell:     { flex: 1, alignItems: 'center' },
  statValue:    { fontSize: 18, fontWeight: 'bold', marginBottom: 3 },
  statLabel:    { fontSize: 12, color: Colors.textMuted },
  divider:      { width: 1, backgroundColor: Colors.border, marginVertical: 4 },

  // Section
  section:          { paddingHorizontal: Spacing.md, marginBottom: Spacing.md },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  sectionTitle:     { fontSize: 16, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: Spacing.sm },
  actionLink:       { color: Colors.secondary, fontWeight: '600', fontSize: 14 },

  chipWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chipBlue:      { backgroundColor: '#E0F2FE', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#BAE6FD' },
  chipBlueText:  { color: '#0369A1', fontWeight: '500', fontSize: 13 },
  chipOrange:    { backgroundColor: '#FFF7ED', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#FFEDD5' },
  chipOrangeText:{ color: '#C2410C', fontWeight: '500', fontSize: 13 },

  emptyChipHint: { borderStyle: 'dashed', borderWidth: 1, borderColor: Colors.primary, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  emptyChipText: { color: Colors.primary, fontWeight: '500', fontSize: 13 },
  emptyHint:     { color: Colors.textMuted, fontStyle: 'italic', fontSize: 13 },

  // Badges
  badgeRow:     { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  badgeCard:    { alignItems: 'center', backgroundColor: '#FAFAFA', borderRadius: Radius.lg, padding: Spacing.md, width: 100, borderWidth: 1, borderColor: Colors.border },
  badgeIcon:    { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  badgeLabel:   { fontSize: 12, color: Colors.textMuted, textAlign: 'center', lineHeight: 16 },
  badgeActionButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingLeft: 8 },

  // Menu
  menuSection:  { paddingHorizontal: Spacing.md, marginBottom: Spacing.xl, marginTop: Spacing.md },
  menuItem:     { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', padding: Spacing.md, borderRadius: Radius.lg, marginBottom: 8, borderWidth: 1, borderColor: '#F1F5F9' },
  menuIconWrap: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  menuLabel:    { flex: 1, fontSize: 15, fontWeight: '500', color: Colors.textPrimary },
  menuDivider:  { height: 1, backgroundColor: Colors.border, marginVertical: 8 },
});
