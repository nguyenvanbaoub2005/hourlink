import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Animated, TouchableOpacity,
  PanResponder, Platform, AppState, Vibration,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useNotificationStore } from '@store/notificationStore';
import NotificationApi from '@api/notification';
import { subscribeNotificationStream } from '@api/notificationStream';
import { useAuthStore } from '@store/authStore';
import Avatar from '@components/Avatar';
import { NotificationToastPortal } from '@components/NotificationToastPortal';
import { notificationTarget } from '@utils/notificationNav';
import {
  computeReconnectDelayMs,
  enqueueToastItem,
  mergeNotificationsPreservingRealtime,
  shouldTriggerToast,
} from '@utils/notificationRealtime';
import { saveNotificationsToLocal } from '../offline';
import { showWebSystemNotification, syncLocalReminders } from '../services/pushNotifications';
import { useTheme, type ColorScheme } from '@theme';

const TOAST_DURATION = 5500; // ms hiển thị tự động
const FALLBACK_POLL_MS = 60000; // Chỉ chạy khi SSE đang ngắt kết nối

type ToastData = {
  id?: string;
  title: string;
  body: string;
  type: string;
  referenceId?: string;
  actorName?: string;
  actorAvatarUrl?: string;
};

const TYPE_ICON: Record<string, { icon: string; color: string; bg: string; label: string }> = {
  INVITATION_RECEIVED:           { icon: 'mail-unread-outline',      color: '#0284C7', bg: '#E0F2FE', label: 'Lời mời mới' },
  INVITATION_ACCEPTED:           { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7', label: 'Lời mời' },
  INVITATION_REJECTED:           { icon: 'close-circle-outline',     color: '#DC2626', bg: '#FEE2E2', label: 'Lời mời' },
  INVITATION_RESCHEDULED:        { icon: 'calendar-outline',         color: '#2563EB', bg: '#EFF6FF', label: 'Đổi lịch mời' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7', label: 'Lời mời' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh-circle-outline',   color: '#D97706', bg: '#FEF3C7', label: 'Lời mời' },
  INVITATION_CANCELLED:          { icon: 'ban-outline',              color: '#64748B', bg: '#F1F5F9', label: 'Lời mời' },
  APPOINTMENT_CREATED:           { icon: 'calendar-outline',         color: '#2563EB', bg: '#EFF6FF', label: 'Lịch hẹn' },
  APPOINTMENT_CONFIRMED:         { icon: 'checkmark-circle-outline', color: '#15803D', bg: '#DCFCE7', label: 'Lịch hẹn' },
  APPOINTMENT_CANCELLED:         { icon: 'close-circle-outline',     color: '#DC2626', bg: '#FEE2E2', label: 'Lịch hẹn' },
  APPOINTMENT_RESCHEDULED:       { icon: 'calendar-outline',         color: '#F97316', bg: '#FFEDD5', label: 'Lịch hẹn' },
  APPOINTMENT_COMPLETED:         { icon: 'ribbon-outline',           color: '#9333EA', bg: '#F3E8FF', label: 'Hoàn thành' },
  APPOINTMENT_DISPUTED:          { icon: 'alert-circle-outline',     color: '#EA580C', bg: '#FFEDD5', label: 'Tranh chấp' },
  APPOINTMENT_DISPUTE_RESOLVED:  { icon: 'shield-checkmark-outline', color: '#059669', bg: '#D1FAE5', label: 'Phân xử' },
  APPOINTMENT_REMINDER:          { icon: 'alarm-outline',            color: '#D97706', bg: '#FEF3C7', label: 'Nhắc lịch' },
  NEW_RATING:                    { icon: 'star-outline',             color: '#9333EA', bg: '#F3E8FF', label: 'Đánh giá mới' },
  NEW_MESSAGE:                   { icon: 'chatbubble-ellipses',      color: '#0D9488', bg: '#CCFBF1', label: 'Tin nhắn' },
  CHAT_RESCHEDULE_PROPOSED:      { icon: 'calendar-outline',         color: '#D97706', bg: '#FEF3C7', label: 'Đổi lịch' },
  COMMUNITY_CREDIT_AWARDED:      { icon: 'leaf-outline',             color: '#059669', bg: '#D1FAE5', label: 'Cộng đồng' },
  WALLET_ADJUSTED:               { icon: 'wallet-outline',           color: '#0D9488', bg: '#CCFBF1', label: 'Ví Credit' },
  COMMUNITY_PARTICIPANT_ABSENT:  { icon: 'close-circle-outline',     color: '#DC2626', bg: '#FEE2E2', label: 'Cộng đồng' },
  COMMUNITY_ACTIVITY_CANCELLED:  { icon: 'ban-outline',              color: '#64748B', bg: '#F1F5F9', label: 'Cộng đồng' },
  COMMUNITY_NEW_ACTIVITY:        { icon: 'megaphone-outline',        color: '#0D9488', bg: '#CCFBF1', label: 'Cộng đồng' },
  ASSIGNMENT_ASSIGNED:           { icon: 'document-text-outline',    color: '#2563EB', bg: '#DBEAFE', label: 'Bài tập' },
  ASSIGNMENT_SUBMITTED:          { icon: 'paper-plane-outline',      color: '#7C3AED', bg: '#EDE9FE', label: 'Nộp bài' },
  ASSIGNMENT_GRADED:             { icon: 'checkmark-done-outline',   color: '#059669', bg: '#D1FAE5', label: 'Điểm số' },
  ASSIGNMENT_DEADLINE_EXTENDED:  { icon: 'time-outline',             color: '#D97706', bg: '#FEF3C7', label: 'Gia hạn' },
  ASSIGNMENT_DUE_SOON:           { icon: 'alarm-outline',            color: '#D97706', bg: '#FEF3C7', label: 'Sắp đến hạn' },
  ASSIGNMENT_OVERDUE:            { icon: 'alert-circle-outline',     color: '#DC2626', bg: '#FEE2E2', label: 'Quá hạn' },
  SYSTEM_BROADCAST:              { icon: 'megaphone-outline',        color: '#2563EB', bg: '#DBEAFE', label: 'Hệ thống' },
};

/** Huy hiệu nhỏ gắn ở góc avatar, cho biết loại thông báo — giống Facebook */
const TYPE_BADGE: Record<string, { icon: string; color: string }> = {
  NEW_MESSAGE:                   { icon: 'chatbubble', color: '#0D9488' },
  CHAT_RESCHEDULE_PROPOSED:      { icon: 'calendar',   color: '#D97706' },
  INVITATION_RECEIVED:           { icon: 'mail',       color: '#0284C7' },
  INVITATION_ACCEPTED:           { icon: 'checkmark',  color: '#15803D' },
  INVITATION_REJECTED:           { icon: 'close',      color: '#DC2626' },
  INVITATION_RESCHEDULED:        { icon: 'calendar',   color: '#2563EB' },
  INVITATION_RESCHEDULE_ACCEPTED:{ icon: 'checkmark',  color: '#15803D' },
  INVITATION_RESCHEDULE_REJECTED:{ icon: 'refresh',    color: '#D97706' },
  INVITATION_CANCELLED:          { icon: 'ban',        color: '#64748B' },
  APPOINTMENT_CREATED:           { icon: 'calendar',   color: '#2563EB' },
  APPOINTMENT_CONFIRMED:         { icon: 'checkmark',  color: '#15803D' },
  APPOINTMENT_CANCELLED:         { icon: 'close',      color: '#DC2626' },
  APPOINTMENT_RESCHEDULED:       { icon: 'calendar',   color: '#F97316' },
  APPOINTMENT_COMPLETED:         { icon: 'ribbon',     color: '#9333EA' },
  APPOINTMENT_DISPUTED:          { icon: 'alert',      color: '#EA580C' },
  APPOINTMENT_DISPUTE_RESOLVED:  { icon: 'shield-checkmark', color: '#059669' },
  APPOINTMENT_REMINDER:          { icon: 'alarm',      color: '#D97706' },
  NEW_RATING:                    { icon: 'star',       color: '#9333EA' },
  COMMUNITY_CREDIT_AWARDED:      { icon: 'leaf',       color: '#059669' },
  WALLET_ADJUSTED:               { icon: 'wallet',     color: '#0D9488' },
  COMMUNITY_PARTICIPANT_ABSENT:  { icon: 'close',      color: '#DC2626' },
  COMMUNITY_ACTIVITY_CANCELLED:  { icon: 'ban',        color: '#64748B' },
  COMMUNITY_NEW_ACTIVITY:        { icon: 'megaphone',  color: '#0D9488' },
  ASSIGNMENT_ASSIGNED:           { icon: 'document-text', color: '#2563EB' },
  ASSIGNMENT_SUBMITTED:          { icon: 'paper-plane', color: '#7C3AED' },
  ASSIGNMENT_GRADED:             { icon: 'checkmark-done', color: '#059669' },
  ASSIGNMENT_DEADLINE_EXTENDED:  { icon: 'time',       color: '#D97706' },
  ASSIGNMENT_DUE_SOON:           { icon: 'alarm',      color: '#D97706' },
  ASSIGNMENT_OVERDUE:            { icon: 'alert',      color: '#DC2626' },
  SYSTEM_BROADCAST:              { icon: 'megaphone',  color: '#2563EB' },
};

function playArrivalFeedback(): void {
  if (Platform.OS !== 'web') {
    try {
      Vibration.vibrate(35);
    } catch {
      // Thiết bị không hỗ trợ rung
    }
    return;
  }

  try {
    const AudioCtx = (window as any)?.AudioContext || (window as any)?.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Trình duyệt chưa mở khóa autoplay audio
  }
}

/**
 * NotificationToast — Banner thông báo nổi thời gian thực (heads-up) hoạt động trên toàn bộ màn hình.
 * Web: render qua Portal `position: fixed` góc trên phải để nổi trên mọi Modal/ScrollView.
 * Mobile: tôn trọng Safe Area (tai thỏ) và rung nhẹ khi có thông báo mới.
 */
export default function NotificationToast() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { isAuthenticated, user } = useAuthStore();
  const {
    setNotifications,
    upsertNotification,
    markRead,
    setUnreadCount,
    setRealtimeConnected,
    resetNotifications,
  } = useNotificationStore();

  const [toast, setToast] = useState<ToastData | null>(null);
  const [visible, setVisible] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);

  const slideY = useRef(new Animated.Value(-140)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(1)).current;
  const seenIdsRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<ToastData[]>([]);
  const activeToastRef = useRef<ToastData | null>(null);
  const animSeqRef = useRef(0);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerToastRef = useRef<(notif: any) => void>(() => {});

  const presentToast = useCallback((data: ToastData) => {
    animSeqRef.current += 1;
    const seq = animSeqRef.current;

    if (dismissTimer.current) {
      clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }

    activeToastRef.current = data;
    setToast(data);
    setVisible(true);
    setQueuedCount(queueRef.current.length);

    slideY.stopAnimation();
    opacity.stopAnimation();
    progressAnim.stopAnimation();
    slideY.setValue(-140);
    opacity.setValue(0);
    progressAnim.setValue(1);

    playArrivalFeedback();

    Animated.parallel([
      Animated.spring(slideY, {
        toValue: 0,
        useNativeDriver: Platform.OS !== 'web',
        tension: 82,
        friction: 10,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    Animated.timing(progressAnim, {
      toValue: 0,
      duration: TOAST_DURATION,
      useNativeDriver: false,
    }).start();

    dismissTimer.current = setTimeout(() => {
      if (animSeqRef.current === seq) {
        dismissRef.current();
      }
    }, TOAST_DURATION);
  }, [opacity, progressAnim, slideY]);

  const dismiss = useCallback(() => {
    animSeqRef.current += 1;
    const seq = animSeqRef.current;

    if (dismissTimer.current) {
      clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }

    progressAnim.stopAnimation();
    Animated.parallel([
      Animated.timing(slideY, {
        toValue: -140,
        duration: 260,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 220,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(({ finished }) => {
      if (!finished || animSeqRef.current !== seq) return;
      const next = queueRef.current.shift();
      setQueuedCount(queueRef.current.length);
      if (next) {
        presentToast(next);
      } else {
        activeToastRef.current = null;
        setVisible(false);
        setToast(null);
      }
    });
  }, [opacity, presentToast, progressAnim, slideY]);

  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  const enqueueAndShow = useCallback((payload: ToastData) => {
    if (!activeToastRef.current) {
      presentToast(payload);
      return;
    }
    if (payload.id && activeToastRef.current.id === payload.id) {
      return;
    }
    queueRef.current = enqueueToastItem(queueRef.current, payload);
    setQueuedCount(queueRef.current.length);
  }, [presentToast]);

  const triggerNotificationToast = useCallback((notif: any) => {
    if (!shouldTriggerToast(notif?.id, seenIdsRef.current)) {
      return;
    }
    const toastPayload: ToastData = {
      id: notif.id ? String(notif.id) : undefined,
      title: notif.title,
      body: notif.body ?? notif.content ?? '',
      type: notif.type,
      referenceId: notif.referenceId ?? notif.relatedId,
      actorName: notif.actorName,
      actorAvatarUrl: notif.actorAvatarUrl,
    };
    enqueueAndShow(toastPayload);
    showWebSystemNotification(toastPayload.title, toastPayload.body, () => {
      if (toastPayload.id) {
        markRead(toastPayload.id);
        void NotificationApi.markRead(toastPayload.id).catch(() => {});
      }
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
  }, [enqueueAndShow, markRead, router]);

  triggerToastRef.current = triggerNotificationToast;

  // ── Kết nối SSE thời gian thực + tự nối lại + fallback polling 60s ─────────
  useEffect(() => {
    seenIdsRef.current = new Set();
    queueRef.current = [];
    activeToastRef.current = null;
    animSeqRef.current += 1;
    if (dismissTimer.current) {
      clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }
    setVisible(false);
    setToast(null);
    setQueuedCount(0);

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
        const current = useNotificationStore.getState().notifications as any[];
        const merged = mergeNotificationsPreservingRealtime(data, current);
        setNotifications(merged);
        if (merged.length > 0) {
          saveNotificationsToLocal(merged).catch(() => {});
        }
        if (seedSeenOnly) {
          data.forEach((n) => {
            if (n?.id) seenIdsRef.current.add(String(n.id));
          });
        } else {
          const newestUnread = data.find((n) => !n.isRead);
          if (newestUnread) {
            triggerToastRef.current(newestUnread);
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
            triggerToastRef.current(notif);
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
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      clearInterval(fallbackTimer);
      abortController?.abort();
      appStateSub.remove();
    };
  }, [isAuthenticated, user?.email, resetNotifications, setNotifications, setRealtimeConnected, setUnreadCount, upsertNotification]);

  // ── Swipe up để dismiss ────────────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 5 && g.dy < 0,
      onPanResponderMove: (_, g) => {
        if (g.dy < 0) slideY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy < -30) {
          dismissRef.current();
        } else {
          Animated.spring(slideY, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start();
        }
      },
    })
  ).current;

  if (!visible || !toast) return null;

  const cfg = TYPE_ICON[toast.type] ?? {
    icon: 'notifications-outline',
    color: '#10B981',
    bg: '#D1FAE5',
    label: 'HourLink',
  };
  const badge = TYPE_BADGE[toast.type];
  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const handlePressToast = () => {
    const tapped = toast;
    dismiss();
    if (tapped.id) {
      markRead(tapped.id);
      void NotificationApi.markRead(tapped.id).catch(() => {});
    }
    const target = notificationTarget(tapped);
    if (target) {
      router.push(
        (target.params
          ? { pathname: target.pathname, params: target.params }
          : target.pathname) as any
      );
    }
  };

  return (
    <NotificationToastPortal visible={visible}>
      <Animated.View
        style={[styles.cardShell, { transform: [{ translateY: slideY }], opacity }]}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={styles.toast}
          activeOpacity={0.92}
          onPress={handlePressToast}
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

          {/* Content */}
          <View style={styles.textWrap}>
            <View style={styles.metaRow}>
              <View style={[styles.typePill, { backgroundColor: isDark ? `${cfg.color}28` : cfg.bg }]}>
                <Text style={[styles.typePillText, { color: cfg.color }]}>{cfg.label}</Text>
              </View>
              <Text style={styles.timeText}>Vừa xong</Text>
              {queuedCount > 0 && (
                <View style={styles.queueBadge}>
                  <Text style={styles.queueBadgeText}>+{queuedCount}</Text>
                </View>
              )}
            </View>
            <Text style={styles.toastTitle} numberOfLines={1}>{toast.title}</Text>
            {!!toast.body && (
              <Text style={styles.toastBody} numberOfLines={2}>{toast.body}</Text>
            )}
          </View>

          {/* Close */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              dismiss();
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </TouchableOpacity>

        {/* Thanh đếm ngược tự ẩn */}
        <View style={styles.progressBarBg}>
          <Animated.View
            style={[styles.progressBar, { backgroundColor: cfg.color, width: progressWidth }]}
          />
        </View>
      </Animated.View>
    </NotificationToastPortal>
  );
}

const createStyles = (colors: ColorScheme) => StyleSheet.create({
  cardShell: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  typePill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  timeText: {
    fontSize: 10.5,
    color: colors.textMuted,
    fontWeight: '600',
  },
  queueBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  queueBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  toastTitle: {
    fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginBottom: 2,
  },
  toastBody: {
    fontSize: 12.5, color: colors.textSecondary, lineHeight: 17,
  },
  closeBtn: { marginLeft: 8, padding: 4 },
  progressBarBg: {
    height: 3,
    width: '100%',
    backgroundColor: colors.border,
  },
  progressBar: { height: '100%' },
});
