import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { Colors, Spacing, Radius } from '@constants/Colors';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import CommunityApi from '@api/community';
import type { ActivityResponse } from '@types';
import { useAuthStore } from '@store/authStore';
import { openCommunityChat } from '@utils/chatNav';
import { useTheme } from '@theme';

export default function CommunityHomeScreen() {
  const router = useRouter();
  const { role, user } = useAuthStore();
  const { colors, isDark } = useTheme();
  const [activities, setActivities] = useState<ActivityResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [followLoadingId, setFollowLoadingId] = useState<string>();

  // Chỉ Organization hoặc Admin mới được phép tạo hoạt động cộng đồng (theo thiết kế)
  const canCreate = role?.includes('ROLE_ORGANIZATION') || role?.includes('ROLE_ADMIN') || user?.userType === 'organization' || user?.userType === 'admin';

  const fetchActivities = async () => {
    try {
      const res = await CommunityApi.getCommunityFeed(0, 50);
      setActivities(res.data?.data?.content || []);
    } catch (e) {
      console.error('Lỗi tải hoạt động cộng đồng:', e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchActivities();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchActivities();
    setRefreshing(false);
  };

  const toggleFollow = async (item: ActivityResponse) => {
    if (followLoadingId) return;
    try {
      setFollowLoadingId(item.organizerId);
      if (item.organizerFollowed) {
        await CommunityApi.unfollowOrganization(item.organizerId);
      } else {
        await CommunityApi.followOrganization(item.organizerId);
      }
      setActivities(current => current.map(activity =>
        activity.organizerId === item.organizerId
          ? { ...activity, organizerFollowed: !item.organizerFollowed }
          : activity
      ));
    } catch (error: any) {
      Alert.alert('Lỗi', error?.response?.data?.message || 'Không thể cập nhật theo dõi.');
    } finally {
      setFollowLoadingId(undefined);
    }
  };

  const renderItem = ({ item }: { item: ActivityResponse }) => (
    <TouchableOpacity 
      style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
      onPress={() => router.push(
        item.registered
          ? `/community/evidence/${item.id}` as any
          : `/community/${item.id}` as any
      )}
      // Thẻ ngoài chứa nút nhắn tin / theo dõi → không gán role="button" để tránh <button> lồng <button> trên Web
      accessibilityLabel={item.registered
        ? `Mở minh chứng cho hoạt động ${item.title}`
        : `Xem hoạt động ${item.title}`}
    >
      <View style={styles.cardHeader}>
        <TouchableOpacity
          style={styles.orgInfo}
          disabled={!user?.id || user.id === item.organizerId}
          onPress={(event) => {
            event.stopPropagation();
            if (item.registered) {
              openCommunityChat(router, item.id);
            } else {
              Alert.alert('Chưa thể nhắn tin', 'Bạn cần đăng ký hoạt động trước khi nhắn tin với tổ chức.');
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={`Nhắn tin với ${item.organizerName}`}
        >
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[styles.avatarLetter, { color: colors.onPrimary }]}>{item.organizerName.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={[styles.orgName, { color: colors.onSurface }]}>{item.organizerName}</Text>
          {!!user?.id && user.id !== item.organizerId && item.registered && (
            <Ionicons name="chatbubble-ellipses-outline" size={17} color={colors.primary} style={styles.chatIcon} />
          )}
        </TouchableOpacity>
        <View style={styles.headerActions}>
          {!!user?.id && user.id !== item.organizerId && (
            <TouchableOpacity
              style={[
                styles.followIconButton,
                { backgroundColor: colors.surfaceVariant, borderColor: colors.outline },
                item.organizerFollowed && {
                  backgroundColor: isDark ? colors.primaryContainer : '#ECFDF5',
                  borderColor: colors.primary,
                },
              ]}
              onPress={(event) => {
                event.stopPropagation();
                toggleFollow(item);
              }}
              disabled={followLoadingId === item.organizerId}
              accessibilityRole="button"
              accessibilityLabel={item.organizerFollowed
                ? `Bỏ theo dõi ${item.organizerName}`
                : `Theo dõi ${item.organizerName}`}
            >
              {followLoadingId === item.organizerId
                ? <ActivityIndicator size="small" color={colors.primary} />
                : <Ionicons
                    name={item.organizerFollowed ? 'checkmark-circle' : 'person-add-outline'}
                    size={18}
                    color={colors.primary}
                  />}
            </TouchableOpacity>
          )}
          <View style={[styles.badge, { backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7' }]}>
            <Text style={[styles.badgeText, { color: isDark ? '#FBBF24' : '#B45309' }]}>~{item.creditReward} TC</Text>
          </View>
        </View>
      </View>
      
      <Text style={[styles.title, { color: colors.onSurface }]}>{item.title}</Text>
      <Text style={[styles.desc, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{item.description}</Text>

      <View style={[styles.footer, { borderTopColor: colors.outline }]}>
        <View style={styles.footerItem}>
          <Ionicons name="calendar-outline" size={14} color={colors.onSurfaceVariant} />
          <Text style={[styles.footerText, { color: colors.onSurfaceVariant }]}>
            {new Date(item.startTime).toLocaleDateString('vi-VN')}
          </Text>
        </View>
        <View style={styles.footerItem}>
          <Ionicons name="people-outline" size={14} color={colors.onSurfaceVariant} />
          <Text style={[styles.footerText, { color: colors.onSurfaceVariant }]}>
            {item.registeredCount} / {item.maxParticipants || '∞'}
          </Text>
        </View>
        {item.registered && (
          <View style={[styles.registeredBadge, { backgroundColor: isDark ? colors.primaryContainer : '#D1FAE5' }]}>
            <Text style={[styles.registeredText, { color: isDark ? colors.onPrimaryContainer : '#047857' }]}>Đã đăng ký</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.shortcutRow}>
        <TouchableOpacity
          style={[styles.shortcut, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
          onPress={() => router.push('/community/following' as any)}
        >
          <Ionicons name="people-circle-outline" size={18} color={isDark ? colors.primary : '#047857'} />
          <Text style={[styles.shortcutText, { color: isDark ? colors.primary : '#047857' }]}>Đang theo dõi</Text>
        </TouchableOpacity>
        {canCreate && (
          <TouchableOpacity
            style={[styles.shortcut, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={() => router.push('/community/mine' as any)}
          >
            <Ionicons name="settings-outline" size={18} color={isDark ? colors.primary : '#047857'} />
            <Text style={[styles.shortcutText, { color: isDark ? colors.primary : '#047857' }]}>Quản lý</Text>
          </TouchableOpacity>
        )}
      </View>
      {canCreate && (
        <TouchableOpacity 
          style={[styles.createBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/community/create' as any)}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.onPrimary} style={{ marginRight: 6 }} />
          <Text style={[styles.createBtnText, { color: colors.onPrimary }]}>Tạo hoạt động mới</Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={activities}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="leaf-outline" size={44} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.onSurfaceVariant }]}>Hiện chưa có hoạt động cộng đồng nào đang mở.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  createBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center',
    backgroundColor: Colors.primary, 
    margin: Spacing.md, 
    padding: 12, 
    borderRadius: Radius.md 
  },
  createBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  listContent: { padding: Spacing.md, paddingBottom: 40 },
  
  card: {
    backgroundColor: '#fff',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  orgInfo: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary, justifyContent: 'center', alignItems: 'center', marginRight: 8 },
  avatarLetter: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  orgName: { fontSize: 14, fontWeight: '500', color: Colors.textPrimary },
  chatIcon: { marginLeft: 7 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  followIconButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border, borderRadius: 15, backgroundColor: '#FFFFFF' },
  followIconButtonActive: { borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' },
  badge: { backgroundColor: '#FEF3C7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  badgeText: { color: '#D97706', fontSize: 12, fontWeight: 'bold' },
  
  title: { fontSize: 16, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: 6 },
  desc: { fontSize: 14, color: Colors.textMuted, lineHeight: 20, marginBottom: 12 },
  
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footerText: { fontSize: 13, color: Colors.textMuted },
  
  registeredBadge: { marginLeft: 'auto', backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  registeredText: { color: '#059669', fontSize: 12, fontWeight: 'bold' },

  emptyBox: { alignItems: 'center', marginTop: 60, padding: 20 },
  emptyText: { color: Colors.textMuted, marginTop: 12, textAlign: 'center' },
  shortcutRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: Spacing.md, paddingTop: 10 },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: Colors.border, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 7, borderRadius: Radius.md },
  shortcutText: { color: Colors.primary, fontWeight: '600', fontSize: 13 }
});
