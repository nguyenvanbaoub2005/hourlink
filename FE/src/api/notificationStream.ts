import { fetch as expoFetch } from 'expo/fetch';
import { secureStorage } from '@utils/secureStorage';
import Config from '@constants/Config';
import type { Notification } from '@types';
import { parseNotificationStreamEvent } from '@utils/notificationRealtime';
import { TOKEN_KEY } from './axiosInstance';
import { parseSseChunk } from './sse';

export interface NotificationStreamHandlers {
  onConnected?: (unreadCount: number) => void;
  onNotification?: (notification: Notification, unreadCount?: number) => void;
  onUnreadCount?: (unreadCount: number) => void;
  onDisconnected?: (reason?: string) => void;
}

/**
 * Mở luồng Server-Sent Events (SSE) nhận thông báo thời gian thực từ BE.
 * Tương thích cả Web lẫn React Native / Expo Go nhờ `expo/fetch`.
 */
export async function subscribeNotificationStream(
  handlers: NotificationStreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  const token = await secureStorage.getItemAsync(TOKEN_KEY);
  if (!token) {
    handlers.onDisconnected?.('missing_token');
    return;
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const onAbort = () => {
    reader?.cancel().catch(() => {});
  };
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    const fetchInit = {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
        Authorization: `Bearer ${token}`,
      },
      signal,
    } as any;
    const response = await expoFetch(`${Config.API_URL}/notifications/stream`, fetchInit);

    if (!response.ok || !response.body) {
      handlers.onDisconnected?.(`http_${response.status}`);
      return;
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseSseChunk(buffer);
      buffer = rest;

      for (const evt of events) {
        const parsed = parseNotificationStreamEvent(evt.event, evt.data);
        if (parsed.kind === 'connected') {
          handlers.onConnected?.(parsed.unreadCount);
        } else if (parsed.kind === 'notification') {
          handlers.onNotification?.(parsed.notification, parsed.unreadCount);
        } else if (parsed.kind === 'unread_count') {
          handlers.onUnreadCount?.(parsed.unreadCount);
        }
      }
    }

    if (!signal.aborted) {
      handlers.onDisconnected?.('stream_ended');
    }
  } catch (error: any) {
    if (signal.aborted || error?.name === 'AbortError') {
      return;
    }
    handlers.onDisconnected?.('network_error');
  } finally {
    signal.removeEventListener('abort', onAbort);
    reader?.cancel().catch(() => {});
  }
}
