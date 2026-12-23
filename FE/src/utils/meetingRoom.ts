const ALPHANUM = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomSlug(length = 12): string {
  const bytes: number[] = [];
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint8Array(length);
    globalThis.crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i += 1) {
      bytes.push(arr[i]);
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes.push(Math.floor(Math.random() * 256));
    }
  }
  return bytes.map((b) => ALPHANUM[b % ALPHANUM.length]).join('');
}

/**
 * Tạo đường dẫn phòng học trực tuyến HourLink Meet (Jitsi Meet — miễn phí, không cần tài khoản).
 */
export function generateHourLinkMeetUrl(prefix = 'HourLink'): string {
  const cleanPrefix = (prefix || 'HourLink').replace(/[^A-Za-z0-9-]/g, '') || 'HourLink';
  return `https://meet.jit.si/${cleanPrefix}-${randomSlug(12)}`;
}

/**
 * Kiểm tra đường dẫn có phải phòng HourLink Meet tự sinh hay không.
 */
export function isHourLinkMeetUrl(url?: string | null): boolean {
  if (!url) return false;
  return /^https:\/\/meet\.jit\.si\/HourLink-[A-Za-z0-9-]+$/i.test(url.trim());
}

/**
 * Kiểm tra đường dẫn họp trực tuyến hợp lệ (http/https).
 */
export function isValidMeetingUrl(url?: string | null): boolean {
  if (!url) return false;
  return /^https?:\/\/\S+$/i.test(url.trim());
}

/**
 * Nhận diện nền tảng phòng học trực tuyến để hiển thị nhãn rõ ràng cho người dùng.
 */
export function getMeetingPlatformLabel(url?: string | null): string {
  if (!url) return 'Phòng học trực tuyến';
  const trimmed = url.trim().toLowerCase();
  if (isHourLinkMeetUrl(url)) return 'HourLink Meet (Jitsi)';
  if (trimmed.includes('meet.google.com')) return 'Google Meet';
  if (trimmed.includes('zoom.us')) return 'Zoom';
  if (trimmed.includes('teams.microsoft.com') || trimmed.includes('teams.live.com')) {
    return 'Microsoft Teams';
  }
  if (trimmed.includes('meet.jit.si')) return 'Jitsi Meet';
  return 'Phòng học trực tuyến';
}
