import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { Colors, Radius } from '@constants/Colors';
import NotificationApi from '@api/notification';
import { useNotificationStore } from '@store/notificationStore';
import { saveNotificationsToLocal, getLocalNotifications } from '../src/offline';
import Avatar from '@components/Avatar';
import { notificationTarget } from '@utils/notificationNav';
import { safeGoBack } from '@utils/navigation';
import { useTheme } from '@theme';

type NotifItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string;
  /** Người gây ra thông báo — dùng để hiện ảnh đại diện */
  actorId?: string;
  actorName?: string;
  actorAvatarUrl?: string;
  isRead: boolean;
  createdAt: string;
};

const TYPE_CONFIG: Record<string, { icon: string; color: string; bg: string }> = {
  INVITATION_RECEIVED:     { icon: 'mail-outline',          color: '#0284C7', bg: '#E0F2FE' },
  INVITATION_ACCEPTED:     { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  INVITATION_REJECTED:     { icon: 'close-circle-outline',  color: '#DC2626', bg: '#FEE2E2' },
  INVITATION_RESCHEDULED:  { icon: 'calendar-outline',      color: '#2563EB', bg: '#EFF6FF' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh-circle-outline', color: '#D97706', bg: '#FEF3C7' },
  INVITATION_CANCELLED:    { icon: 'ban-outline',           color: '#64748B', bg: '#F1F5F9' },
  APPOINTMENT_CREATED:     { icon: 'calendar-outline',      color: '#2563EB', bg: '#EFF6FF' },
  APPOINTMENT_CONFIRMED:   { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  APPOINTMENT_CANCELLED:   { icon: 'close-circle-outline',  color: '#DC2626', bg: '#FEE2E2' },
  APPOINTMENT_RESCHEDULED: { icon: 'calendar-outline',      color: '#F97316', bg: '#FFEDD5' },
  APPOINTMENT_COMPLETED:   { icon: 'ribbon-outline',        color: '#9333EA', bg: '#F3E8FF' },
  APPOINTMENT_DISPUTED:    { icon: 'alert-circle-outline',  color: '#EA580C', bg: '#FFEDD5' },
  APPOINTMENT_DISPUTE_RESOLVED: { icon: 'shield-checkmark-outline', color: '#059669', bg: '#D1FAE5' },
  APPOINTMENT_REMINDER:    { icon: 'alarm-outline',         color: '#D97706', bg: '#FEF3C7' },
  NEW_RATING:              { icon: 'star-outline',          color: '#9333EA', bg: '#F3E8FF' },
  NEW_MESSAGE:             { icon: 'chatbubble-ellipses',   color: '#0D9488', bg: '#CCFBF1' },
  CHAT_RESCHEDULE_PROPOSED:{ icon: 'calendar-outline',      color: '#D97706', bg: '#FEF3C7' },
  COMMUNITY_CREDIT_AWARDED:{ icon: 'leaf-outline',          color: '#059669', bg: '#D1FAE5' },
  WALLET_ADJUSTED:         { icon: 'wallet-outline',        color: '#0D9488', bg: '#CCFBF1' },
  COMMUNITY_PARTICIPANT_ABSENT:{ icon: 'close-circle-outline', color: '#DC2626', bg: '#FEE2E2' },
  COMMUNITY_ACTIVITY_CANCELLED:{ icon: 'ban-outline',        color: '#64748B', bg: '#F1F5F9' },
  COMMUNITY_NEW_ACTIVITY:{ icon: 'megaphone-outline',         color: '#0D9488', bg: '#CCFBF1' },
  ASSIGNMENT_ASSIGNED:   { icon: 'document-text-outline',     color: '#2563EB', bg: '#DBEAFE' },
  ASSIGNMENT_SUBMITTED:  { icon: 'paper-plane-outline',       color: '#7C3AED', bg: '#EDE9FE' },
  ASSIGNMENT_GRADED:     { icon: 'checkmark-done-outline',    color: '#059669', bg: '#D1FAE5' },
  ASSIGNMENT_DEADLINE_EXTENDED: { icon: 'time-outline',       color: '#D97706', bg: '#FEF3C7' },
  ASSIGNMENT_DUE_SOON:   { icon: 'alarm-outline',             color: '#D97706', bg: '#FEF3C7' },
  ASSIGNMENT_OVERDUE:    { icon: 'alert-circle-outline',      color: '#DC2626', bg: '#FEE2E2' },
  SYSTEM_BROADCAST:      { icon: 'megaphone-outline',         color: '#2563EB', bg: '#DBEAFE' },
};

/** Huy hiệu nhỏ ở góc avatar cho biết loại thông báo — giống Facebook */
const TYPE_BADGE: Record<string, { icon: string; color: string }> = {
  NEW_MESSAGE:             { icon: 'chatbubble', color: '#0D9488' },
  CHAT_RESCHEDULE_PROPOSED:{ icon: 'calendar',   color: '#D97706' },
  INVITATION_RECEIVED:     { icon: 'mail',       color: '#0284C7' },
  INVITATION_ACCEPTED:     { icon: 'checkmark',  color: '#15803D' },
  INVITATION_REJECTED:     { icon: 'close',      color: '#DC2626' },
  INVITATION_RESCHEDULED:  { icon: 'calendar',   color: '#2563EB' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark', color: '#15803D' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh', color: '#D97706' },
  INVITATION_CANCELLED:    { icon: 'ban',        color: '#64748B' },
  APPOINTMENT_CREATED:     { icon: 'calendar',   color: '#2563EB' },
  APPOINTMENT_CONFIRMED:   { icon: 'checkmark',  color: '#15803D' },
  APPOINTMENT_CANCELLED:   { icon: 'close',      color: '#DC2626' },
  APPOINTMENT_RESCHEDULED: { icon: 'calendar',   color: '#F97316' },
  APPOINTMENT_COMPLETED:   { icon: 'ribbon',     color: '#9333EA' },
  APPOINTMENT_DISPUTED:    { icon: 'alert',      color: '#EA580C' },
  APPOINTMENT_DISPUTE_RESOLVED: { icon: 'shield-checkmark', color: '#059669' },
  APPOINTMENT_REMINDER:    { icon: 'alarm',      color: '#D97706' },
  NEW_RATING:              { icon: 'star',       color: '#9333EA' },
  COMMUNITY_CREDIT_AWARDED:{ icon: 'leaf',       color: '#059669' },
  WALLET_ADJUSTED:         { icon: 'wallet',     color: '#0D9488' },
  COMMUNITY_PARTICIPANT_ABSENT:{ icon: 'close',  color: '#DC2626' },
  COMMUNITY_ACTIVITY_CANCELLED:{ icon: 'ban',    color: '#64748B' },
  COMMUNITY_NEW_ACTIVITY:{ icon: 'megaphone',    color: '#0D9488' },
  ASSIGNMENT_ASSIGNED:   { icon: 'document-text', color: '#2563EB' },
  ASSIGNMENT_SUBMITTED:  { icon: 'paper-plane',  color: '#7C3AED' },
  ASSIGNMENT_GRADED:     { icon: 'checkmark-done', color: '#059669' },
  ASSIGNMENT_DEADLINE_EXTENDED: { icon: 'time',  color: '#D97706' },
  ASSIGNMENT_DUE_SOON:   { icon: 'alarm',        color: '#D97706' },
  ASSIGNMENT_OVERDUE:    { icon: 'alert',        color: '#DC2626' },
  SYSTEM_BROADCAST:      { icon: 'megaphone',    color: '#2563EB' },
};

function timeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(isoStr).toLocaleDateString('vi-VN');
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const {
    notifications,
    realtimeConnected,
    setNotifications,
    markRead,
    markAllRead,
    setUnreadCount,
  } = useNotificationStore();
  const items = notifications as NotifItem[];

  const fetchNotifications = useCallback(async () => {
    setLoading((prev) => (useNotificationStore.getState().notifications.length === 0 ? true : prev));
    try {
      const res = await NotificationApi.getAll();
      const data: NotifItem[] = res.data?.data ?? [];
      setNotifications(data);
      if (data.length > 0) {
        saveNotificationsToLocal(data).catch(() => {});
      }
    } catch (e) {
      console.warn('[Notifications] Lỗi tải thông báo từ mạng, nạp từ SQLite cục bộ:', e);
      const cached = await getLocalNotifications();
      if (cached.length > 0) {
        setNotifications(cached);
        const unread = cached.filter((n) => !n.isRead).length;
        setUnreadCount(unread);
      }
    } finally {
      setLoading(false);
    }
  }, [setNotifications, setUnreadCount]);

  useFocusEffect(useCallback(() => { fetchNotifications(); }, [fetchNotifications]));

  const handleMarkRead = async (item: NotifItem) => {
    if (item.isRead) {
      navigateToRef(item);
      return;
    }
    try {
      await NotificationApi.markRead(item.id);
      markRead(item.id);
      navigateToRef(item);
    } catch {
      navigateToRef(item);
    }
  };

  const navigateToRef = (item: NotifItem) => {
    // Dùng chung logic điều hướng với toast nổi
    const target = notificationTarget(item);
    if (!target) return;
    router.push(
      (target.params
        ? { pathname: target.pathname, params: target.params }
        : target.pathname) as any
    );
  };

  const handleMarkAllRead = async () => {
    try {
      await NotificationApi.markAllRead();
      markAllRead();
    } catch {
      Alert.alert('Lỗi', 'Không thể đánh dấu đã đọc. Vui lòng thử lại.');
    }
  };

  const unreadCount = items.filter(n => !n.isRead).length;

  const renderItem = ({ item }: { item: NotifItem }) => {
    const cfg = TYPE_CONFIG[item.type] ?? { icon: 'notifications-outline', color: '#64748B', bg: '#F1F5F9' };
    const badge = TYPE_BADGE[item.type];
    const hasActor = Boolean(item.actorAvatarUrl || item.actorName);
    return (
      <TouchableOpacity
        style={[
          styles.card,
          { backgroundColor: colors.surfaceCard },
          !item.isRead && { backgroundColor: isDark ? 'rgba(56,189,248,0.12)' : '#F0F9FF' },
        ]}
        onPress={() => handleMarkRead(item)}
        activeOpacity={0.7}
      >
        {/* Unread dot */}
        {!item.isRead && <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />}

        {/* Ảnh đại diện người gửi — không có thì rơi về icon theo loại */}
        {hasActor ? (
          <View style={styles.avatarWrap}>
            <Avatar uri={item.actorAvatarUrl} name={item.actorName} size={46} />
            {badge && (
              <View style={[styles.badge, { backgroundColor: badge.color, borderColor: colors.surfaceCard }]}>
                <Ionicons name={badge.icon as any} size={10} color="#fff" />
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.iconWrap, { backgroundColor: isDark ? `${cfg.color}28` : cfg.bg }]}>
            <Ionicons name={cfg.icon as any} size={22} color={cfg.color} />
          </View>
        )}

        {/* Content */}
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.notifTitle, { color: colors.onSurface }, !item.isRead && styles.notifTitleBold]}>
            {item.title}
          </Text>
          <Text style={[styles.notifBody, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{item.body}</Text>
          <Text style={[styles.notifTime, { color: colors.textMuted }]}>{timeAgo(item.createdAt)}</Text>
        </View>

        {/* Arrow */}
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} style={{ marginLeft: 4 }} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/home')} style={styles.navIcon}>
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 4 }}>
          <View style={styles.headerTitleRow}>
            <Text style={[styles.headerTitle, { color: colors.onSurface }]}>Thông báo</Text>
            {realtimeConnected && (
              <View
                style={[
                  styles.liveBadge,
                  {
                    backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#ECFDF5',
                    borderColor: isDark ? 'rgba(52,211,153,0.4)' : '#A7F3D0',
                  },
                ]}
              >
                <View style={styles.liveDot} />
                <Text style={[styles.liveText, { color: isDark ? '#6EE7B7' : '#047857' }]}>
                  Trực tuyến
                </Text>
              </View>
            )}
          </View>
          {unreadCount > 0 && (
            <Text style={[styles.headerSub, { color: isDark ? colors.primary : '#047857' }]}>{unreadCount} thông báo chưa đọc</Text>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity
            style={[
              styles.markAllBtn,
              {
                backgroundColor: isDark ? colors.primaryContainer : '#ECFDF5',
                borderColor: isDark ? colors.primary : '#A7F3D0',
              },
            ]}
            onPress={handleMarkAllRead}
          >
            <Ionicons name="checkmark-done-outline" size={17} color={isDark ? colors.onPrimaryContainer : '#047857'} style={{ marginRight: 4 }} />
            <Text style={[styles.markAllText, { color: isDark ? colors.onPrimaryContainer : '#047857' }]}>Đọc tất cả</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <View style={[styles.emptyIconWrap, { backgroundColor: colors.surfaceVariant }]}>
            <Ionicons name="notifications-off-outline" size={52} color={colors.textMuted} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Chưa có thông báo nào</Text>
          <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
            Khi bạn nhận được lời mời hoặc có cập nhật mới, thông báo sẽ xuất hiện ở đây.
          </Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingVertical: 8 }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.outline, marginHorizontal: 16 }} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  navIcon: { padding: 4 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#0F172A' },
  liveBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 8, paddingVertical: 2,
    borderRadius: 999, borderWidth: 1,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  liveText: { fontSize: 10.5, fontWeight: '700' },
  headerSub: { fontSize: 12, color: Colors.primary, marginTop: 1 },
  markAllBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 20, backgroundColor: '#F0FDF4',
    borderWidth: 1, borderColor: '#A7F3D0',
  },
  markAllText: { fontSize: 13, fontWeight: '600', color: Colors.primary },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyIconWrap: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: 'bold', color: '#0F172A', textAlign: 'center' },
  emptyDesc: {
    fontSize: 13, color: '#94A3B8', textAlign: 'center',
    lineHeight: 20, maxWidth: 280, marginTop: 8,
  },

  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 14,
    position: 'relative',
  },
  cardUnread: { backgroundColor: '#F0F9FF' },
  unreadDot: {
    position: 'absolute', left: 6, top: '50%',
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: Colors.primary,
    transform: [{ translateY: -4 }],
  },
  iconWrap: {
    width: 46, height: 46, borderRadius: 23,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    right: -2, bottom: -2,
    width: 19, height: 19, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
  notifTitle: { fontSize: 14, color: '#334155', lineHeight: 20, marginBottom: 2 },
  notifTitleBold: { fontWeight: '700' },
  notifBody: { fontSize: 13, color: '#64748B', lineHeight: 18, marginBottom: 4 },
  notifTime: { fontSize: 11, color: '#94A3B8' },
});
