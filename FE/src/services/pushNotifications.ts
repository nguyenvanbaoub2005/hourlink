import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import NotificationApi from '@api/notification';
import AssignmentApi from '@api/assignment';
import AppointmentApi from '@api/appointment';
import { secureStorage } from '@utils/secureStorage';
import {
  HOURLINK_REMINDER_PREFIX,
  planLocalReminders,
  type ReminderAppointmentInput,
  type ReminderAssignmentInput,
} from '@utils/reminderPlanner';

const CHANNEL_ID = 'hourlink-reminders';
const PUSH_TOKEN_STORAGE_KEY = 'hourlink_expo_push_token';

export type NotificationInitStatus = {
  permissionGranted: boolean;
  pushToken: string | null;
  mode: 'REMOTE_AND_LOCAL' | 'LOCAL_ONLY' | 'WEB' | 'DENIED';
};

let handlerConfigured = false;
let syncInFlight = false;

/**
 * Cấu hình hành vi hiển thị thông báo hệ thống khi app đang mở ở foreground.
 */
export function configureNotificationHandler() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch (err) {
    console.warn('[PushNotifications] Không thể cấu hình notification handler:', err);
  }
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Nhắc hạn & Lịch hẹn HourLink',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 200, 250],
      lightColor: '#10B981',
      sound: 'default',
    });
  } catch (err) {
    console.warn('[PushNotifications] Không thể tạo Android channel:', err);
  }
}

function resolveEasProjectId(): string | undefined {
  const extra = (Constants.expoConfig as any)?.extra;
  return extra?.eas?.projectId ?? (Constants as any)?.easConfig?.projectId;
}

/**
 * Xin quyền thông báo hệ thống và đăng ký Expo Push Token với Backend (nếu thiết bị hỗ trợ).
 * An toàn với cả Expo Go (iOS/Android), Development Build và Web.
 */
export async function initializeNotifications(
  requestIfUndetermined: boolean = true
): Promise<NotificationInitStatus> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { permissionGranted: false, pushToken: null, mode: 'DENIED' };
    }
    let perm = window.Notification.permission;
    if (perm === 'default' && requestIfUndetermined) {
      try {
        perm = await window.Notification.requestPermission();
      } catch {
        // Trình duyệt yêu cầu thao tác người dùng trực tiếp → giữ trạng thái hiện tại
      }
    }
    return {
      permissionGranted: perm === 'granted',
      pushToken: null,
      mode: perm === 'granted' ? 'WEB' : 'DENIED',
    };
  }

  configureNotificationHandler();
  await ensureAndroidChannel();

  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && requestIfUndetermined) {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }

    if (status !== 'granted') {
      return { permissionGranted: false, pushToken: null, mode: 'DENIED' };
    }

    // Cố gắng lấy Expo Push Token (hoạt động trên Dev Build / Production Build có EAS projectId;
    // trên Expo Go SDK 53+ nếu bị giới hạn vẫn tiếp tục chạy Local System Notifications bình thường)
    let pushToken: string | null = null;
    try {
      const projectId = resolveEasProjectId();
      const tokenRes = projectId
        ? await Notifications.getExpoPushTokenAsync({ projectId })
        : await Notifications.getExpoPushTokenAsync();
      pushToken = tokenRes?.data ?? null;
    } catch {
      pushToken = null;
    }

    if (pushToken) {
      try {
        await NotificationApi.registerPushToken({
          token: pushToken,
          platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
          deviceName: Constants.deviceName ?? undefined,
        });
        await secureStorage.setItemAsync(PUSH_TOKEN_STORAGE_KEY, pushToken);
      } catch (err) {
        console.warn('[PushNotifications] Chưa đăng ký được push token với server:', err);
      }
      return { permissionGranted: true, pushToken, mode: 'REMOTE_AND_LOCAL' };
    }

    return { permissionGranted: true, pushToken: null, mode: 'LOCAL_ONLY' };
  } catch (err) {
    console.warn('[PushNotifications] Lỗi khởi tạo thông báo:', err);
    return { permissionGranted: false, pushToken: null, mode: 'DENIED' };
  }
}

/**
 * Đồng bộ lịch nhắc hệ thống cục bộ (iOS/Android) dựa trên hạn nộp bài tập thật và lịch hẹn sắp tới.
 * Chạy được ngay trên iPhone qua Expo Go, vẫn rung & hiện ở màn hình khóa khi đã đóng app.
 */
export async function syncLocalReminders(): Promise<number> {
  if (Platform.OS === 'web' || syncInFlight) return 0;
  syncInFlight = true;

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return 0;

    await ensureAndroidChannel();

    const [asgnRes, aptRes] = await Promise.allSettled([
      AssignmentApi.getMyAssignments('LEARNER', 'ALL'),
      AppointmentApi.getMyAppointments('ALL', 0, 40),
    ]);

    const assignments: ReminderAssignmentInput[] =
      asgnRes.status === 'fulfilled' ? (asgnRes.value.data?.data ?? []) : [];
    const appointments: ReminderAppointmentInput[] =
      aptRes.status === 'fulfilled' ? (aptRes.value.data?.data?.content ?? []) : [];

    const planned = planLocalReminders(assignments, appointments);

    // Hủy các lịch nhắc HourLink cũ để tránh trùng hoặc nhắc bài đã nộp/đổi hạn
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((item) => item.identifier?.startsWith(HOURLINK_REMINDER_PREFIX))
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {}))
    );

    let scheduledCount = 0;
    for (const reminder of planned) {
      try {
        await Notifications.scheduleNotificationAsync({
          identifier: reminder.identifier,
          content: {
            title: reminder.title,
            body: reminder.body,
            sound: 'default',
            data: reminder.data,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(reminder.triggerAtMs),
            channelId: CHANNEL_ID,
          },
        });
        scheduledCount++;
      } catch (err) {
        console.warn('[PushNotifications] Lỗi đặt lịch nhắc:', reminder.identifier, err);
      }
    }

    return scheduledCount;
  } catch (err) {
    console.warn('[PushNotifications] Lỗi đồng bộ lịch nhắc cục bộ:', err);
    return 0;
  } finally {
    syncInFlight = false;
  }
}

/**
 * Hủy đăng ký push token ở BE và xóa toàn bộ lịch nhắc cục bộ khi người dùng đăng xuất.
 */
export async function clearLocalRemindersAndUnregisterPush(): Promise<void> {
  try {
    const savedToken = await secureStorage.getItemAsync(PUSH_TOKEN_STORAGE_KEY);
    if (savedToken) {
      await NotificationApi.unregisterPushToken(savedToken).catch(() => {});
      await secureStorage.deleteItemAsync(PUSH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Bỏ qua lỗi khi token phiên đã hết hạn
  }

  if (Platform.OS === 'web') return;
  try {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((item) => item.identifier?.startsWith(HOURLINK_REMINDER_PREFIX))
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {}))
    );
  } catch {
    // Bỏ qua lỗi hủy lịch nhắc
  }
}

/**
 * Gửi một thông báo hệ thống thử nghiệm (sau 3 giây trên điện thoại hoặc ngay trên Web)
 * để người dùng kiểm chứng rung / chuông / màn hình khóa ngay lập tức.
 */
export async function sendTestSystemNotification(): Promise<{ ok: boolean; message: string }> {
  const init = await initializeNotifications(true);
  if (!init.permissionGranted) {
    return {
      ok: false,
      message: 'Ứng dụng chưa được cấp quyền thông báo. Vui lòng bật quyền thông báo trong Cài đặt thiết bị.',
    };
  }

  if (Platform.OS === 'web') {
    try {
      const notif = new window.Notification('HourLink · Thông báo hệ thống đã sẵn sàng', {
        body: 'Bạn sẽ nhận thông báo khi có bài tập sắp đến hạn, lịch hẹn hoặc tin nhắn mới.',
      });
      setTimeout(() => notif.close(), 5000);
      return {
        ok: true,
        message: 'Đã gửi thông báo thử tới trình duyệt!',
      };
    } catch {
      return {
        ok: false,
        message: 'Trình duyệt hiện tại không hỗ trợ hiển thị thông báo hệ thống.',
      };
    }
  }

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'HourLink · Nhắc hạn bài tập đã bật',
        body: 'Thông báo hệ thống hoạt động bình thường! Bạn sẽ được nhắc trước 24h & 2h trước hạn nộp.',
        sound: 'default',
        data: { type: 'ASSIGNMENT_DUE_SOON' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3,
        channelId: CHANNEL_ID,
      },
    });
    return {
      ok: true,
      message: 'Thông báo thử sẽ hiện sau 3 giây — bạn có thể khóa màn hình hoặc thoát ra màn hình chính để kiểm tra!',
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || 'Không thể đặt lịch thông báo thử lúc này.',
    };
  }
}

/**
 * Hiển thị thông báo hệ thống của trình duyệt (Web Notification API) khi có thông báo mới.
 */
export function showWebSystemNotification(
  title: string,
  body: string,
  onClick?: () => void
): void {
  if (Platform.OS !== 'web') return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  // Chỉ bắn thông báo hệ điều hành khi người dùng đang chuyển tab / ẩn cửa sổ
  // (khi đang nhìn trực tiếp app đã có NotificationToast trượt ở trên cùng)
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return;

  try {
    const n = new window.Notification(title, { body });
    n.onclick = () => {
      window.focus();
      onClick?.();
      n.close();
    };
  } catch {
    // Bỏ qua nếu trình duyệt chặn Notification constructor
  }
}

/**
 * Trích xuất payload điều hướng từ phản hồi khi người dùng bấm vào thông báo hệ thống.
 */
export function extractNotificationData(
  response: Notifications.NotificationResponse | null | undefined
): { type: string; referenceId?: string } | null {
  const raw = response?.notification?.request?.content?.data as Record<string, unknown> | undefined;
  if (!raw || typeof raw.type !== 'string' || !raw.type.trim()) {
    return null;
  }
  return {
    type: raw.type,
    referenceId: typeof raw.referenceId === 'string' && raw.referenceId.trim() ? raw.referenceId : undefined,
  };
}
