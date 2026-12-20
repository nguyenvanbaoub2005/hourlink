export type AlertType = 'offline' | 'success' | 'warning' | 'error' | 'info' | 'logout';

export interface AlertButtonOption {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface AlertOptions {
  type?: AlertType;
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  /** Danh sách nút tùy biến (1, 2, hoặc 3+ nút — tương thích hoàn toàn với RN Alert.alert). */
  buttons?: AlertButtonOption[];
  /** Cho phép bấm nền tối hoặc nhấn phím Esc để đóng (mặc định true trừ khi truyền false). */
  cancelable?: boolean;
  onDismiss?: () => void;
}

export interface RnAlertButtonLike {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: ((value?: string) => unknown) | Function;
}

export interface RnAlertOptionsLike {
  cancelable?: boolean;
  onDismiss?: () => void;
}

/**
 * Suy luận loại hiển thị HourLink (error / warning / success / info / logout)
 * từ tiêu đề và danh sách nút của Alert.alert gốc.
 */
export function inferAlertType(
  title: string,
  message?: string,
  buttons?: RnAlertButtonLike[]
): AlertType {
  const t = (title || '').trim().toLowerCase();
  const m = (message || '').trim().toLowerCase();

  if (t.includes('đăng xuất') || m.includes('đăng xuất')) {
    return 'logout';
  }

  const hasDestructive = Boolean(buttons?.some((b) => b.style === 'destructive'));

  if (
    /^lỗi\b/.test(t) ||
    t.includes('thất bại') ||
    t.includes('không thể') ||
    t.includes('không hợp lệ') ||
    t.includes('không tìm thấy') ||
    t.includes('không mở được') ||
    t.includes('bị từ chối') ||
    t.includes('bị chặn') ||
    t.includes('tài khoản bị')
  ) {
    return 'error';
  }

  if (
    /^thành công\b/.test(t) ||
    /^hoàn thành\b/.test(t) ||
    /^đã\s+(gửi|lưu|xác nhận|cập nhật|tạo|hủy|xóa|sao chép|hoàn thành|cấp|đăng ký|chặn|bỏ chặn|ghim|bỏ ghim|rời|giải tán|thu hồi|báo cáo)/.test(
      t
    )
  ) {
    return 'success';
  }

  if (
    hasDestructive ||
    /^chưa\b/.test(t) ||
    /^thiếu\b/.test(t) ||
    /^cần\b/.test(t) ||
    /^cảnh báo\b/.test(t) ||
    /^lưu ý\b/.test(t) ||
    /^xác nhận\b/.test(t) ||
    t.includes('hết hạn') ||
    t.includes('quá hạn') ||
    t.includes('xóa') ||
    t.includes('hủy')
  ) {
    return 'warning';
  }

  return 'info';
}

/**
 * Chuyển đổi tham số Alert.alert(title, message, buttons, options) của React Native
 * sang cấu trúc chuẩn của AppAlertModal.
 */
export function convertRnAlertToAppAlert(
  title: string,
  message?: string,
  buttons?: RnAlertButtonLike[],
  options?: RnAlertOptionsLike
): AlertOptions {
  const safeTitle = title?.trim() ? title : 'Thông báo';
  const mappedButtons: AlertButtonOption[] =
    buttons && buttons.length > 0
      ? buttons.map((btn) => ({
          text: btn.text?.trim() || (btn.style === 'cancel' ? 'Hủy' : 'Đồng ý'),
          style: btn.style ?? 'default',
          onPress: btn.onPress ? () => btn.onPress?.() : undefined,
        }))
      : [{ text: 'Đã hiểu', style: 'default' }];

  return {
    type: inferAlertType(safeTitle, message, buttons),
    title: safeTitle,
    message: message || '',
    buttons: mappedButtons,
    cancelable: options?.cancelable,
    onDismiss: options?.onDismiss,
  };
}

/**
 * Sắp xếp nút hiển thị chuẩn UX:
 * - 2 nút: cancel luôn nằm bên trái
 * - 3+ nút: nút cancel nằm dưới cùng
 */
export function orderAlertButtons(buttons: AlertButtonOption[]): AlertButtonOption[] {
  if (buttons.length === 2) {
    const cancelIdx = buttons.findIndex((b) => b.style === 'cancel');
    if (cancelIdx === 1) {
      return [buttons[1], buttons[0]];
    }
    return buttons;
  }
  if (buttons.length >= 3) {
    const nonCancel = buttons.filter((b) => b.style !== 'cancel');
    const cancels = buttons.filter((b) => b.style === 'cancel');
    return [...nonCancel, ...cancels];
  }
  return buttons;
}
