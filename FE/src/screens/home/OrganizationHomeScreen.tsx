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
import { Feather, Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import { useAuthStore } from '@store/authStore';
import { useChatStore } from '@store/chatStore';
import { useNotificationStore } from '@store/notificationStore';
import CommunityApi from '@api/community';
import ChatApi from '@api/chat';
import type { ActivityResponse } from '@types';

export default function OrganizationHomeScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const { user } = useAuthStore();
  const { totalUnread: chatUnread, setTotalUnread: setChatUnread } = useChatStore();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const [activities, setActivities] = useState<ActivityResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await CommunityApi.getMyActivities(0, 100);
      setActivities(data.data?.content || []);
    } catch {
      setActivities([]);
    } finally {
      setLoading(false);
    }

    // Chat lỗi không được làm mất dữ liệu hoạt động trên Home tổ chức.
    try {
      const unreadResponse = await ChatApi.getUnreadCount();
      setChatUnread(unreadResponse.data?.data ?? 0);
    } catch {
      // Danh sách chat vẫn có thể mở và tự tải lại qua REST.
    }
  }, [setChatUnread]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const totalRegistrations = activities.reduce(
    (sum, item) => sum + item.registeredCount,
    0,
  );

  return (
    <FlatList
      style={styles.screen}
      data={activities.slice(0, 5)}
      keyExtractor={item => item.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.primary}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      contentContainerStyle={styles.container}
      ListHeaderComponent={
        <>
          <View style={styles.welcomeRow}>
            <View style={styles.welcomeText}>
              <Text style={styles.greeting}>Xin chào,</Text>
              <Text style={styles.name}>{user?.fullName || 'Tổ chức'}</Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.chatButton}
                onPress={() => router.push('/notifications' as any)}
                accessibilityRole="button"
                accessibilityLabel={`Thông báo${unreadCount > 0 ? `, ${unreadCount} chưa đọc` : ''}`}
              >
                <Ionicons name="notifications-outline" size={23} color={colors.textPrimary} />
                {unreadCount > 0 && (
                  <View style={styles.chatBadge}>
                    <Text style={styles.chatBadgeText}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.chatButton}
                onPress={() => router.push('/chat' as any)}
                accessibilityRole="button"
                accessibilityLabel={`Tin nhắn${chatUnread > 0 ? `, ${chatUnread} chưa đọc` : ''}`}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.textPrimary} />
                {chatUnread > 0 && (
                  <View style={styles.chatBadge}>
                    <Text style={styles.chatBadgeText}>
                      {chatUnread > 99 ? '99+' : chatUnread}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.stats}>
            <Stat value={activities.length} label="Hoạt động" styles={styles} />
            <Stat value={totalRegistrations} label="Đang đăng ký" styles={styles} />
          </View>

          <View style={styles.quickRow}>
            <Quick
              icon="plus-circle"
              label="Tạo hoạt động"
              colors={colors}
              styles={styles}
              onPress={() => router.push('/community/create' as any)}
            />
            <Quick
              icon="list"
              label="Quản lý tất cả"
              colors={colors}
              styles={styles}
              onPress={() => router.push('/community/mine' as any)}
            />
          </View>

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Hoạt động gần đây</Text>
            <TouchableOpacity onPress={() => router.push('/community/mine' as any)}>
              <Text style={styles.link}>Xem tất cả</Text>
            </TouchableOpacity>
          </View>
          {loading && <ActivityIndicator color={colors.primary} />}
        </>
      }
      ListEmptyComponent={
        !loading
          ? <Text style={styles.empty}>Chưa có hoạt động nào. Hãy tạo hoạt động đầu tiên.</Text>
          : undefined
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.card}
          onPress={() => item.registeredCount > 0
            ? router.push(`/community/manage/${item.id}` as any)
            : router.push(`/community/${item.id}` as any)}
        >
          <View style={styles.cardTop}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.badge}>{item.status}</Text>
          </View>
          <Text style={styles.meta}>{new Date(item.startTime).toLocaleString('vi-VN')}</Text>
          <Text style={styles.pending}>
            {item.registeredCount} người {new Date(item.endTime) <= new Date()
              ? 'chờ xác nhận'
              : 'đã đăng ký'}
          </Text>
        </TouchableOpacity>
      )}
    />
  );
}

function Stat({ value, label, styles }: { value: number; label: string; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Quick({ icon, label, onPress, colors, styles }: { icon: any; label: string; onPress: () => void; colors: ColorScheme; styles: ReturnType<typeof createStyles> }) {
  return (
    <TouchableOpacity style={styles.quick} onPress={onPress}>
      <Feather name={icon} size={20} color={colors.onPrimary} />
      <Text style={styles.quickText}>{label}</Text>
    </TouchableOpacity>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgScreen },
  container: { padding: Spacing.lg, paddingBottom: 40 },
  welcomeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  welcomeText: { flex: 1 },
  greeting: { color: colors.textSecondary },
  name: { fontSize: 23, fontWeight: 'bold', color: colors.textPrimary, marginTop: 2 },
  chatButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
  },
  chatBadge: {
    position: 'absolute',
    right: -3,
    top: -4,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.surfaceCard,
  },
  chatBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 12 },
  stat: {
    flex: 1,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Radius.lg,
    padding: 16,
    alignItems: 'center',
  },
  statValue: { fontSize: 25, fontWeight: 'bold', color: colors.primary },
  statLabel: { color: colors.textMuted, marginTop: 4 },
  quickRow: { flexDirection: 'row', gap: 10, marginVertical: 18 },
  quick: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: Radius.md,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  quickText: { color: colors.onPrimary, fontWeight: 'bold' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 17, fontWeight: 'bold', color: colors.textPrimary },
  link: { color: colors.primary, fontWeight: '600' },
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, fontWeight: 'bold', fontSize: 15, color: colors.textPrimary },
  badge: { color: colors.primary, fontSize: 11, fontWeight: '600' },
  meta: { color: colors.textMuted, marginTop: 6 },
  pending: { color: isDark ? '#FBBF24' : '#D97706', marginTop: 7, fontWeight: '600' },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 30 },
});
