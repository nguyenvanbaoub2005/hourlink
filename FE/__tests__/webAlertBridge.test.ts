import {
  convertRnAlertToAppAlert,
  inferAlertType,
  orderAlertButtons,
} from '../src/utils/alertBridgeMapper';

const mockShowAppAlert = jest.fn();

jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
  Alert: { alert: jest.fn() },
}));

jest.mock('../src/components/AppAlertModal', () => ({
  showAppAlert: (...args: unknown[]) => mockShowAppAlert(...args),
}));

import { Alert } from 'react-native';
import { installWebAlertBridge } from '../src/utils/installAlertBridge';

describe('webAlertBridge & alertBridgeMapper', () => {
  beforeEach(() => {
    mockShowAppAlert.mockClear();
  });

  it('suy luận đúng loại thông báo từ tiêu đề và kiểu nút', () => {
    expect(inferAlertType('Lỗi', 'Không thể kết nối')).toBe('error');
    expect(inferAlertType('Xác thực thất bại', 'Sai OTP')).toBe('error');
    expect(inferAlertType('Thành công', 'Đã xác nhận lịch hẹn.')).toBe('success');
    expect(inferAlertType('Đã hủy lịch hẹn', 'Đã gửi lý do.')).toBe('success');
    expect(inferAlertType('Chưa tới giờ hẹn', 'Bạn vẫn muốn bắt đầu sớm?')).toBe('warning');
    expect(inferAlertType('Đăng xuất', 'Bạn có chắc muốn thoát?')).toBe('logout');
    expect(
      inferAlertType('Xóa bài tập', 'Hành động không thể hoàn tác', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Xóa', style: 'destructive' },
      ])
    ).toBe('warning');
    expect(inferAlertType('Thông tin chung', 'Nội dung bất kỳ')).toBe('info');
  });

  it('chuyển đổi Alert.alert 1 nút, 2 nút và 3 nút đầy đủ callback', () => {
    const onStartEarly = jest.fn();
    const mapped2 = convertRnAlertToAppAlert(
      'Chưa tới giờ hẹn',
      'Lịch bắt đầu lúc 14:00. Bạn vẫn muốn bắt đầu sớm?',
      [
        { text: 'Chưa bắt đầu', style: 'cancel' },
        { text: 'Vẫn bắt đầu', onPress: onStartEarly },
      ]
    );

    expect(mapped2.type).toBe('warning');
    expect(mapped2.buttons).toHaveLength(2);
    expect(mapped2.buttons?.[0].style).toBe('cancel');
    expect(mapped2.buttons?.[1].text).toBe('Vẫn bắt đầu');
    mapped2.buttons?.[1].onPress?.();
    expect(onStartEarly).toHaveBeenCalledTimes(1);

    const mapped3 = convertRnAlertToAppAlert('Chọn thao tác', 'Bạn muốn làm gì?', [
      { text: 'Đóng', style: 'cancel' },
      { text: 'Xem chi tiết' },
      { text: 'Xóa', style: 'destructive' },
    ]);
    const ordered3 = orderAlertButtons(mapped3.buttons ?? []);
    expect(ordered3.map((b) => b.text)).toEqual(['Xem chi tiết', 'Xóa', 'Đóng']);

    const mappedDefault = convertRnAlertToAppAlert('Thông báo', 'Đã lưu');
    expect(mappedDefault.buttons).toEqual([{ text: 'Đã hiểu', style: 'default' }]);
  });

  it('sắp xếp đúng nút Hủy bên trái khi hộp thoại có 2 nút', () => {
    const ordered = orderAlertButtons([
      { text: 'Xác nhận', style: 'default' },
      { text: 'Hủy', style: 'cancel' },
    ]);
    expect(ordered.map((b) => b.text)).toEqual(['Hủy', 'Xác nhận']);
  });

  it('cài cầu nối Alert.alert trên Web và chuyển toàn bộ lời gọi vào showAppAlert', () => {
    const installed = installWebAlertBridge();
    expect(installed).toBe(true);

    const confirmSpy = jest.fn();
    Alert.alert('Chưa tới giờ hẹn', 'Bạn vẫn muốn bắt đầu sớm?', [
      { text: 'Chưa bắt đầu', style: 'cancel' },
      { text: 'Vẫn bắt đầu', onPress: confirmSpy },
    ]);

    expect(mockShowAppAlert).toHaveBeenCalledTimes(1);
    const payload = mockShowAppAlert.mock.calls[0][0];
    expect(payload.type).toBe('warning');
    expect(payload.title).toBe('Chưa tới giờ hẹn');
    expect(payload.buttons).toHaveLength(2);
    payload.buttons[1].onPress?.();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });
});
