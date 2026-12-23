import type { AppointmentItem } from '../types/appointment';
import { formatLocalDateInput, getNextAppointmentSlot } from './dateTime';
import { isHourLinkMeetUrl, isValidMeetingUrl } from './meetingRoom';

const SESSION_SUFFIX_REGEX = /\s*(?:\(Buổi\s*\d+\)|[-–—·]\s*Buổi\s*\d+)\s*$/i;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^(\d{2}):(\d{2})$/;

export interface FollowUpFormState {
  nextSessionNumber: number;
  title: string;
  description: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  meetingType: 'ONLINE' | 'OFFLINE';
  locationOrLink: string;
  timeCreditAmount: number;
  notes: string;
}

export interface FollowUpValidationInput {
  title: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  meetingType: 'ONLINE' | 'OFFLINE';
  locationOrLink: string;
  timeCreditAmount: string | number;
}

function parseTimeToMinutes(value?: string): number | null {
  if (!value) return null;
  const hhmm = value.trim().slice(0, 5);
  const match = TIME_REGEX.exec(hhmm);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseLocalDateTime(dateStr: string, timeStr: string): Date | null {
  const dateMatch = DATE_REGEX.exec(dateStr.trim());
  const timeMinutes = parseTimeToMinutes(timeStr);
  if (!dateMatch || timeMinutes === null) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const date = new Date(year, month - 1, day, Math.floor(timeMinutes / 60), timeMinutes % 60, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function buildNextSessionTitle(sourceTitle?: string, nextSessionNumber = 2): string {
  const raw = (sourceTitle ?? '').trim();
  let base = raw.length > 0 ? raw : 'Buổi hỗ trợ kỹ năng';
  base = base.replace(SESSION_SUFFIX_REGEX, '').trim();
  if (!base) base = 'Buổi hỗ trợ kỹ năng';
  const sessionNo = Math.max(2, Math.floor(nextSessionNumber));
  const suffix = ` (Buổi ${sessionNo})`;
  const maxBaseLen = 255 - suffix.length;
  if (base.length > maxBaseLen) {
    base = base.slice(0, maxBaseLen).trim();
  }
  return `${base}${suffix}`;
}

export function computeDurationHours(startTime?: string, endTime?: string): number {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null || endMin <= startMin) return 1;
  const rawHours = (endMin - startMin) / 60;
  const rounded = Math.round(rawHours * 2) / 2;
  return Math.max(0.5, Math.min(24, rounded));
}

export function computeEndTimeFromDuration(startTime: string, durationHours: number): string {
  const startMin = parseTimeToMinutes(startTime);
  if (startMin === null) return '10:00';
  const safeDuration = Number.isFinite(durationHours) && durationHours > 0 ? durationHours : 1;
  const endMin = startMin + Math.round(safeDuration * 60);
  return formatMinutesToTime(Math.min(endMin, 23 * 60 + 55));
}

export function addDaysToLocalDate(baseDate: Date, days: number): string {
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days);
  return formatLocalDateInput(next);
}

export function suggestFollowUpSlot(
  source: Pick<AppointmentItem, 'appointmentDate' | 'startTime' | 'endTime' | 'timeCreditAmount'>,
  now: Date = new Date()
): { date: string; startTime: string; endTime: string; durationHours: number } {
  const startMin = parseTimeToMinutes(source.startTime);
  const endMin = parseTimeToMinutes(source.endTime);

  if (startMin === null || endMin === null || endMin <= startMin) {
    const fallback = getNextAppointmentSlot(now);
    const fallbackCredit =
      typeof source.timeCreditAmount === 'number' && Number.isFinite(source.timeCreditAmount)
        ? Math.max(0.5, Math.min(24, source.timeCreditAmount))
        : 1;
    return {
      date: fallback.date,
      startTime: fallback.time,
      endTime: computeEndTimeFromDuration(fallback.time, fallbackCredit),
      durationHours: fallbackCredit,
    };
  }

  const startTime = formatMinutesToTime(startMin);
  const endTime = formatMinutesToTime(endMin);
  const durationHours = computeDurationHours(startTime, endTime);

  const sourceDateMatch = DATE_REGEX.exec((source.appointmentDate ?? '').trim());
  if (sourceDateMatch) {
    const candidate = new Date(
      Number(sourceDateMatch[1]),
      Number(sourceDateMatch[2]) - 1,
      Number(sourceDateMatch[3]) + 7
    );
    const candidateDate = formatLocalDateInput(candidate);
    const candidateEnd = parseLocalDateTime(candidateDate, endTime);
    if (candidateEnd && candidateEnd.getTime() > now.getTime()) {
      return { date: candidateDate, startTime, endTime, durationHours };
    }
  }

  return {
    date: addDaysToLocalDate(now, 1),
    startTime,
    endTime,
    durationHours,
  };
}

export function buildFollowUpInitialState(source: AppointmentItem, now: Date = new Date()): FollowUpFormState {
  const prevSession =
    typeof source.sessionNumber === 'number' && source.sessionNumber >= 1
      ? Math.floor(source.sessionNumber)
      : 1;
  const nextSessionNumber = prevSession + 1;
  const slot = suggestFollowUpSlot(source, now);
  const meetingType: 'ONLINE' | 'OFFLINE' =
    (source.meetingType ?? '').toUpperCase() === 'OFFLINE' ? 'OFFLINE' : 'ONLINE';

  let locationOrLink = '';
  const rawLocation = (source.locationOrLink ?? '').trim();
  if (meetingType === 'OFFLINE') {
    locationOrLink = rawLocation;
  } else if (isValidMeetingUrl(rawLocation) && !isHourLinkMeetUrl(rawLocation)) {
    locationOrLink = rawLocation;
  }

  const timeCreditAmount =
    typeof source.timeCreditAmount === 'number' &&
    Number.isFinite(source.timeCreditAmount) &&
    source.timeCreditAmount >= 0.5 &&
    source.timeCreditAmount <= 24
      ? source.timeCreditAmount
      : slot.durationHours;

  return {
    nextSessionNumber,
    title: buildNextSessionTitle(source.title, nextSessionNumber),
    description: (source.description ?? '').trim(),
    appointmentDate: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    meetingType,
    locationOrLink,
    timeCreditAmount,
    notes: '',
  };
}

export function validateFollowUpForm(input: FollowUpValidationInput, now: Date = new Date()): string | null {
  const title = input.title.trim();
  if (!title) {
    return 'Vui lòng nhập tiêu đề buổi học tiếp theo.';
  }
  if (title.length > 255) {
    return 'Tiêu đề tối đa 255 ký tự.';
  }

  const dateStr = input.appointmentDate.trim();
  const startStr = input.startTime.trim().slice(0, 5);
  const endStr = input.endTime.trim().slice(0, 5);

  if (!DATE_REGEX.test(dateStr)) {
    return 'Vui lòng chọn ngày hẹn hợp lệ.';
  }
  const startMin = parseTimeToMinutes(startStr);
  const endMin = parseTimeToMinutes(endStr);
  if (startMin === null || endMin === null) {
    return 'Vui lòng chọn giờ bắt đầu và giờ kết thúc hợp lệ.';
  }
  if (endMin <= startMin) {
    return 'Giờ kết thúc phải sau giờ bắt đầu.';
  }

  const endDateTime = parseLocalDateTime(dateStr, endStr);
  if (!endDateTime) {
    return 'Ngày hoặc giờ hẹn không hợp lệ.';
  }
  if (endDateTime.getTime() <= now.getTime()) {
    return 'Không thể đặt buổi học vào thời gian đã qua.';
  }

  const tc =
    typeof input.timeCreditAmount === 'number'
      ? input.timeCreditAmount
      : parseFloat(String(input.timeCreditAmount).replace(',', '.'));
  if (!Number.isFinite(tc) || tc < 0.5 || tc > 24) {
    return 'Time Credit phải nằm trong khoảng 0.5 đến 24 TC.';
  }

  const location = input.locationOrLink.trim();
  if (input.meetingType === 'OFFLINE') {
    if (!location) {
      return 'Hình thức trực tiếp (Offline) yêu cầu nhập địa điểm gặp mặt.';
    }
  } else if (location && !isValidMeetingUrl(location)) {
    return 'Link họp Online phải bắt đầu bằng http:// hoặc https://.';
  }

  return null;
}
