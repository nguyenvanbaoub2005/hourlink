/**
 * reminderPlanner — Bộ lập lịch thuần túy (pure) tính danh sách Local System Notifications
 * cần đặt trên thiết bị từ bài tập sắp hết hạn và lịch hẹn sắp diễn ra.
 *
 * Tách riêng khỏi expo-notifications để dễ viết unit test kiểm tra biên thời gian.
 */

export interface ReminderAssignmentInput {
  id: string;
  title: string;
  status: string;
  dueAt?: string | null;
}

export interface ReminderAppointmentInput {
  id: string;
  title?: string;
  skillName?: string;
  status: string;
  appointmentDate?: string;
  startTime?: string;
}

export interface PlannedLocalReminder {
  identifier: string;
  triggerAtMs: number;
  title: string;
  body: string;
  data: {
    type: 'ASSIGNMENT_DUE_SOON' | 'APPOINTMENT_REMINDER';
    referenceId: string;
  };
}

export const HOURLINK_REMINDER_PREFIX = 'hourlink-reminder-';
const MIN_FUTURE_LEAD_MS = 60_000; // Bỏ qua mốc cách hiện tại dưới 1 phút
const MAX_SCHEDULED_REMINDERS = 30; // Giữ an toàn dưới giới hạn 64 thông báo của iOS
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

const ACTIONABLE_ASSIGNMENT_STATUSES = new Set(['ASSIGNED', 'NEEDS_REVISION']);
const UPCOMING_APPOINTMENT_STATUSES = new Set(['CONFIRMED', 'UPCOMING']);

function formatViDateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function parseAppointmentStartMs(item: ReminderAppointmentInput): number | null {
  if (!item.appointmentDate || !item.startTime) return null;
  const hhmm = item.startTime.slice(0, 5);
  const parsed = Date.parse(`${item.appointmentDate}T${hhmm}:00`);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Tính danh sách thông báo nhắc cục bộ sắp tới, sắp xếp theo thời điểm kích hoạt tăng dần
 * và giới hạn tối đa {@link MAX_SCHEDULED_REMINDERS} mốc gần nhất.
 */
export function planLocalReminders(
  assignments: ReminderAssignmentInput[],
  appointments: ReminderAppointmentInput[],
  nowMs: number = Date.now()
): PlannedLocalReminder[] {
  const planned: PlannedLocalReminder[] = [];
  const minTriggerMs = nowMs + MIN_FUTURE_LEAD_MS;

  for (const assignment of assignments) {
    if (!assignment?.id || !assignment.dueAt) continue;
    if (!ACTIONABLE_ASSIGNMENT_STATUSES.has(assignment.status)) continue;

    const dueMs = Date.parse(assignment.dueAt);
    if (!Number.isFinite(dueMs) || dueMs <= minTriggerMs) continue;

    const dueLabel = formatViDateTime(dueMs);

    const trigger24h = dueMs - 24 * HOUR_MS;
    if (trigger24h >= minTriggerMs) {
      planned.push({
        identifier: `${HOURLINK_REMINDER_PREFIX}asgn-24h-${assignment.id}`,
        triggerAtMs: trigger24h,
        title: 'Nhắc hạn bài tập (còn 24 giờ)',
        body: `Bài tập "${assignment.title}" sẽ đến hạn lúc ${dueLabel}.`,
        data: {
          type: 'ASSIGNMENT_DUE_SOON',
          referenceId: assignment.id,
        },
      });
    }

    const trigger2h = dueMs - 2 * HOUR_MS;
    if (trigger2h >= minTriggerMs) {
      planned.push({
        identifier: `${HOURLINK_REMINDER_PREFIX}asgn-2h-${assignment.id}`,
        triggerAtMs: trigger2h,
        title: 'Sắp hết hạn nộp bài (còn 2 giờ)',
        body: `Bài tập "${assignment.title}" đến hạn lúc ${dueLabel}. Hãy nộp bài sớm nhé!`,
        data: {
          type: 'ASSIGNMENT_DUE_SOON',
          referenceId: assignment.id,
        },
      });
    }
  }

  for (const appointment of appointments) {
    if (!appointment?.id) continue;
    if (!UPCOMING_APPOINTMENT_STATUSES.has(appointment.status)) continue;

    const startMs = parseAppointmentStartMs(appointment);
    if (startMs === null) continue;

    const trigger30m = startMs - 30 * MINUTE_MS;
    if (trigger30m >= minTriggerMs) {
      const label = appointment.title || appointment.skillName || 'Buổi hỗ trợ kỹ năng';
      planned.push({
        identifier: `${HOURLINK_REMINDER_PREFIX}apt-30m-${appointment.id}`,
        triggerAtMs: trigger30m,
        title: 'Lịch hẹn sắp diễn ra sau 30 phút',
        body: `"${label}" bắt đầu lúc ${formatViDateTime(startMs)}.`,
        data: {
          type: 'APPOINTMENT_REMINDER',
          referenceId: appointment.id,
        },
      });
    }
  }

  return planned
    .sort((a, b) => a.triggerAtMs - b.triggerAtMs)
    .slice(0, MAX_SCHEDULED_REMINDERS);
}
