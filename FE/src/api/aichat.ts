import { fetch as expoFetch } from 'expo/fetch';
import { secureStorage } from '@utils/secureStorage';
import Config from '@constants/Config';
import { TOKEN_KEY } from './axiosInstance';
import { parseSseChunk } from './sse';

export interface AiChatMessage {
  role: 'user' | 'model';
  content: string;
}

export interface StreamHandlers {
  onToken: (text: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}

/**
 * Gọi Trợ lý AI (BE → Gemini) và nhận câu trả lời theo luồng (Server-Sent Events).
 * Dùng `expo/fetch` vì fetch mặc định của React Native không hỗ trợ đọc response.body dạng stream.
 */
export async function streamAiChat(
  messages: AiChatMessage[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const token = await secureStorage.getItemAsync(TOKEN_KEY);
  let finished = false;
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
      handlers.onError?.(`Không kết nối được Trợ lý AI (HTTP ${response.status}).`);
      return;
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
        if (e.event === 'token') handlers.onToken(e.data);
        else if (e.event === 'error') handlers.onError?.(e.data);
        else if (e.event === 'done') finish();
      }
    }
    finish();
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      finish();
      return;
    }
    handlers.onError?.('Mất kết nối tới Trợ lý AI. Hãy kiểm tra mạng và thử lại.');
  }
}
