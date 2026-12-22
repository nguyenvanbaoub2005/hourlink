import { create } from 'zustand';
import type { Notification } from '@types';

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  realtimeConnected: boolean;
  setNotifications: (notifs: Notification[]) => void;
  upsertNotification: (notif: Notification, unreadCount?: number) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  setUnreadCount: (count: number) => void;
  setRealtimeConnected: (connected: boolean) => void;
  resetNotifications: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],
  unreadCount: 0,
  realtimeConnected: false,
  setNotifications: (notifications) => set({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
  }),
  upsertNotification: (notif, serverUnreadCount) => set((state) => {
    const exists = state.notifications.some((n) => n.id === notif.id);
    const nextList = exists
      ? state.notifications.map((n) => (n.id === notif.id ? { ...n, ...notif } : n))
      : [notif, ...state.notifications];
    const nextUnread =
      typeof serverUnreadCount === 'number' && Number.isFinite(serverUnreadCount)
        ? Math.max(0, serverUnreadCount)
        : nextList.filter((n) => !n.isRead).length;
    return {
      notifications: nextList,
      unreadCount: nextUnread,
    };
  }),
  markRead: (id) => set((state) => {
    const target = state.notifications.find((n) => n.id === id);
    const wasUnread = target ? !target.isRead : false;
    return {
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      ),
      unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
    };
  }),
  markAllRead: () => set((state) => ({
    notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
    unreadCount: 0,
  })),
  setUnreadCount: (unreadCount) => set({ unreadCount: Math.max(0, unreadCount) }),
  setRealtimeConnected: (realtimeConnected) => set({ realtimeConnected }),
  resetNotifications: () => set({
    notifications: [],
    unreadCount: 0,
    realtimeConnected: false,
  }),
}));
