import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import CommunityApi from '@api/community';
import { safeGoBack } from '@utils/navigation';
import type { ActivityResponse } from '@types';

const statusLabel: Record<string, string> = { OPEN: 'Đang mở', CLOSED: 'Đã đóng đăng ký', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' };

export default function MyCommunityActivitiesScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const [items, setItems] = useState<ActivityResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try { const { data } = await CommunityApi.getMyActivities(0, 100); setItems(data.data?.content || []); }
    catch (e: any) { Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể tải hoạt động của bạn.'); }
    finally { setLoading(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const close = (item: ActivityResponse) => Alert.alert('Đóng đăng ký', `Đóng đăng ký “${item.title}”?`, [
    { text: 'Không', style: 'cancel' },
    { text: 'Đóng', onPress: async () => { try { await CommunityApi.closeRegistration(item.id); load(); } catch (e: any) { Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể đóng đăng ký.'); } } },
  ]);
  const remove = (item: ActivityResponse) => Alert.alert('Xóa hoạt động', 'Chỉ xóa được khi không còn người đang đăng ký. Bạn chắc chắn muốn xóa?', [
    { text: 'Không', style: 'cancel' },
    { text: 'Xóa', style: 'destructive', onPress: async () => { try { await CommunityApi.deleteActivity(item.id); load(); } catch (e: any) { Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể xóa hoạt động.'); } } },
  ]);
  const cancel = (item: ActivityResponse) => Alert.alert(
    'Hủy hoạt động',
    `Hủy “${item.title}”? Những người đang đăng ký sẽ được thông báo và không nhận Credit.`,
    [
      { text: 'Quay lại', style: 'cancel' },
      { text: 'Hủy hoạt động', style: 'destructive', onPress: async () => {
        try { await CommunityApi.cancelActivity(item.id); await load(); }
        catch (e: any) { Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể hủy hoạt động.'); }
      } },
    ],
  );

  return <SafeAreaView style={styles.container}>
    <View style={styles.header}><TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/home')}><Ionicons name="arrow-back" size={24} color={colors.textPrimary} /></TouchableOpacity><Text style={styles.headerTitle}>Hoạt Động Của Tôi</Text><TouchableOpacity onPress={() => router.push('/community/create' as any)}><Ionicons name="add-circle" size={26} color={colors.primary} /></TouchableOpacity></View>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View> : <FlatList data={items} keyExtractor={i => i.id} contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />} ListEmptyComponent={<Text style={styles.empty}>Bạn chưa tạo hoạt động nào.</Text>} renderItem={({ item }) => <View style={styles.card}>
      <TouchableOpacity onPress={() => router.push(`/community/${item.id}` as any)}><View style={styles.top}><Text style={styles.title}>{item.title}</Text><Text style={styles.status}>{statusLabel[item.status]}</Text></View><Text style={styles.meta}>{new Date(item.startTime).toLocaleString('vi-VN')} · {item.registeredCount} chờ xác nhận</Text></TouchableOpacity>
      <View style={styles.actions}>
        <Action label="Người tham gia" icon="people-outline" colors={colors} styles={styles} onPress={() => router.push(`/community/manage/${item.id}` as any)} />
        {item.status === 'OPEN' && <Action label="Sửa" icon="create-outline" colors={colors} styles={styles} onPress={() => router.push({ pathname: '/community/create', params: { editId: item.id } } as any)} />}
        {item.status === 'OPEN' && <Action label="Đóng" icon="lock-closed-outline" colors={colors} styles={styles} onPress={() => close(item)} />}
        {(item.status === 'OPEN' || item.status === 'CLOSED') && <Action label="Hủy" icon="ban-outline" danger colors={colors} styles={styles} onPress={() => cancel(item)} />}
        {(item.status === 'OPEN' || item.status === 'CLOSED') && <Action label="Xóa" icon="trash-outline" danger colors={colors} styles={styles} onPress={() => remove(item)} />}
      </View>
    </View>} />}
  </SafeAreaView>;
}
function Action({ label, icon, onPress, danger, colors, styles }: { label: string; icon: any; onPress: () => void; danger?: boolean; colors: ColorScheme; styles: ReturnType<typeof createStyles> }) { return <TouchableOpacity style={styles.action} onPress={onPress}><Ionicons name={icon} size={16} color={danger ? colors.danger : colors.primary} /><Text style={[styles.actionText, danger && { color: colors.danger }]}>{label}</Text></TouchableOpacity>; }
const createStyles = (colors: ColorScheme, _isDark: boolean) => StyleSheet.create({ container: { flex: 1, backgroundColor: colors.bgScreen }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }, headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary }, center: { flex: 1, justifyContent: 'center', alignItems: 'center' }, list: { padding: Spacing.md }, empty: { textAlign: 'center', color: colors.textMuted, marginTop: 50 }, card: { backgroundColor: colors.surfaceCard, padding: Spacing.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: colors.border, marginBottom: 12 }, top: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, title: { flex: 1, fontSize: 16, fontWeight: 'bold', color: colors.textPrimary }, status: { color: colors.primary, fontSize: 12, fontWeight: '600' }, meta: { color: colors.textMuted, marginTop: 8 }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 12, paddingTop: 12 }, action: { flexDirection: 'row', alignItems: 'center', gap: 4 }, actionText: { color: colors.primary, fontSize: 13, fontWeight: '600' } });
