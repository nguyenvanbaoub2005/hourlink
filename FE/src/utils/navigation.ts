import type { Href } from 'expo-router';

export interface SafeBackRouter {
  back: () => void;
  canGoBack: () => boolean;
  replace: (href: any) => void;
}

let lastGoBackAt = 0;
const DOUBLE_TAP_GUARD_MS = 350;

/**
 * Quay lại màn hình trước một cách an toàn trên iOS, Android và Web.
 * - Ngăn lỗi phát triển "The action 'GO_BACK' was not handled by any navigator"
 *   khi mở trực tiếp URL/deep link, F5 reload trình duyệt, mở từ thông báo, hoặc
 *   nhấn đúp nút quay lại liên tiếp.
 * - Nếu stack không còn màn hình để lùi, tự động chuyển về `fallback` qua `router.replace`.
 */
export function safeGoBack(
  router: SafeBackRouter,
  fallback: Href = '/(tabs)/home' as Href
): void {
  const now = Date.now();
  if (now - lastGoBackAt < DOUBLE_TAP_GUARD_MS) {
    return;
  }
  lastGoBackAt = now;

  let canPop = false;
  try {
    canPop = typeof router.canGoBack === 'function' && router.canGoBack();
  } catch {
    canPop = false;
  }

  if (canPop) {
    router.back();
  } else {
    router.replace(fallback);
  }
}

/** Chỉ dùng cho unit test để đặt lại bộ chặn nhấn đúp. */
export function __resetSafeGoBackGuardForTest(): void {
  lastGoBackAt = 0;
}
