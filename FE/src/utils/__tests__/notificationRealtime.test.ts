import {
  computeReconnectDelayMs,
  enqueueToastItem,
  mergeNotificationsPreservingRealtime,
  parseNotificationStreamEvent,
  shouldTriggerToast,
} from '../notificationRealtime';

describe('notificationRealtime utilities', () => {
  it('parses connected, notification, unread_count, and heartbeat SSE events', () => {
    expect(parseNotificationStreamEvent('heartbeat', '{"ts":"2026-12-22T12:00:00Z"}')).toEqual({
      kind: 'heartbeat',
    });

    expect(parseNotificationStreamEvent('connected', '{"unreadCount":4}')).toEqual({
      kind: 'connected',
      unreadCount: 4,
    });

    expect(parseNotificationStreamEvent('unread_count', '{"unreadCount":2}')).toEqual({
      kind: 'unread_count',
      unreadCount: 2,
    });

    const parsed = parseNotificationStreamEvent(
      'notification',
      JSON.stringify({
        unreadCount: 5,
        notification: {
          id: 'n-1',
          type: 'APPOINTMENT_DISPUTE_RESOLVED',
          title: 'Đã phân xử',
          body: 'Hoàn 0.75 TC',
          referenceId: 'apt-1',
          isRead: false,
          createdAt: '2026-12-22T12:00:00Z',
        },
      })
    );

    expect(parsed).toEqual({
      kind: 'notification',
      unreadCount: 5,
      notification: {
        id: 'n-1',
        type: 'APPOINTMENT_DISPUTE_RESOLVED',
        title: 'Đã phân xử',
        body: 'Hoàn 0.75 TC',
        referenceId: 'apt-1',
        isRead: false,
        createdAt: '2026-12-22T12:00:00Z',
      },
    });
  });

  it('handles malformed or incomplete payloads safely', () => {
    expect(parseNotificationStreamEvent('notification', '{bad json')).toEqual({ kind: 'unknown' });
    expect(parseNotificationStreamEvent('notification', '{"notification":{}}')).toEqual({ kind: 'unknown' });
    expect(parseNotificationStreamEvent('unread_count', '{"unreadCount":-1}')).toEqual({ kind: 'unknown' });
    expect(parseNotificationStreamEvent('other', '{"foo":"bar"}')).toEqual({ kind: 'unknown' });
  });

  it('computes capped exponential reconnect delays', () => {
    expect(computeReconnectDelayMs(0)).toBe(1500);
    expect(computeReconnectDelayMs(1)).toBe(3000);
    expect(computeReconnectDelayMs(2)).toBe(6000);
    expect(computeReconnectDelayMs(3)).toBe(12000);
    expect(computeReconnectDelayMs(4)).toBe(24000);
    expect(computeReconnectDelayMs(5)).toBe(30000);
    expect(computeReconnectDelayMs(10)).toBe(30000);
    expect(computeReconnectDelayMs(-3)).toBe(1500);
  });

  it('deduplicates toast IDs and bounds seen set size', () => {
    const seen = new Set<string>();
    expect(shouldTriggerToast(undefined, seen)).toBe(false);
    expect(shouldTriggerToast('  ', seen)).toBe(false);
    expect(shouldTriggerToast('id-1', seen)).toBe(true);
    expect(shouldTriggerToast('id-1', seen)).toBe(false);

    for (let i = 2; i <= 250; i += 1) {
      shouldTriggerToast(`id-${i}`, seen);
    }
    expect(seen.size).toBeLessThanOrEqual(200);
    expect(seen.has('id-1')).toBe(false);
    expect(seen.has('id-250')).toBe(true);
  });

  it('merges REST notification list while preserving newer realtime SSE items', () => {
    const current = [
      { id: 'live-1', title: 'Live' },
      { id: 'old-1', title: 'Old local' },
    ];
    const server = [
      { id: 'old-1', title: 'Old server' },
      { id: 'old-2', title: 'Older server' },
      { id: 'old-1', title: 'Duplicate server' },
    ];

    expect(mergeNotificationsPreservingRealtime(server, current)).toEqual([
      { id: 'live-1', title: 'Live' },
      { id: 'old-1', title: 'Old server' },
      { id: 'old-2', title: 'Older server' },
    ]);
  });

  it('queues floating toast items FIFO without duplicate IDs and respects maxSize', () => {
    let queue: { id?: string; title: string }[] = [];
    queue = enqueueToastItem(queue, { id: 'a', title: 'A' }, 3);
    queue = enqueueToastItem(queue, { id: 'a', title: 'A dup' }, 3);
    queue = enqueueToastItem(queue, { id: 'b', title: 'B' }, 3);
    queue = enqueueToastItem(queue, { id: 'c', title: 'C' }, 3);
    queue = enqueueToastItem(queue, { id: 'd', title: 'D' }, 3);

    expect(queue).toEqual([
      { id: 'b', title: 'B' },
      { id: 'c', title: 'C' },
      { id: 'd', title: 'D' },
    ]);
  });
});
