import { fetch as expoFetch } from 'expo/fetch';
import { secureStorage } from '@utils/secureStorage';
import Config from '@constants/Config';
import {
  extractTokenText,
  parseAiActionCards,
  type AiActionCard,
  type AiActionCardType,
} from '@utils/aiConcierge';
import { TOKEN_KEY } from './axiosInstance';
import { parseSseChunk } from './sse';

export type { AiActionCard, AiActionCardType };

export interface AiChatMessage {
  role: 'user' | 'model';
  content: string;
}

export interface StreamHandlers {
  onToken: (text: string) => void;
  onActions?: (actions: AiActionCard[]) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}

export interface AiStreamOutcome {
  ok: boolean;
  emittedAny: boolean;
  canFallbackOffline: boolean;
}

/**
 * Gọi Trợ lý AI Cá nhân hóa (BE → Gemini + dữ liệu thật) và nhận luồng SSE.
 * Event hỗ trợ: `token`, `actions`, `done`, `error`.
 * Dùng `expo/fetch` vì fetch mặc định của React Native không hỗ trợ đọc response.body dạng stream.
 * Trả về `canFallbackOffline = true` nếu mất mạng hoặc máy chủ trả 5xx trước khi phát token nào.
 */
export async function streamAiChat(
  messages: AiChatMessage[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<AiStreamOutcome> {
  const token = await secureStorage.getItemAsync(TOKEN_KEY);
  let finished = false;
  let emittedAny = false;
  const finish = () => {
    if (!finished) {
      finished = true;
      handlers.onDone?.();
    }
  };

  try {
    const response = await expoFetch(`${Config.API_URL}/ai-chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ messages }),
      signal,
    });

    if (!response.ok || !response.body) {
      if (response.status >= 500 && !emittedAny) {
        return { ok: false, emittedAny, canFallbackOffline: true };
      }
      handlers.onError?.(`Không kết nối được Trợ lý AI (HTTP ${response.status}).`);
      return { ok: false, emittedAny, canFallbackOffline: false };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseSseChunk(buffer);
      buffer = rest;
      for (const e of events) {
        if (e.event === 'token') {
          const text = extractTokenText(e.data);
          if (text) {
            emittedAny = true;
            handlers.onToken(text);
          }
        } else if (e.event === 'actions') {
          const cards = parseAiActionCards(e.data);
          if (cards.length > 0) handlers.onActions?.(cards);
        } else if (e.event === 'error') handlers.onError?.(e.data);
        else if (e.event === 'done') finish();
      }
    }
    finish();
    return { ok: true, emittedAny, canFallbackOffline: false };
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      finish();
      return { ok: false, emittedAny, canFallbackOffline: false };
    }
    if (!emittedAny) {
      return { ok: false, emittedAny, canFallbackOffline: true };
    }
    handlers.onError?.('Mất kết nối tới Trợ lý AI. Hãy kiểm tra mạng và thử lại.');
    return { ok: false, emittedAny, canFallbackOffline: false };
  }
}
