import { Platform, Share } from 'react-native';
import { File as ExpoFile, Paths } from 'expo-file-system';
import { showAppAlert } from '@components/AppAlertModal';
import { openExternalUrlSafe } from '@utils/shareText';
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsFilename,
  type CalendarEventInput,
} from '@utils/calendarExport';

/**
 * Mở sự kiện trong Google Calendar (tab mới trên Web / ứng dụng trên Mobile).
 */
export async function openGoogleCalendar(event: CalendarEventInput): Promise<boolean> {
  return openExternalUrlSafe(buildGoogleCalendarUrl(event), 'Không mở được Google Calendar');
}

/**
 * Xuất tệp lịch `.ics` chuẩn RFC 5545 (tải trực tiếp trên Web, chia sẻ/nhập vào Apple Calendar trên iOS/Android).
 */
export async function exportIcsFile(event: CalendarEventInput, filename: string): Promise<boolean> {
  const ics = buildIcsContent(event);

  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    try {
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

      showAppAlert({
        type: 'success',
        title: 'Đã tải tệp lịch (.ics)',
        message: 'Mở tệp vừa tải để thêm vào Apple Calendar, Outlook hoặc lịch máy tính.',
      });
      return true;
    } catch {
      showAppAlert({
        type: 'error',
        title: 'Không thể tải tệp lịch',
        message: 'Trình duyệt không thể tạo tệp .ics lúc này. Bạn hãy thử dùng Google Calendar nhé.',
      });
      return false;
    }
  }

  try {
    const file = new ExpoFile(Paths.cache, filename);
    await file.write(ics);
    await Share.share({
      title: event.title,
      url: file.uri,
      message: `Lịch HourLink: ${event.title}`,
    });
    return true;
  } catch {
    showAppAlert({
      type: 'error',
      title: 'Không thể xuất tệp lịch',
      message: 'Vui lòng thử lại hoặc chọn "Thêm vào Google Calendar".',
    });
    return false;
  }
}

/**
 * Hiển thị hộp thoại chọn thêm sự kiện vào Google Calendar hoặc tải tệp `.ics` / Apple Calendar.
 */
export function promptAddToCalendar(event: CalendarEventInput, filenamePrefix: string): void {
  const filename = buildIcsFilename(filenamePrefix, event.title);
  showAppAlert({
    type: 'info',
    title: 'Thêm vào Lịch biểu',
    message: `Chọn ứng dụng lịch để lưu "${event.title}" kèm nhắc hẹn tự động.`,
    buttons: [
      {
        text: 'Thêm vào Google Calendar',
        onPress: () => {
          void openGoogleCalendar(event);
        },
      },
      {
        text: 'Tải tệp lịch (.ics / Apple Calendar)',
        onPress: () => {
          void exportIcsFile(event, filename);
        },
      },
      { text: 'Đóng', style: 'cancel' },
    ],
  });
}
