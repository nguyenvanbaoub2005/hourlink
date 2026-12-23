export interface CalendarEventInput {
  uid: string;
  title: string;
  description?: string;
  location?: string;
  startAt: Date;
  endAt: Date;
  alarmMinutesBefore?: number;
}

export interface AppointmentCalendarLike {
  id: string;
  title?: string;
  description?: string;
  skillName?: string;
  appointmentDate?: string;
  startTime?: string;
  endTime?: string;
  meetingType?: string;
  locationOrLink?: string;
  providerName?: string;
  receiverName?: string;
  timeCreditAmount?: number;
}

export interface AssignmentCalendarLike {
  id: string;
  title: string;
  skillName?: string;
  appointmentTitle?: string;
  mentorName?: string;
  dueAt?: string | null;
  passingScore?: number;
  maxScore?: number;
}

/**
 * Định dạng thời gian UTC theo chuẩn RFC 5545 (`YYYYMMDDTHHMMSSZ`).
 */
export function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Escape ký tự đặc biệt theo chuẩn iCalendar RFC 5545 (`\`, `;`, `,`, xuống dòng).
 */
export function escapeIcsText(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Tạo liên kết "Thêm vào Google Calendar" mở trực tiếp trên Web/App Google Calendar.
 */
export function buildGoogleCalendarUrl(event: CalendarEventInput): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${formatIcsUtcDate(event.startAt)}/${formatIcsUtcDate(event.endAt)}`,
  });
  if (event.description?.trim()) {
    params.set('details', event.description.trim());
  }
  if (event.location?.trim()) {
    params.set('location', event.location.trim());
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Tạo nội dung tệp `.ics` chuẩn RFC 5545 (tương thích Apple Calendar, Outlook, Google Calendar).
 */
export function buildIcsContent(event: CalendarEventInput, dtStamp: Date = new Date()): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HourLink//Calendar//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.uid)}`,
    `DTSTAMP:${formatIcsUtcDate(dtStamp)}`,
    `DTSTART:${formatIcsUtcDate(event.startAt)}`,
    `DTEND:${formatIcsUtcDate(event.endAt)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];

  if (event.description?.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description.trim())}`);
  }
  if (event.location?.trim()) {
    lines.push(`LOCATION:${escapeIcsText(event.location.trim())}`);
  }
  if (event.alarmMinutesBefore && event.alarmMinutesBefore > 0) {
    const mins = Math.round(event.alarmMinutesBefore);
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Nhắc lịch: ${event.title}`)}`,
      `TRIGGER:-PT${mins}M`,
      'END:VALARM'
    );
  }

  lines.push('END:VEVENT', 'END:VCALENDAR', '');
  return lines.join('\r\n');
}

/**
 * Tạo tên tệp `.ics` an toàn không dấu từ tiêu đề tiếng Việt.
 */
export function buildIcsFilename(prefix: string, title: string): string {
  const slugify = (input: string) =>
    (input || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const cleanPrefix = slugify(prefix) || 'hourlink';
  const cleanTitle = slugify(title).slice(0, 40) || 'lich';
  return `${cleanPrefix}-${cleanTitle}.ics`;
}

function parseLocalDateTime(dateStr?: string, timeStr?: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return null;
  if (!timeStr) return null;
  const timeMatch = timeStr.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!timeMatch) return null;

  const [y, m, d] = dateStr.trim().split('-').map(Number);
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  const ss = Number(timeMatch[3] ?? '0');

  const dt = new Date(y, m - 1, d, hh, mm, ss, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

/**
 * Chuyển đổi một lịch hẹn HourLink thành sự kiện lịch biểu.
 */
export function buildAppointmentCalendarEvent(
  appointment: AppointmentCalendarLike
): CalendarEventInput | null {
  const startAt = parseLocalDateTime(appointment.appointmentDate, appointment.startTime);
  if (!startAt) return null;

  let endAt = parseLocalDateTime(appointment.appointmentDate, appointment.endTime);
  if (!endAt || endAt.getTime() <= startAt.getTime()) {
    endAt = new Date(startAt.getTime() + 60 * 60 * 1000);
  }

  const baseTitle = appointment.title?.trim() || 'Buổi hỗ trợ kỹ năng';
  const details: string[] = [];
  if (appointment.skillName?.trim()) details.push(`Kỹ năng: ${appointment.skillName.trim()}`);
  if (appointment.providerName?.trim()) details.push(`Người hỗ trợ: ${appointment.providerName.trim()}`);
  if (appointment.receiverName?.trim()) details.push(`Người học: ${appointment.receiverName.trim()}`);
  if (appointment.timeCreditAmount != null) {
    details.push(`Time Credit: ${appointment.timeCreditAmount} TC`);
  }
  if (appointment.meetingType) {
    details.push(
      `Hình thức: ${appointment.meetingType.toUpperCase() === 'OFFLINE' ? 'Trực tiếp' : 'Trực tuyến'}`
    );
  }
  if (appointment.locationOrLink?.trim()) {
    details.push(`Địa điểm / Phòng học: ${appointment.locationOrLink.trim()}`);
  }
  if (appointment.description?.trim()) {
    details.push('', appointment.description.trim());
  }

  return {
    uid: `appointment-${appointment.id}@hourlink.app`,
    title: `[HourLink] ${baseTitle}`,
    description: details.join('\n'),
    location: appointment.locationOrLink?.trim() || undefined,
    startAt,
    endAt,
    alarmMinutesBefore: 30,
  };
}

/**
 * Chuyển đổi hạn nộp một bài tập HourLink thành sự kiện nhắc trên lịch biểu.
 */
export function buildAssignmentCalendarEvent(
  assignment: AssignmentCalendarLike
): CalendarEventInput | null {
  if (!assignment.dueAt) return null;
  const dueDate = new Date(assignment.dueAt);
  if (Number.isNaN(dueDate.getTime())) return null;

  const startAt = new Date(dueDate.getTime() - 30 * 60 * 1000);
  const details: string[] = [`Bài tập: ${assignment.title}`];
  const contextLabel = assignment.skillName?.trim() || assignment.appointmentTitle?.trim();
  if (contextLabel) details.push(`Buổi học / Kỹ năng: ${contextLabel}`);
  if (assignment.mentorName?.trim()) details.push(`Người hướng dẫn: ${assignment.mentorName.trim()}`);
  if (assignment.maxScore != null && assignment.passingScore != null) {
    details.push(`Thang điểm: ${assignment.maxScore}đ · Đạt từ: ${assignment.passingScore}/10`);
  }

  return {
    uid: `assignment-${assignment.id}@hourlink.app`,
    title: `[Hạn nộp HourLink] ${assignment.title}`,
    description: details.join('\n'),
    startAt,
    endAt: dueDate,
    alarmMinutesBefore: 60,
  };
}
