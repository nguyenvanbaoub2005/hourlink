import { Alert, Platform, type AlertButton, type AlertOptions as RNAlertOptions } from 'react-native';
import { showAppAlert } from '../components/AppAlertModal';
import { convertRnAlertToAppAlert } from './alertBridgeMapper';

export { convertRnAlertToAppAlert, inferAlertType, orderAlertButtons } from './alertBridgeMapper';

let webBridgeInstalled = false;

/**
 * React Native Web để trống Alert.alert() (`static alert() {}`), khiến toàn bộ hộp thoại
 * xác nhận & thông báo trên trình duyệt không phản hồi khi bấm nút.
 * Cầu nối này chuyển hướng mọi lệnh Alert.alert(...) trên Web sang AppAlertModal mang nhận diện HourLink.
 */
export function installWebAlertBridge(): boolean {
  if (Platform.OS !== 'web' || webBridgeInstalled) {
    return false;
  }

  (Alert as unknown as { alert: typeof Alert.alert }).alert = (
    title: string,
    message?: string,
    buttons?: AlertButton[],
    options?: RNAlertOptions
  ) => {
    showAppAlert(convertRnAlertToAppAlert(title, message, buttons, options));
  };

  webBridgeInstalled = true;
  return true;
}
