export interface AvailabilitySlot {
  id?: string;
  dayOfWeek: number; // 1 = Thứ 2 .. 7 = Chủ nhật (ISO-8601)
  startTime: string; // HH:mm or HH:mm:ss
  endTime: string;   // HH:mm or HH:mm:ss
}

export interface TimeRange {
  startTime: string;
  endTime: string;
}

export interface DayAvailability {
  userId: string;
  date: string;
  dayOfWeek: number;
  hasConfiguredSchedule: boolean;
  configuredSlots: TimeRange[];
  bookedSlots: TimeRange[];
  availableSlots: TimeRange[];
}

export interface UpdateAvailabilityPayload {
  slots: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
  }>;
}
