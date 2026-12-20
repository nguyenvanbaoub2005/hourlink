import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { Colors, Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme';
import AppointmentApi from '@api/appointment';
import Avatar from '@components/Avatar';
import CancelAppointmentModal from '@components/CancelAppointmentModal';
import FollowUpBookingModal from '@components/FollowUpBookingModal';
import { useAuthStore } from '@store/authStore';
import { saveAppointmentsToLocal, getLocalAppointments } from '../../src/offline';
import { showAppAlert } from '../../src/components/AppAlertModal';
import type { AppointmentItem } from '@types';

const STATUS_CONFIG: Record<string, { label: string; color: string; darkColor: string; bg: string; icon: any }> = {
  PENDING:     { label: 'Chờ xác nhận',     color: '#B45309', darkColor: '#FBBF24', bg: '#FEF3C7', icon: 'time-outline' },
  CONFIRMED:   { label: 'Đã xác nhận',      color: '#15803D', darkColor: '#34D399', bg: '#DCFCE7', icon: 'checkmark-circle-outline' },
  UPCOMING:    { label: 'Sắp diễn ra',      color: '#0284C7', darkColor: '#38BDF8', bg: '#E0F2FE', icon: 'calendar-outline' },
  IN_PROGRESS: { label: 'Đang diễn ra',     color: '#0D9488', darkColor: '#2DD4BF', bg: '#CCFBF1', icon: 'play-circle-outline' },
  COMPLETED:   { label: 'Hoàn thành',       color: '#7E22CE', darkColor: '#D8B4FE', bg: '#F3E8FF', icon: 'ribbon-outline' },
  CANCELLED:   { label: 'Đã hủy',           color: '#475569', darkColor: '#CBD5E1', bg: '#F1F5F9', icon: 'close-circle-outline' },
  DISPUTED:    { label: 'Có tranh chấp',    color: '#DC2626', darkColor: '#FCA5A5', bg: '#FEE2E2', icon: 'alert-circle-outline' },
  RESCHEDULED: { label: 'Đề xuất đổi lịch', color: '#C2410C', darkColor: '#FDBA74', bg: '#FFEDD5', icon: 'repeat-outline' },
};

type AppointmentTab = 'UPCOMING' | 'IN_PROGRESS' | 'HISTORY';

const TABS: { id: AppointmentTab; label: string }[] = [
  { id: 'UPCOMING', label: 'Sắp tới' },
  { id: 'IN_PROGRESS', label: 'Đang diễn ra' },
  { id: 'HISTORY', label: 'Lịch sử' },
];

function filterAppointmentsByTab(items: any[], tab: AppointmentTab) {
  return items.filter((apt) => {
    const s = (apt.status || '').toUpperCase();
    if (tab === 'UPCOMING') {
      return ['PENDING', 'CONFIRMED', 'UPCOMING', 'RESCHEDULED'].includes(s);
    }
    if (tab === 'IN_PROGRESS') {
      return s === 'IN_PROGRESS';
    }
    if (tab === 'HISTORY') {
      return ['COMPLETED', 'CANCELLED', 'DISPUTED'].includes(s);
    }
    return false;
  });
}

export default function AppointmentsScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const currentUser = useAuthStore((state) => state.user);
  const [activeTab, setActiveTab] = useState<AppointmentTab>('UPCOMING');
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [tabCounts, setTabCounts] = useState<Record<AppointmentTab, number>>({
    UPCOMING: 0,
    IN_PROGRESS: 0,
    HISTORY: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ id: string; title: string } | null>(null);
  const [followUpTarget, setFollowUpTarget] = useState<AppointmentItem | null>(null);

  const fetchTabCounts = useCallback(async () => {
    const countEntries = await Promise.all(TABS.map(async ({ id: tabId }) => {
      try {
        const response = await AppointmentApi.getMyAppointments(tabId, 0, 1);
        const pageData = response.data?.data;
        const count = Array.isArray(pageData)
          ? pageData.length
          : pageData?.totalElements ?? pageData?.content?.length ?? 0;
        return [tabId, count] as const;
      } catch {
        // Ngoại tuyến: Không log console.error để tránh hiện thanh lỗi LogBox đỏ trên máy
        return null;
      }
    }));

    // Nếu không kết nối được mạng (offline) -> tính toán số lượng badge từ SQLite
    const hasNetworkSuccess = countEntries.some((e) => e !== null);
    if (!hasNetworkSuccess) {
      try {
        const allCached = await getLocalAppointments();
        setTabCounts({
          UPCOMING: filterAppointmentsByTab(allCached, 'UPCOMING').length,
          IN_PROGRESS: filterAppointmentsByTab(allCached, 'IN_PROGRESS').length,
          HISTORY: filterAppointmentsByTab(allCached, 'HISTORY').length,
        });
      } catch {}
      return;
    }

    setTabCounts((current) => {
      const next = { ...current };
      countEntries.forEach((entry) => {
        if (entry) next[entry[0]] = entry[1];
      });
      return next;
    });
  }, []);

  const fetchAppointments = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const countsPromise = fetchTabCounts();
      const res = await AppointmentApi.getMyAppointments(activeTab, 0, 50);
      let list: AppointmentItem[] = [];
      if (res.data?.data?.content) {
        list = res.data.data.content;
      } else if (Array.isArray(res.data?.data)) {
        list = res.data.data as any;
      }
      setAppointments(list);
      // Lưu đệm vào SQLite cục bộ (Offline-First)
      if (list.length > 0) {
        saveAppointmentsToLocal(list).catch(() => {});
      }
      await countsPromise;
    } catch {
      // Ngoại tuyến: nạp từ SQLite cục bộ và lọc đúng theo tab đang chọn
      try {
        const cached = await getLocalAppointments();
        const filtered = filterAppointmentsByTab(cached, activeTab);
        setAppointments(filtered);
      } catch {
        setAppointments([]);
      }
      if (isRefresh) {
        showAppAlert({
          type: 'offline',
          title: 'Đang ngoại tuyến',
          message: 'Không thể kết nối máy chủ. Ứng dụng đang hiển thị các lịch hẹn lưu trong máy của bạn.',
          confirmText: 'Đã hiểu',
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, fetchTabCounts]);

  useFocusEffect(
    useCallback(() => {
      fetchAppointments();
    }, [fetchAppointments])
  );

  const handleRespond = async (id: string, action: 'CONFIRM' | 'CANCEL', title: string) => {
    if (action === 'CANCEL') {
      setCancelTarget({ id, title });
      return;
    }
    showAppAlert({
      type: 'info',
      title: 'Xác nhận lịch hẹn',
      message: `Bạn có chắc chắn muốn xác nhận buổi hẹn "${title}" không?`,
      confirmText: 'Đồng ý',
      cancelText: 'Bỏ qua',
      onConfirm: async () => {
        try {
          setActionLoading(id);
          await AppointmentApi.respond(id, { action });
          showAppAlert({
            type: 'success',
            title: 'Thành công',
            message: 'Đã xác nhận lịch hẹn.',
            confirmText: 'Đã hiểu',
          });
          fetchAppointments();
        } catch (err: any) {
          showAppAlert({
            type: 'error',
            title: 'Lỗi',
            message: err?.response?.data?.message || 'Không thể xác nhận lịch hẹn.',
            confirmText: 'Đóng',
          });
        } finally {
          setActionLoading(null);
        }
      },
    });
  };

  const submitCancellation = async (reason: string) => {
    if (!cancelTarget) return;
    try {
      setActionLoading(cancelTarget.id);
      await AppointmentApi.respond(cancelTarget.id, { action: 'CANCEL', reason });
      setCancelTarget(null);
      showAppAlert({
        type: 'success',
        title: 'Đã hủy lịch hẹn',
        message: 'Lý do hủy đã được gửi cho người còn lại.',
        confirmText: 'Đã hiểu',
      });
      await fetchAppointments();
    } catch (err: any) {
      showAppAlert({
        type: 'error',
        title: 'Lỗi',
        message: err?.response?.data?.message || 'Không thể hủy lịch hẹn.',
        confirmText: 'Đóng',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleVerify = (item: AppointmentItem) => {
    const isOffline = item.meetingType?.toUpperCase() === 'OFFLINE' || (item as any).format === 'offline';
    const openVerification = (allowEarlyStart: boolean) => router.push({
      pathname: isOffline ? '/appointment/qr' : '/appointment/otp',
      params: {
        id: item.id,
        allowEarlyStart: allowEarlyStart ? 'true' : 'false',
      },
    } as any);
    const startAt = Date.parse(
      `${item.appointmentDate}T${item.startTime?.slice(0, 8) || '00:00:00'}`,
    );

    if (Number.isFinite(startAt) && Date.now() < startAt) {
      Alert.alert(
        'Chưa tới giờ hẹn',
        `Lịch bắt đầu lúc ${item.startTime?.slice(0, 5)} ngày ${item.appointmentDate}. Bạn vẫn muốn bắt đầu sớm?`,
        [
          { text: 'Chưa bắt đầu', style: 'cancel' },
          { text: 'Vẫn bắt đầu', onPress: () => openVerification(true) },
        ],
      );
      return;
    }

    openVerification(false);
  };

  const renderCard = ({ item }: { item: AppointmentItem }) => {
    const statusStr = (item.status || 'PENDING').toUpperCase();
    const statusCfg = STATUS_CONFIG[statusStr] || STATUS_CONFIG.PENDING;
    const isLoading = actionLoading === item.id;
    const titleStr = item.title || (item as any).content || 'Buổi hỗ trợ kỹ năng';
    const tcAmount = item.timeCreditAmount || (item as any).timeCredit || 1;
    const isOffline = item.meetingType?.toUpperCase() === 'OFFLINE' || (item as any).format === 'offline';
    const canRespond = !item.proposedById || item.proposedById !== currentUser?.id;
    const endAt = Date.parse(`${item.appointmentDate}T${item.endTime?.slice(0, 8) || '00:00:00'}`);
    const isExpired = Number.isFinite(endAt) && endAt < Date.now();
    const canAccept = canRespond && !isExpired;

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}
        activeOpacity={0.8}
        onPress={() => router.push(`/appointment/${item.id}` as any)}
      >
        {/* Top Row: Date & Status Badge */}
        <View style={styles.cardHeader}>
          <View style={styles.dateBadge}>
            <Ionicons name="calendar-outline" size={14} color={colors.onSurfaceVariant} />
            <Text style={[styles.dateText, { color: colors.onSurfaceVariant }]}>
              {item.appointmentDate} • {item.startTime?.slice(0, 5)} - {item.endTime?.slice(0, 5)}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: isDark ? `${statusCfg.darkColor}24` : statusCfg.bg }]}>
            <Ionicons name={statusCfg.icon} size={13} color={isDark ? statusCfg.darkColor : statusCfg.color} style={{ marginRight: 4 }} />
            <Text style={[styles.statusText, { color: isDark ? statusCfg.darkColor : statusCfg.color }]}>{statusCfg.label}</Text>
          </View>
        </View>

        {/* Title and Skill */}
        <Text style={[styles.title, { color: colors.onSurface }]} numberOfLines={2}>{titleStr}</Text>
        {(!!item.skillName || Boolean(item.sessionNumber && item.sessionNumber > 1)) && (
          <View style={styles.tagRow}>
            {!!item.skillName && (
              <View style={[styles.skillTag, { backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : '#E0F2FE' }]}>
                <Ionicons name="ribbon-outline" size={13} color={isDark ? '#38BDF8' : '#0284C7'} />
                <Text style={[styles.skillText, { color: isDark ? '#7DD3FC' : '#0284C7' }]}>{item.skillName}</Text>
              </View>
            )}
            {Boolean(item.sessionNumber && item.sessionNumber > 1) && (
              <View style={[styles.sessionTag, { backgroundColor: isDark ? 'rgba(192,132,252,0.18)' : '#F3E8FF' }]}>
                <Ionicons name="layers-outline" size={12} color={isDark ? '#D8B4FE' : '#7E22CE'} />
                <Text style={[styles.sessionTagText, { color: isDark ? '#D8B4FE' : '#7E22CE' }]}>
                  {`Buổi ${item.sessionNumber}`}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Users Info */}
        <View style={[styles.usersContainer, { backgroundColor: isDark ? colors.surfaceVariant : '#F8FAFC', borderWidth: 1, borderColor: colors.outline }]}>
          <View style={styles.userCol}>
            <Text style={[styles.userRole, { color: colors.onSurfaceVariant }]}>Người hỗ trợ</Text>
            <View style={styles.userRow}>
              <Avatar uri={item.providerAvatarUrl || (item as any).helper?.avatarUrl} name={item.providerName || (item as any).helper?.fullName} size={28} />
              <Text style={[styles.userName, { color: colors.onSurface }]} numberOfLines={1}>
                {item.providerName || (item as any).helper?.fullName || 'Người hỗ trợ'}
              </Text>
            </View>
          </View>

          <Ionicons name="arrow-forward-outline" size={16} color={colors.onSurfaceVariant} style={styles.arrowIcon} />

          <View style={styles.userCol}>
            <Text style={[styles.userRole, { color: colors.onSurfaceVariant }]}>Người nhận</Text>
            <View style={styles.userRow}>
              <Avatar uri={item.receiverAvatarUrl || (item as any).receiver?.avatarUrl} name={item.receiverName || (item as any).receiver?.fullName} size={28} />
              <Text style={[styles.userName, { color: colors.onSurface }]} numberOfLines={1}>
                {item.receiverName || (item as any).receiver?.fullName || 'Người nhận'}
              </Text>
            </View>
          </View>
        </View>

        {/* Format & Location */}
        <View style={[styles.metaRow, { borderTopColor: colors.outline }]}>
          <View style={styles.metaBadge}>
            <Ionicons
              name={isOffline ? 'location-outline' : 'videocam-outline'}
              size={14}
              color={isOffline ? (isDark ? '#FB923C' : Colors.accent) : (isDark ? '#38BDF8' : '#0284C7')}
            />
            <Text style={[styles.metaText, { color: colors.onSurfaceVariant }]}>{isOffline ? 'Trực tiếp' : 'Online (Video Call)'}</Text>
          </View>

          <View style={[styles.creditBadge, { backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7' }]}>
            <Ionicons name="time" size={14} color={isDark ? '#FBBF24' : '#B45309'} />
            <Text style={[styles.creditText, { color: isDark ? '#FBBF24' : '#B45309' }]}>{tcAmount} TC</Text>
          </View>
        </View>

        {/* Actions Row */}
        <View style={styles.actionsContainer}>
          {(statusStr === 'PENDING' || statusStr === 'RESCHEDULED') && canAccept && (
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.btn, styles.btnConfirm]}
                onPress={() => {
                  const location = item.locationOrLink?.trim() || '';
                  const validLocation = isOffline ? location.length > 0 : /^https?:\/\//i.test(location);
                  if (!validLocation) {
                    Alert.alert(
                      isOffline ? 'Thiếu địa điểm' : 'Thiếu link họp',
                      `Mở chi tiết lịch hẹn để bổ sung ${isOffline ? 'địa điểm' : 'link họp'} trước khi chấp nhận.`,
                      [
                        { text: 'Để sau', style: 'cancel' },
                        { text: 'Mở chi tiết', onPress: () => router.push(`/appointment/${item.id}` as any) },
                      ]
                    );
                    return;
                  }
                  handleRespond(item.id, 'CONFIRM', titleStr);
                }}
                disabled={isLoading}
              >
                {isLoading ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.btnTextWhite}>Chấp nhận</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.btn,
                  styles.btnCancel,
                  isDark && { backgroundColor: 'rgba(239,68,68,0.16)', borderColor: 'rgba(248,113,113,0.4)' },
                ]}
                onPress={() => handleRespond(item.id, 'CANCEL', titleStr)}
                disabled={isLoading}
              >
                <Text style={[styles.btnTextCancel, isDark && { color: '#FCA5A5' }]}>Từ chối</Text>
              </TouchableOpacity>
            </View>
          )}

          {(statusStr === 'PENDING' || statusStr === 'RESCHEDULED') && !canAccept && (
            <View
              style={[
                styles.waitingBox,
                isDark && { backgroundColor: 'rgba(245,158,11,0.14)', borderColor: 'rgba(251,191,36,0.35)' },
              ]}
            >
              <Ionicons name={isExpired ? 'alert-circle-outline' : 'hourglass-outline'} size={15} color={isDark ? '#FBBF24' : '#B45309'} />
              <Text style={[styles.waitingText, isDark && { color: '#FDE68A' }]}>
                {isExpired ? 'Đã quá giờ · mở chi tiết để đổi lịch' : 'Đang chờ người còn lại phản hồi'}
              </Text>
            </View>
          )}

          {(statusStr === 'CONFIRMED' || statusStr === 'UPCOMING') && (
            <TouchableOpacity
              style={[styles.btn, styles.btnVerify]}
              onPress={() => handleVerify(item)}
            >
              <Ionicons name={isOffline ? 'qr-code' : 'keypad'} size={16} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.btnTextWhite}>Xác thực {isOffline ? 'QR Code' : 'Mã OTP'}</Text>
            </TouchableOpacity>
          )}

          {statusStr === 'IN_PROGRESS' && (
            <TouchableOpacity
              style={[styles.btn, styles.btnComplete]}
              onPress={() => router.push(`/appointment/${item.id}` as any)}
            >
              <Ionicons name="checkmark-done-circle" size={16} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={styles.btnTextWhite}>Xác nhận hoàn thành</Text>
            </TouchableOpacity>
          )}

          {statusStr === 'COMPLETED' ? (
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.btn, { backgroundColor: colors.primary }]}
                onPress={() => setFollowUpTarget(item)}
                accessibilityRole="button"
              >
                <Ionicons name="calendar-outline" size={15} color={colors.onPrimary} style={{ marginRight: 6 }} />
                <Text style={[styles.btnTextWhite, { color: colors.onPrimary }]}>Đặt tiếp buổi học</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnDetail, { backgroundColor: isDark ? colors.surfaceVariant : '#F8FAFC', borderColor: colors.outline }]}
                onPress={() => router.push(`/appointment/${item.id}` as any)}
              >
                <Text style={[styles.btnTextDetail, { color: colors.onSurface }]}>Chi tiết</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.btn, styles.btnDetail, { backgroundColor: isDark ? colors.surfaceVariant : '#F8FAFC', borderColor: colors.outline }]}
              onPress={() => router.push(`/appointment/${item.id}` as any)}
            >
              <Text style={[styles.btnTextDetail, { color: colors.onSurface }]}>Chi tiết</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <Text style={[styles.headerTitle, { color: colors.onBackground }]}>Lịch Hẹn</Text>
        <TouchableOpacity style={styles.refreshIcon} onPress={() => fetchAppointments(true)}>
          <Ionicons name="refresh-outline" size={22} color={colors.onSurface} />
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = tabCounts[tab.id];
          return (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.tabItem,
                isActive && { borderBottomColor: colors.primary },
              ]}
              onPress={() => setActiveTab(tab.id)}
            >
              <View style={styles.tabLabelRow}>
                <Text style={[
                  styles.tabText,
                  { color: colors.onSurfaceVariant },
                  isActive && { color: colors.primary, fontWeight: '700' },
                ]}>
                  {tab.label}
                </Text>
                {count > 0 && (
                  <View
                    style={[
                      styles.tabCountBadge,
                      { backgroundColor: isDark ? colors.surfaceContainerHigh : '#E2E8F0' },
                      isActive && { backgroundColor: colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabCountText,
                        { color: colors.onSurfaceVariant },
                        isActive && { color: colors.onPrimary },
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

      {/* Content */}
      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.onSurfaceVariant }]}>Đang tải lịch hẹn...</Text>
        </View>
      ) : appointments.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-clear-outline" size={64} color={colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Chưa có lịch hẹn nào</Text>
          <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>Các lịch hẹn trong mục này sẽ xuất hiện tại đây sau khi được tạo hoặc xác nhận.</Text>
        </View>
      ) : (
        <FlatList
          data={appointments}
          keyExtractor={(item) => item.id}
          renderItem={renderCard}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchAppointments(true)} />}
          showsVerticalScrollIndicator={false}
        />
      )}
      <CancelAppointmentModal
        visible={cancelTarget !== null}
        appointmentTitle={cancelTarget?.title}
        loading={cancelTarget !== null && actionLoading === cancelTarget.id}
        onClose={() => setCancelTarget(null)}
        onSubmit={submitCancellation}
      />
      <FollowUpBookingModal
        visible={followUpTarget !== null}
        sourceAppointment={followUpTarget}
        currentUserId={currentUser?.id}
        onClose={() => setFollowUpTarget(null)}
        onSuccess={(created) => {
          setFollowUpTarget(null);
          void fetchAppointments();
          showAppAlert({
            type: 'success',
            title: 'Đã gửi đề xuất buổi học tiếp theo',
            message: `Buổi học "${created.title}" đang chờ đối tác xác nhận.`,
            confirmText: 'Xem lịch hẹn mới',
            cancelText: 'Đóng',
            onConfirm: () => router.push(`/appointment/${created.id}` as any),
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgScreen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: '#FFF',
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: Colors.textPrimary },
  refreshIcon: { padding: 4 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFF',
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: { borderBottomColor: Colors.primary },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tabText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  tabTextActive: { color: Colors.primary },
  tabCountBadge: {
    minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E8F0',
  },
  tabCountBadgeActive: { backgroundColor: Colors.primary },
  tabCountText: { fontSize: 10, lineHeight: 12, fontWeight: '700', color: Colors.textSecondary },
  tabCountTextActive: { color: '#FFF' },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: Colors.textSecondary, fontSize: 14 },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: Colors.textPrimary, marginTop: 16 },
  emptySub: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },

  listContainer: { padding: Spacing.md, paddingBottom: 32 },

  card: {
    backgroundColor: '#FFF',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginLeft: 4,
    fontWeight: '500',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusText: { fontSize: 11, fontWeight: '600' },

  title: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 },
  tagRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  skillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  skillText: { fontSize: 12, color: '#0284C7', fontWeight: '600', marginLeft: 4 },
  sessionTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  sessionTagText: { fontSize: 12, color: '#7E22CE', fontWeight: '700', marginLeft: 4 },

  usersContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bgCard,
    padding: 10,
    borderRadius: Radius.md,
    marginBottom: 12,
  },
  userCol: { flex: 1 },
  userRole: { fontSize: 11, color: Colors.textSecondary, marginBottom: 4 },
  userRow: { flexDirection: 'row', alignItems: 'center' },
  userName: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary, marginLeft: 6, flexShrink: 1 },
  arrowIcon: { marginHorizontal: 8 },

  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    marginBottom: 12,
  },
  metaBadge: { flexDirection: 'row', alignItems: 'center' },
  metaText: { fontSize: 12, color: Colors.textSecondary, marginLeft: 4, fontWeight: '500' },
  creditBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  creditText: { fontSize: 12, fontWeight: '700', color: Colors.credit, marginLeft: 4 },

  actionsContainer: { flexDirection: 'column', gap: 8 },
  buttonRow: { flexDirection: 'row', gap: 8 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  btnConfirm: { backgroundColor: Colors.success },
  btnCancel: { backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FECACA' },
  btnVerify: { backgroundColor: '#0D9488' },
  btnComplete: { backgroundColor: '#9333EA' },
  btnDetail: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: Colors.border },
  waitingBox: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A',
    paddingVertical: 10, borderRadius: Radius.md,
  },
  waitingText: { color: '#B45309', fontSize: 13, fontWeight: '600' },

  btnTextWhite: { color: '#FFF', fontWeight: '600', fontSize: 13 },
  btnTextCancel: { color: '#DC2626', fontWeight: '600', fontSize: 13 },
  btnTextDetail: { color: Colors.textPrimary, fontWeight: '600', fontSize: 13 },
});
