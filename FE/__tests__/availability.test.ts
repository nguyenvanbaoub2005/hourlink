import {
  formatTimeHHMM,
  hasSlotOverlap,
  isRangeWithinBooked,
  pickSuggestedSlotTime,
  sortAvailabilitySlots,
  validateAvailabilityList,
  validateAvailabilitySlot,
} from '../src/utils/availability';

describe('availability utils', () => {
  test('formatTimeHHMM trims seconds cleanly', () => {
    expect(formatTimeHHMM('19:00:00')).toBe('19:00');
    expect(formatTimeHHMM('08:30')).toBe('08:30');
    expect(formatTimeHHMM(null)).toBe('');
  });

  test('sortAvailabilitySlots orders by dayOfWeek then startTime', () => {
    const sorted = sortAvailabilitySlots([
      { dayOfWeek: 5, startTime: '19:00', endTime: '21:00' },
      { dayOfWeek: 1, startTime: '20:00', endTime: '21:30' },
      { dayOfWeek: 1, startTime: '18:00', endTime: '19:30' },
    ]);
    expect(sorted.map((s) => `${s.dayOfWeek}:${s.startTime}`)).toEqual([
      '1:18:00',
      '1:20:00',
      '5:19:00',
    ]);
  });

  test('hasSlotOverlap detects overlap and allows back-to-back slots', () => {
    expect(
      hasSlotOverlap({ startTime: '14:00', endTime: '15:00' }, { startTime: '15:00', endTime: '16:00' })
    ).toBe(false);
    expect(
      hasSlotOverlap({ startTime: '14:00', endTime: '15:30' }, { startTime: '15:00', endTime: '16:00' })
    ).toBe(true);
    expect(
      hasSlotOverlap({ startTime: '14:00', endTime: '16:00' }, { startTime: '14:30', endTime: '15:00' })
    ).toBe(true);
  });

  test('validateAvailabilitySlot and validateAvailabilityList catch invalid/short/overlapping slots', () => {
    expect(validateAvailabilitySlot({ dayOfWeek: 1, startTime: '19:00', endTime: '21:00' })).toBeNull();
    expect(validateAvailabilitySlot({ dayOfWeek: 8, startTime: '19:00', endTime: '21:00' })).toMatch(/Thứ/);
    expect(validateAvailabilitySlot({ dayOfWeek: 2, startTime: '20:00', endTime: '19:00' })).toMatch(/sau/);
    expect(validateAvailabilitySlot({ dayOfWeek: 2, startTime: '19:00', endTime: '19:20' })).toMatch(/30 phút/);

    expect(
      validateAvailabilityList([
        { dayOfWeek: 2, startTime: '18:00', endTime: '20:00' },
        { dayOfWeek: 2, startTime: '19:30', endTime: '21:00' },
      ])
    ).toMatch(/chồng chéo/);

    expect(
      validateAvailabilityList([
        { dayOfWeek: 2, startTime: '18:00', endTime: '19:30' },
        { dayOfWeek: 2, startTime: '19:30', endTime: '21:00' },
      ])
    ).toBeNull();
  });

  test('isRangeWithinBooked returns conflicting range or null for back-to-back', () => {
    const booked = [
      { startTime: '14:00:00', endTime: '15:00:00' },
      { startTime: '19:00:00', endTime: '20:30:00' },
    ];
    expect(isRangeWithinBooked('15:00', '16:00', booked)).toBeNull();
    expect(isRangeWithinBooked('19:30', '20:00', booked)).toEqual({
      startTime: '19:00',
      endTime: '20:30',
    });
  });

  test('pickSuggestedSlotTime caps duration to free window length', () => {
    expect(pickSuggestedSlotTime({ startTime: '18:00:00', endTime: '21:00:00' }, 1.5)).toEqual({
      startTime: '18:00',
      endTime: '19:30',
      durationHours: 1.5,
    });
    expect(pickSuggestedSlotTime({ startTime: '18:00:00', endTime: '19:00:00' }, 2)).toEqual({
      startTime: '18:00',
      endTime: '19:00',
      durationHours: 1,
    });
  });
});
