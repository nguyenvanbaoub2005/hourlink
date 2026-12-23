import { Linking, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { showAppAlert } from '@components/AppAlertModal';

export interface ShareTextPayload {
  title?: string;
  message: string;
  url?: string;
}

async function copyTextOnWeb(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback sang textarea tạm nếu trình duyệt không ở HTTPS
  }

  try {
    if (typeof document !== 'undefined' && document.body) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Sao chép văn bản an toàn trên iOS, Android và Web (kể cả HTTP LAN qua textarea dự phòng).
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return copyTextOnWeb(text);
  }
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Chia sẻ nội dung an toàn trên iOS, Android và Web.
 * Trên trình duyệt desktop không hỗ trợ Web Share API, tự động sao chép vào clipboard
 * kèm thông báo HourLink thay vì ném lỗi thầm lặng.
 */
export async function shareTextSafe(payload: ShareTextPayload): Promise<boolean> {
  if (Platform.OS !== 'web') {
    await Share.share({
      title: payload.title,
      message: payload.message,
      url: payload.url,
    });
    return true;
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.message,
        url: payload.url,
      });
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return false;
      }
      // Trình duyệt từ chối Web Share → rơi về sao chép clipboard
    }
  }

  const fullText = payload.url ? `${payload.message}\n${payload.url}` : payload.message;
  const copied = await copyTextOnWeb(fullText);
  if (copied) {
    showAppAlert({
      type: 'success',
      title: 'Đã sao chép nội dung',
      message: 'Nội dung chia sẻ đã được sao chép vào bộ nhớ tạm để bạn dán và gửi ngay.',
    });
    return true;
  }

  showAppAlert({
    type: 'warning',
    title: 'Không thể chia sẻ tự động',
    message: 'Trình duyệt hiện tại không hỗ trợ chia sẻ trực tiếp. Bạn có thể bôi đen và sao chép thủ công.',
  });
  return false;
}

const ALLOWED_EXTERNAL_SCHEMES = /^(https?:|mailto:|tel:)/i;
const UNSAFE_OR_EXPLICIT_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Chuẩn hóa liên kết ngoài trước khi mở trên Web / Mobile.
 * - Giữ nguyên `http://`, `https://`, `mailto:`, `tel:`
 * - Tự thêm `https://` nếu người dùng chỉ dán domain (VD: `drive.google.com/...`)
 * - Chặn schema nguy hiểm như `javascript:`, `data:` hoặc chuỗi rỗng (trả về `null`).
 */
export function normalizeExternalUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return null;
  }
  if (ALLOWED_EXTERNAL_SCHEMES.test(trimmed)) {
    return trimmed;
  }
  if (UNSAFE_OR_EXPLICIT_SCHEME.test(trimmed)) {
    return null;
  }
  return `https://${trimmed}`;
}

/**
 * Mở liên kết tài liệu / đường dẫn ngoài an toàn trên Web và Mobile.
 * Trên Web mở tab mới đồng bộ ngay trong user gesture để không bị trình duyệt chặn popup.
 */
export async function openExternalUrlSafe(
  url?: string | null,
  errorTitle = 'Không mở được tài liệu'
): Promise<boolean> {
  const normalizedUrl = normalizeExternalUrl(url);
  if (!normalizedUrl) {
    showAppAlert({
      type: 'error',
      title: errorTitle,
      message: 'Không tìm thấy đường dẫn hợp lệ để mở.',
    });
    return false;
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const opened = window.open(normalizedUrl, '_blank', 'noopener,noreferrer');
    if (opened) {
      return true;
    }
    try {
      await Linking.openURL(normalizedUrl);
      return true;
    } catch {
      showAppAlert({
        type: 'warning',
        title: errorTitle,
        message: 'Trình duyệt đang chặn mở tab mới. Vui lòng cho phép popup cho trang này rồi thử lại.',
      });
      return false;
    }
  }

  try {
    const supported = await Linking.canOpenURL(normalizedUrl);
    if (!supported) {
      showAppAlert({
        type: 'error',
        title: errorTitle,
        message: 'Thiết bị chưa có ứng dụng phù hợp để mở tệp hoặc liên kết này.',
      });
      return false;
    }
    await Linking.openURL(normalizedUrl);
    return true;
  } catch {
    showAppAlert({
      type: 'error',
      title: errorTitle,
      message: 'Đường dẫn không còn khả dụng hoặc thiết bị không hỗ trợ định dạng này.',
    });
    return false;
  }
}
