import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Animated, TouchableOpacity,
  PanResponder, Platform, AppState,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useNotificationStore } from '@store/notificationStore';
import NotificationApi from '@api/notification';
import { subscribeNotificationStream } from '@api/notificationStream';
import { useAuthStore } from '@store/authStore';
import Avatar from '@components/Avatar';
import { notificationTarget } from '@utils/notificationNav';
import { computeReconnectDelayMs, shouldTriggerToast } from '@utils/notificationRealtime';
import { saveNotificationsToLocal } from '../offline';
import { showWebSystemNotification, syncLocalReminders } from '../services/pushNotifications';
import { useTheme, type ColorScheme } from '@theme';

const TOAST_DURATION = 4500; // ms hiển thị tự động
const FALLBACK_POLL_MS = 60000; // Chỉ chạy khi SSE đang ngắt kết nối

type ToastData = {
  title: string;
  body: string;
  type: string;
  referenceId?: string;
  actorName?: string;
  actorAvatarUrl?: string;
};

const TYPE_ICON: Record<string, { icon: string; color: string; bg: string }> = {
  INVITATION_RECEIVED:      { icon: 'mail-unread-outline',      color: '#0284C7', bg: '#E0F2FE' },
  INVITATION_ACCEPTED:      { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  INVITATION_REJECTED:      { icon: 'close-circle-outline',     color: '#DC2626', bg: '#FEE2E2' },
  INVITATION_RESCHEDULED:   { icon: 'calendar-outline',         color: '#2563EB', bg: '#EFF6FF' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh-circle-outline', color: '#D97706', bg: '#FEF3C7' },
  INVITATION_CANCELLED:     { icon: 'ban-outline',              color: '#64748B', bg: '#F1F5F9' },
  APPOINTMENT_CREATED:      { icon: 'calendar-outline',         color: '#2563EB', bg: '#EFF6FF' },
  APPOINTMENT_CONFIRMED:    { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7' },
  APPOINTMENT_CANCELLED:    { icon: 'close-circle-outline',     color: '#DC2626', bg: '#FEE2E2' },
  APPOINTMENT_RESCHEDULED:  { icon: 'calendar-outline',         color: '#F97316', bg: '#FFEDD5' },
  APPOINTMENT_COMPLETED:    { icon: 'ribbon-outline',           color: '#9333EA', bg: '#F3E8FF' },
  APPOINTMENT_DISPUTED:     { icon: 'alert-circle-outline',     color: '#EA580C', bg: '#FFEDD5' },
  APPOINTMENT_DISPUTE_RESOLVED: { icon: 'shield-checkmark-outline', color: '#059669', bg: '#D1FAE5' },
  APPOINTMENT_REMINDER:     { icon: 'alarm-outline',            color: '#D97706', bg: '#FEF3C7' },
  NEW_RATING:               { icon: 'star-outline',             color: '#9333EA', bg: '#F3E8FF' },
  NEW_MESSAGE:              { icon: 'chatbubble-ellipses',      color: '#0D9488', bg: '#CCFBF1' },
  CHAT_RESCHEDULE_PROPOSED: { icon: 'calendar-outline',         color: '#D97706', bg: '#FEF3C7' },
  COMMUNITY_CREDIT_AWARDED: { icon: 'leaf-outline',             color: '#059669', bg: '#D1FAE5' },
  WALLET_ADJUSTED:          { icon: 'wallet-outline',           color: '#0D9488', bg: '#CCFBF1' },
  COMMUNITY_PARTICIPANT_ABSENT:{ icon: 'close-circle-outline',   color: '#DC2626', bg: '#FEE2E2' },
  COMMUNITY_ACTIVITY_CANCELLED:{ icon: 'ban-outline',            color: '#64748B', bg: '#F1F5F9' },
  COMMUNITY_NEW_ACTIVITY:      { icon: 'megaphone-outline',       color: '#0D9488', bg: '#CCFBF1' },
  ASSIGNMENT_ASSIGNED:         { icon: 'document-text-outline',   color: '#2563EB', bg: '#DBEAFE' },
  ASSIGNMENT_SUBMITTED:        { icon: 'paper-plane-outline',     color: '#7C3AED', bg: '#EDE9FE' },
  ASSIGNMENT_GRADED:           { icon: 'checkmark-done-outline',  color: '#059669', bg: '#D1FAE5' },
  ASSIGNMENT_DEADLINE_EXTENDED:{ icon: 'time-outline',            color: '#D97706', bg: '#FEF3C7' },
  ASSIGNMENT_DUE_SOON:         { icon: 'alarm-outline',           color: '#D97706', bg: '#FEF3C7' },
  ASSIGNMENT_OVERDUE:          { icon: 'alert-circle-outline',    color: '#DC2626', bg: '#FEE2E2' },
  SYSTEM_BROADCAST:            { icon: 'megaphone-outline',       color: '#2563EB', bg: '#DBEAFE' },
};

/** Huy hiệu nhỏ gắn ở góc avatar, cho biết loại thông báo — giống Facebook */
const TYPE_BADGE: Record<string, { icon: string; color: string }> = {
  NEW_MESSAGE:              { icon: 'chatbubble', color: '#0D9488' },
  CHAT_RESCHEDULE_PROPOSED: { icon: 'calendar',   color: '#D97706' },
  INVITATION_RECEIVED:      { icon: 'mail',       color: '#0284C7' },
  INVITATION_ACCEPTED:      { icon: 'checkmark',  color: '#15803D' },
  INVITATION_REJECTED:      { icon: 'close',      color: '#DC2626' },
  INVITATION_RESCHEDULED:   { icon: 'calendar',   color: '#2563EB' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark', color: '#15803D' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh', color: '#D97706' },
  INVITATION_CANCELLED:     { icon: 'ban',        color: '#64748B' },
  APPOINTMENT_CREATED:      { icon: 'calendar',   color: '#2563EB' },
  APPOINTMENT_CONFIRMED:    { icon: 'checkmark',  color: '#15803D' },
  APPOINTMENT_CANCELLED:    { icon: 'close',      color: '#DC2626' },
  APPOINTMENT_RESCHEDULED:  { icon: 'calendar',   color: '#F97316' },
  APPOINTMENT_COMPLETED:    { icon: 'ribbon',     color: '#9333EA' },
  APPOINTMENT_DISPUTED:     { icon: 'alert',      color: '#EA580C' },
  APPOINTMENT_DISPUTE_RESOLVED: { icon: 'shield-checkmark', color: '#059669' },
  APPOINTMENT_REMINDER:     { icon: 'alarm',      color: '#D97706' },
  COMMUNITY_CREDIT_AWARDED: { icon: 'leaf',       color: '#059669' },
  WALLET_ADJUSTED:          { icon: 'wallet',     color: '#0D9488' },
  COMMUNITY_PARTICIPANT_ABSENT:{ icon: 'close',   color: '#DC2626' },
  COMMUNITY_ACTIVITY_CANCELLED:{ icon: 'ban',     color: '#64748B' },
  COMMUNITY_NEW_ACTIVITY:      { icon: 'megaphone', color: '#0D9488' },
  ASSIGNMENT_ASSIGNED:         { icon: 'document-text', color: '#2563EB' },
  ASSIGNMENT_SUBMITTED:        { icon: 'paper-plane', color: '#7C3AED' },
  ASSIGNMENT_GRADED:           { icon: 'checkmark-done', color: '#059669' },
  ASSIGNMENT_DEADLINE_EXTENDED:{ icon: 'time', color: '#D97706' },
  ASSIGNMENT_DUE_SOON:         { icon: 'alarm', color: '#D97706' },
  ASSIGNMENT_OVERDUE:          { icon: 'alert', color: '#DC2626' },
  SYSTEM_BROADCAST:            { icon: 'megaphone', color: '#2563EB' },
};

/**
 * NotificationToast — Banner thông báo nổi hiển thị khi có thông báo mới.
 * Đặt ở root layout để hoạt động trên toàn bộ màn hình.
 */
export default function NotificationToast() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { isAuthenticated, user } = useAuthStore();
  const {
    setNotifications,
    upsertNotification,
    setUnreadCount,
    setRealtimeConnected,
    resetNotifications,
  } = useNotificationStore();

  const [toast, setToast] = useState<ToastData | null>(null);
  const [visible, setVisible] = useState(false);

  const slideY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const seenIdsRef = useRef<Set<string>>(new Set());
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerNotificationToast = (notif: any) => {
    if (!shouldTriggerToast(notif?.id, seenIdsRef.current)) {
      return;
    }
    const toastPayload: ToastData = {
      title: notif.title,
      body: notif.body ?? notif.content ?? '',
      type: notif.type,
      referenceId: notif.referenceId ?? notif.relatedId,
      actorName: notif.actorName,
      actorAvatarUrl: notif.actorAvatarUrl,
    };
    showToast(toastPayload);
    showWebSystemNotification(toastPayload.title, toastPayload.body, () => {
      const target = notificationTarget(toastPayload);
      if (target) {
        router.push(
          (target.params
            ? { pathname: target.pathname, params: target.params }
            : target.pathname) as any
        );
      }
    });
    if (
      typeof notif.type === 'string' &&
      (notif.type.startsWith('ASSIGNMENT_') || notif.type.startsWith('APPOINTMENT_'))
    ) {
      void syncLocalReminders();
    }
  };

  // ── Kết nối SSE thời gian thực + tự nối lại + fallback polling 60s ─────────
  useEffect(() => {
    seenIdsRef.current = new Set();

    if (!isAuthenticated) {
      resetNotifications();
      return;
    }

    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let abortController: AbortController | null = null;

    const loadInitial = async (seedSeenOnly: boolean) => {
      try {
        const res = await NotificationApi.getAll();
        if (disposed) return;
        const data: any[] = res.data?.data ?? [];
        setNotifications(data);
        if (data.length > 0) {
          saveNotificationsToLocal(data).catch(() => {});
        }
        if (seedSeenOnly) {
          data.forEach((n) => {
            if (n?.id) seenIdsRef.current.add(String(n.id));
          });
        } else {
          const newestUnread = data.find((n) => !n.isRead);
          if (newestUnread) {
            triggerNotificationToast(newestUnread);
          }
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) return;
      const delay = computeReconnectDelayMs(reconnectAttempt);
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connectSse();
      }, delay);
    };

    const connectSse = async () => {
      if (disposed) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      abortController?.abort();
      abortController = new AbortController();
      const currentController = abortController;

      await subscribeNotificationStream(
        {
          onConnected: (serverUnread) => {
            if (disposed || currentController.signal.aborted) return;
            reconnectAttempt = 0;
            setRealtimeConnected(true);
            setUnreadCount(serverUnread);
          },
          onNotification: (notif, serverUnread) => {
            if (disposed || currentController.signal.aborted) return;
            upsertNotification(notif, serverUnread);
            const latestList = useNotificationStore.getState().notifications;
            if (latestList.length > 0) {
              saveNotificationsToLocal(latestList as any).catch(() => {});
            }
            triggerNotificationToast(notif);
          },
          onUnreadCount: (serverUnread) => {
            if (disposed || currentController.signal.aborted) return;
            setUnreadCount(serverUnread);
          },
          onDisconnected: (reason) => {
            if (disposed || currentController.signal.aborted) return;
            setRealtimeConnected(false);
            if (reason === 'http_401') {
              // Kích hoạt interceptor làm mới JWT (hoặc đăng xuất sạch nếu refresh token hết hạn)
              void NotificationApi.getUnreadCount().catch(() => {});
            }
            scheduleReconnect();
          },
        },
        currentController.signal,
      );
    };

    void loadInitial(true);
    void connectSse();

    // Fallback polling 60s chỉ khi SSE đang mất kết nối
    const fallbackTimer = setInterval(() => {
      if (!useNotificationStore.getState().realtimeConnected) {
        void loadInitial(false);
      }
    }, FALLBACK_POLL_MS);

    // Tự nối lại ngay khi người dùng quay lại app
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !useNotificationStore.getState().realtimeConnected) {
        reconnectAttempt = 0;
        void connectSse();
      }
    });

    return () => {
      disposed = true;
      setRealtimeConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearInterval(fallbackTimer);
      abortController?.abort();
      appStateSub.remove();
    };
  }, [isAuthenticated, user?.email]);

  // ── Hiện toast ─────────────────────────────────────────────────────────────
  const showToast = (data: ToastData) => {
    setToast(data);
    setVisible(true);

    // Reset animation
    slideY.setValue(-120);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        useNativeDriver: Platform.OS !== 'web',
        tension: 80,
        friction: 9,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    // Tự động ẩn sau TOAST_DURATION
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => dismiss(), TOAST_DURATION);
  };

  // ── Ẩn toast ───────────────────────────────────────────────────────────────
  const dismiss = () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    Animated.parallel([
      Animated.timing(slideY, {
        toValue: -120,
        duration: 300,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 250,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      setVisible(false);
      setToast(null);
    });
  };

  // ── Swipe up để dismiss ────────────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5 && g.dy < 0,
      onPanResponderMove: (_, g) => {
        if (g.dy < 0) slideY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy < -30) {
          dismiss();
        } else {
          Animated.spring(slideY, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start();
        }
      },
    })
  ).current;

  if (!visible || !toast) return null;

  const cfg = TYPE_ICON[toast.type] ?? { icon: 'notifications-outline', color: '#10B981', bg: '#D1FAE5' };
  const badge = TYPE_BADGE[toast.type];

  return (
    <Animated.View
      style={[styles.container, { transform: [{ translateY: slideY }], opacity }]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        style={styles.toast}
        activeOpacity={0.92}
        onPress={() => {
          dismiss();
          const target = notificationTarget(toast);
          if (target) {
            router.push(
              (target.params
                ? { pathname: target.pathname, params: target.params }
                : target.pathname) as any
            );
          }
        }}
      >
        {/* Ảnh đại diện người gửi — không có thì rơi về icon theo loại */}
        {toast.actorAvatarUrl || toast.actorName ? (
          <View style={styles.avatarWrap}>
            <Avatar uri={toast.actorAvatarUrl} name={toast.actorName} size={44} />
            {badge && (
              <View style={[styles.badge, { backgroundColor: badge.color }]}>
                <Ionicons name={badge.icon as any} size={10} color="#fff" />
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.iconWrap, { backgroundColor: isDark ? `${cfg.color}26` : cfg.bg }]}>
            <Ionicons name={cfg.icon as any} size={22} color={cfg.color} />
          </View>
        )}

        {/* Text */}
        <View style={styles.textWrap}>
          <Text style={styles.toastTitle} numberOfLines={1}>{toast.title}</Text>
          <Text style={styles.toastBody} numberOfLines={2}>{toast.body}</Text>
        </View>

        {/* Close */}
        <TouchableOpacity style={styles.closeBtn} onPress={dismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Progress bar */}
      <View style={styles.progressBarBg}>
        <Animated.View style={[styles.progressBar, { backgroundColor: cfg.color }]} />
      </View>
    </Animated.View>
  );
}

const createStyles = (colors: ColorScheme) => StyleSheet.create({
  container: {
    position: 'absolute',
    top: 52,   // Bên dưới status bar
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceCard,
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 44, height: 44, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    marginRight: 12,
  },
  avatarWrap: { marginRight: 12, position: 'relative' },
  badge: {
    position: 'absolute',
    right: -2, bottom: -2,
    width: 18, height: 18, borderRadius: 9,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: colors.surfaceCard,
  },
  textWrap: { flex: 1 },
  toastTitle: {
    fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 2,
  },
  toastBody: {
    fontSize: 13, color: colors.textSecondary, lineHeight: 18,
  },
  closeBtn: { marginLeft: 8, padding: 2 },
  progressBarBg: {
    height: 3, backgroundColor: colors.border,
    borderBottomLeftRadius: 4, borderBottomRightRadius: 4,
    marginHorizontal: 8, marginTop: -1, overflow: 'hidden',
  },
  progressBar: { height: '100%', width: '100%', borderRadius: 4 },
});
