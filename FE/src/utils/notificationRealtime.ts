import type { Notification } from '@types';

export type ParsedNotificationStreamEvent =
  | { kind: 'connected'; unreadCount: number }
  | { kind: 'notification'; notification: Notification; unreadCount?: number }
  | { kind: 'unread_count'; unreadCount: number }
  | { kind: 'heartbeat' }
  | { kind: 'unknown' };

const MAX_SEEN_IDS = 200;

export function parseNotificationStreamEvent(
  eventName: string,
  rawData: string
): ParsedNotificationStreamEvent {
  if (eventName === 'heartbeat') {
    return { kind: 'heartbeat' };
  }

  let parsed: any;
  try {
    parsed = rawData ? JSON.parse(rawData) : null;
  } catch {
    return { kind: 'unknown' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { kind: 'unknown' };
  }

  if (eventName === 'connected') {
    const count = Number(parsed.unreadCount);
    return {
      kind: 'connected',
      unreadCount: Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0,
    };
  }

  if (eventName === 'unread_count') {
    const count = Number(parsed.unreadCount);
    if (!Number.isFinite(count) || count < 0) {
      return { kind: 'unknown' };
    }
    return {
      kind: 'unread_count',
      unreadCount: Math.floor(count),
    };
  }

  if (eventName === 'notification') {
    const notif = parsed.notification;
    if (!notif || typeof notif !== 'object' || !notif.id || !notif.title) {
      return { kind: 'unknown' };
    }
    const rawCount = parsed.unreadCount;
    const unreadCount =
      typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 0
        ? Math.floor(rawCount)
        : undefined;
    return {
      kind: 'notification',
      notification: {
        id: String(notif.id),
        type: String(notif.type ?? 'SYSTEM_BROADCAST'),
        title: String(notif.title),
        body: typeof notif.body === 'string' ? notif.body : undefined,
        content: typeof notif.content === 'string' ? notif.content : undefined,
        referenceId: notif.referenceId ? String(notif.referenceId) : undefined,
        relatedId: notif.relatedId ? String(notif.relatedId) : undefined,
        actorId: notif.actorId ? String(notif.actorId) : undefined,
        actorName: typeof notif.actorName === 'string' ? notif.actorName : undefined,
        actorAvatarUrl: typeof notif.actorAvatarUrl === 'string' ? notif.actorAvatarUrl : undefined,
        isRead: Boolean(notif.isRead),
        createdAt: typeof notif.createdAt === 'string' ? notif.createdAt : new Date().toISOString(),
      },
      unreadCount,
    };
  }

  return { kind: 'unknown' };
}

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(Number.isFinite(attempt) ? attempt : 0));
  return Math.min(30000, 1500 * Math.pow(2, safeAttempt));
}

export function shouldTriggerToast(
  notificationId: string | undefined,
  seenIds: Set<string>
): boolean {
  if (!notificationId || !notificationId.trim()) {
    return false;
  }
  const key = notificationId.trim();
  if (seenIds.has(key)) {
    return false;
  }
  seenIds.add(key);
  while (seenIds.size > MAX_SEEN_IDS) {
    const oldest = seenIds.values().next().value;
    if (oldest === undefined) break;
    seenIds.delete(oldest);
  }
  return true;
}

/**
 * Hợp nhất danh sách từ REST API với danh sách hiện tại trong store,
 * giữ lại ở đầu mọi thông báo SSE mới đến chưa kịp có mặt trong phản hồi REST.
 */
export function mergeNotificationsPreservingRealtime<T extends { id: string }>(
  serverList: T[],
  currentList: T[]
): T[] {
  const serverIds = new Set<string>();
  const dedupedServer: T[] = [];
  for (const item of serverList) {
    if (!item?.id || serverIds.has(item.id)) continue;
    serverIds.add(item.id);
    dedupedServer.push(item);
  }

  const realtimeOnly: T[] = [];
  const seenLocal = new Set<string>();
  for (const item of currentList) {
    if (!item?.id || serverIds.has(item.id) || seenLocal.has(item.id)) continue;
    seenLocal.add(item.id);
    realtimeOnly.push(item);
  }

  return [...realtimeOnly, ...dedupedServer];
}

/**
 * Xếp hàng FIFO cho banner thông báo nổi: chống trùng `id` và giới hạn độ dài hàng đợi.
 */
export function enqueueToastItem<T extends { id?: string }>(
  queue: T[],
  item: T,
  maxSize = 6
): T[] {
  if (item.id && queue.some((existing) => existing.id === item.id)) {
    return queue;
  }
  const safeMax = Math.max(1, Math.floor(maxSize));
  const next = [...queue, item];
  return next.length > safeMax ? next.slice(next.length - safeMax) : next;
}
