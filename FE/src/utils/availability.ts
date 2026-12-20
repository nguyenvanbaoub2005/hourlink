import type { AvailabilitySlot, TimeRange } from '../types/availability';

export const WEEKDAYS: Array<{ dayOfWeek: number; shortLabel: string; label: string }> = [
  { dayOfWeek: 1, shortLabel: 'T2', label: 'Thứ 2' },
  { dayOfWeek: 2, shortLabel: 'T3', label: 'Thứ 3' },
  { dayOfWeek: 3, shortLabel: 'T4', label: 'Thứ 4' },
  { dayOfWeek: 4, shortLabel: 'T5', label: 'Thứ 5' },
  { dayOfWeek: 5, shortLabel: 'T6', label: 'Thứ 6' },
  { dayOfWeek: 6, shortLabel: 'T7', label: 'Thứ 7' },
  { dayOfWeek: 7, shortLabel: 'CN', label: 'Chủ nhật' },
];

export const AVAILABILITY_PRESETS: Array<{
  id: string;
  label: string;
  slots: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
}> = [
  {
    id: 'weekday-evening',
    label: 'Tối T2–T6 (19:00–21:30)',
    slots: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '19:00',
      endTime: '21:30',
    })),
  },
  {
    id: 'weekend-morning',
    label: 'Sáng T7–CN (09:00–11:30)',
    slots: [6, 7].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '09:00',
      endTime: '11:30',
    })),
  },
  {
    id: 'weekend-afternoon',
    label: 'Chiều T7–CN (14:00–17:00)',
    slots: [6, 7].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '14:00',
      endTime: '17:00',
    })),
  },
];

const TIME_PREFIX_REGEX = /^(\d{2}):(\d{2})/;

export function formatTimeHHMM(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  const match = TIME_PREFIX_REGEX.exec(trimmed);
  return match ? `${match[1]}:${match[2]}` : trimmed;
}

export function parseTimeMinutes(value?: string | null): number | null {
  if (!value) return null;
  const match = TIME_PREFIX_REGEX.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function sortAvailabilitySlots(slots: AvailabilitySlot[]): AvailabilitySlot[] {
  return [...slots].sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    const am = parseTimeMinutes(a.startTime) ?? 0;
    const bm = parseTimeMinutes(b.startTime) ?? 0;
    if (am !== bm) return am - bm;
    return (parseTimeMinutes(a.endTime) ?? 0) - (parseTimeMinutes(b.endTime) ?? 0);
  });
}

export function groupSlotsByDay(slots: AvailabilitySlot[]): Record<number, AvailabilitySlot[]> {
  const map: Record<number, AvailabilitySlot[]> = {
    1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [],
  };
  for (const slot of sortAvailabilitySlots(slots)) {
    if (slot.dayOfWeek >= 1 && slot.dayOfWeek <= 7) {
      map[slot.dayOfWeek].push({
        ...slot,
        startTime: formatTimeHHMM(slot.startTime),
        endTime: formatTimeHHMM(slot.endTime),
      });
    }
  }
  return map;
}

export function hasSlotOverlap(
  a: Pick<TimeRange, 'startTime' | 'endTime'>,
  b: Pick<TimeRange, 'startTime' | 'endTime'>
): boolean {
  const aStart = parseTimeMinutes(a.startTime);
  const aEnd = parseTimeMinutes(a.endTime);
  const bStart = parseTimeMinutes(b.startTime);
  const bEnd = parseTimeMinutes(b.endTime);
  if (aStart === null || aEnd === null || bStart === null || bEnd === null) return false;
  if (aEnd <= aStart || bEnd <= bStart) return false;
  return aStart < bEnd && aEnd > bStart;
}

export function validateAvailabilitySlot(slot: AvailabilitySlot): string | null {
  if (!Number.isInteger(slot.dayOfWeek) || slot.dayOfWeek < 1 || slot.dayOfWeek > 7) {
    return 'Thứ trong tuần không hợp lệ.';
  }
  const startMin = parseTimeMinutes(slot.startTime);
  const endMin = parseTimeMinutes(slot.endTime);
  if (startMin === null || endMin === null) {
    return 'Vui lòng chọn giờ bắt đầu và kết thúc hợp lệ.';
  }
  if (endMin <= startMin) {
    return 'Giờ kết thúc phải sau giờ bắt đầu.';
  }
  if (endMin - startMin < 30) {
    return 'Mỗi khung giờ rảnh phải dài tối thiểu 30 phút.';
  }
  return null;
}

export function validateAvailabilityList(slots: AvailabilitySlot[]): string | null {
  if (slots.length > 50) {
    return 'Tối đa 50 khung giờ rảnh mỗi tuần.';
  }
  for (const slot of slots) {
    const err = validateAvailabilitySlot(slot);
    if (err) return err;
  }
  const grouped = groupSlotsByDay(slots);
  for (const weekday of WEEKDAYS) {
    const daySlots = grouped[weekday.dayOfWeek];
    for (let i = 1; i < daySlots.length; i++) {
      if (hasSlotOverlap(daySlots[i - 1], daySlots[i])) {
        return `${weekday.label} có hai khung giờ rảnh bị chồng chéo (${daySlots[i - 1].startTime}–${daySlots[i - 1].endTime} và ${daySlots[i].startTime}–${daySlots[i].endTime}).`;
      }
    }
  }
  return null;
}

export function isRangeWithinBooked(
  startTime: string,
  endTime: string,
  bookedSlots: TimeRange[]
): TimeRange | null {
  if (!bookedSlots || bookedSlots.length === 0) return null;
  for (const booked of bookedSlots) {
    if (hasSlotOverlap({ startTime, endTime }, booked)) {
      return {
        startTime: formatTimeHHMM(booked.startTime),
        endTime: formatTimeHHMM(booked.endTime),
      };
    }
  }
  return null;
}

export function pickSuggestedSlotTime(
  freeRange: TimeRange,
  preferredDurationHours: number
): { startTime: string; endTime: string; durationHours: number } {
  const startMin = parseTimeMinutes(freeRange.startTime) ?? 9 * 60;
  const maxEndMin = parseTimeMinutes(freeRange.endTime) ?? startMin + 60;
  const availMinutes = Math.max(30, maxEndMin - startMin);
  const desiredMinutes = Math.max(
    30,
    Math.round((Number.isFinite(preferredDurationHours) && preferredDurationHours > 0 ? preferredDurationHours : 1) * 60)
  );
  const chosenMinutes = Math.min(desiredMinutes, availMinutes);
  const endMin = Math.min(23 * 60 + 55, startMin + chosenMinutes);
  const toHHMM = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  const roundedHours = Math.max(0.5, Math.round(((endMin - startMin) / 60) * 2) / 2);

  return {
    startTime: toHHMM(startMin),
    endTime: toHHMM(endMin),
    durationHours: roundedHours,
  };
}
