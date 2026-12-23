import {
  buildFollowUpInitialState,
  buildNextSessionTitle,
  computeDurationHours,
  computeEndTimeFromDuration,
  suggestFollowUpSlot,
  validateFollowUpForm,
} from '../src/utils/followUpBooking';
import type { AppointmentItem } from '../src/types/appointment';

function baseAppointment(overrides: Partial<AppointmentItem> = {}): AppointmentItem {
  return {
    id: 'apt-1',
    providerId: 'mentor-1',
    providerName: 'Nguyễn Văn Bảo',
    receiverId: 'learner-1',
    receiverName: 'Nguyễn Hữu Việt',
    skillId: 'skill-n3',
    skillName: 'JLPT N3',
    title: 'Hỗ trợ: Dạy N3',
    description: 'Ôn ngữ pháp N3',
    appointmentDate: '2026-12-20',
    startTime: '14:00:00',
    endTime: '15:30:00',
    meetingType: 'ONLINE',
    locationOrLink: 'https://meet.jit.si/HourLink-abcdef123456',
    timeCreditAmount: 1.5,
    status: 'COMPLETED',
    createdAt: '2026-12-19T00:00:00Z',
    ...overrides,
  };
}

describe('followUpBooking helpers', () => {
  test('buildNextSessionTitle handles plain, suffixed, dash-suffixed, and blank titles', () => {
    expect(buildNextSessionTitle('Hỗ trợ: Dạy N3', 2)).toBe('Hỗ trợ: Dạy N3 (Buổi 2)');
    expect(buildNextSessionTitle('Hỗ trợ: Dạy N3 (Buổi 2)', 3)).toBe('Hỗ trợ: Dạy N3 (Buổi 3)');
    expect(buildNextSessionTitle('Luyện nói - Buổi 3', 4)).toBe('Luyện nói (Buổi 4)');
    expect(buildNextSessionTitle('   ', 2)).toBe('Buổi hỗ trợ kỹ năng (Buổi 2)');
  });

  test('computeDurationHours and computeEndTimeFromDuration preserve duration and cap at 23:55', () => {
    expect(computeDurationHours('14:00:00', '15:30:00')).toBe(1.5);
    expect(computeDurationHours('09:00', '10:00')).toBe(1);
    expect(computeEndTimeFromDuration('19:00', 1.5)).toBe('20:30');
    expect(computeEndTimeFromDuration('23:00', 2)).toBe('23:55');
  });

  test('suggestFollowUpSlot picks +7 days when in future, tomorrow when source is old, or fallback when times missing', () => {
    const now = new Date(2026, 11, 20, 16, 0, 0);

    const nextWeek = suggestFollowUpSlot(
      { appointmentDate: '2026-12-20', startTime: '14:00:00', endTime: '15:00:00', timeCreditAmount: 1 },
      now
    );
    expect(nextWeek.date).toBe('2026-12-27');
    expect(nextWeek.startTime).toBe('14:00');
    expect(nextWeek.endTime).toBe('15:00');

    const oldSource = suggestFollowUpSlot(
      { appointmentDate: '2026-11-01', startTime: '19:00:00', endTime: '20:30:00', timeCreditAmount: 1.5 },
      now
    );
    expect(oldSource.date).toBe('2026-12-21');
    expect(oldSource.startTime).toBe('19:00');
    expect(oldSource.endTime).toBe('20:30');
    expect(oldSource.durationHours).toBe(1.5);

    const missingTimes = suggestFollowUpSlot(
      { appointmentDate: '2026-12-20', startTime: '', endTime: '', timeCreditAmount: 2 },
      now
    );
    expect(missingTimes.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(missingTimes.startTime).toMatch(/^\d{2}:\d{2}$/);
    expect(missingTimes.durationHours).toBe(2);
  });

  test('buildFollowUpInitialState clears Jitsi room, keeps custom Google Meet, and keeps offline address', () => {
    const now = new Date(2026, 11, 20, 16, 0, 0);

    const jitsiState = buildFollowUpInitialState(baseAppointment(), now);
    expect(jitsiState.nextSessionNumber).toBe(2);
    expect(jitsiState.title).toBe('Hỗ trợ: Dạy N3 (Buổi 2)');
    expect(jitsiState.locationOrLink).toBe('');

    const googleMeetState = buildFollowUpInitialState(
      baseAppointment({ sessionNumber: 2, locationOrLink: 'https://meet.google.com/abc-defg-hij' }),
      now
    );
    expect(googleMeetState.nextSessionNumber).toBe(3);
    expect(googleMeetState.locationOrLink).toBe('https://meet.google.com/abc-defg-hij');

    const offlineState = buildFollowUpInitialState(
      baseAppointment({ meetingType: 'OFFLINE', locationOrLink: 'Quán Highlands Nguyễn Huệ' }),
      now
    );
    expect(offlineState.meetingType).toBe('OFFLINE');
    expect(offlineState.locationOrLink).toBe('Quán Highlands Nguyễn Huệ');
  });

  test('validateFollowUpForm catches invalid inputs and accepts valid online blank link', () => {
    const now = new Date(2026, 11, 20, 16, 0, 0);
    const valid = {
      title: 'Hỗ trợ: Dạy N3 (Buổi 2)',
      appointmentDate: '2026-12-27',
      startTime: '19:00',
      endTime: '20:30',
      meetingType: 'ONLINE' as const,
      locationOrLink: '',
      timeCreditAmount: '1.5',
    };

    expect(validateFollowUpForm(valid, now)).toBeNull();
    expect(validateFollowUpForm({ ...valid, locationOrLink: 'meet.google.com/abc' }, now)).toMatch(/http/);
    expect(validateFollowUpForm({ ...valid, meetingType: 'OFFLINE', locationOrLink: '   ' }, now)).toMatch(/Offline/);
    expect(validateFollowUpForm({ ...valid, endTime: '19:00' }, now)).toMatch(/Giờ kết thúc/);
    expect(validateFollowUpForm({ ...valid, appointmentDate: '2026-12-19' }, now)).toMatch(/đã qua/);
    expect(validateFollowUpForm({ ...valid, timeCreditAmount: '0.2' }, now)).toMatch(/0\.5/);
    expect(validateFollowUpForm({ ...valid, timeCreditAmount: '25' }, now)).toMatch(/24/);
  });
});
