import { planLocalReminders, HOURLINK_REMINDER_PREFIX } from '@utils/reminderPlanner';
import { notificationTarget } from '@utils/notificationNav';

describe('planLocalReminders', () => {
  const NOW = Date.parse('2026-12-20T08:00:00.000Z');
  const HOUR = 3_600_000;

  it('đặt đủ 2 mốc 24h và 2h cho bài tập ASSIGNED / NEEDS_REVISION còn hơn 24h', () => {
    const dueIso = new Date(NOW + 30 * HOUR).toISOString();
    const planned = planLocalReminders(
      [
        { id: 'asgn-1', title: 'Bài nghe N3', status: 'ASSIGNED', dueAt: dueIso },
        { id: 'asgn-2', title: 'Đã nộp rồi', status: 'SUBMITTED', dueAt: dueIso },
        { id: 'asgn-3', title: 'Đã đạt', status: 'PASSED', dueAt: dueIso },
        { id: 'asgn-4', title: 'Không có hạn', status: 'ASSIGNED', dueAt: null },
      ],
      [],
      NOW
    );

    expect(planned).toHaveLength(2);
    expect(planned[0].identifier).toBe(`${HOURLINK_REMINDER_PREFIX}asgn-24h-asgn-1`);
    expect(planned[0].triggerAtMs).toBe(NOW + 6 * HOUR);
    expect(planned[0].data).toEqual({ type: 'ASSIGNMENT_DUE_SOON', referenceId: 'asgn-1' });

    expect(planned[1].identifier).toBe(`${HOURLINK_REMINDER_PREFIX}asgn-2h-asgn-1`);
    expect(planned[1].triggerAtMs).toBe(NOW + 28 * HOUR);
  });

  it('chỉ đặt mốc 2h khi bài tập còn dưới 24h nhưng lớn hơn 2h', () => {
    const dueIso = new Date(NOW + 10 * HOUR).toISOString();
    const planned = planLocalReminders(
      [{ id: 'asgn-rev', title: 'Làm lại đọc hiểu', status: 'NEEDS_REVISION', dueAt: dueIso }],
      [],
      NOW
    );

    expect(planned).toHaveLength(1);
    expect(planned[0].identifier).toBe(`${HOURLINK_REMINDER_PREFIX}asgn-2h-asgn-rev`);
    expect(planned[0].triggerAtMs).toBe(NOW + 8 * HOUR);
  });

  it('đặt mốc nhắc trước 30 phút cho lịch hẹn CONFIRMED/UPCOMING và sắp xếp theo thời gian', () => {
    const futureDate = new Date(NOW + 5 * HOUR);
    const pad = (n: number) => String(n).padStart(2, '0');
    const localDate = `${futureDate.getFullYear()}-${pad(futureDate.getMonth() + 1)}-${pad(futureDate.getDate())}`;
    const localTime = `${pad(futureDate.getHours())}:${pad(futureDate.getMinutes())}:00`;

    const planned = planLocalReminders(
      [{ id: 'asgn-soon', title: 'Bài tập sớm', status: 'ASSIGNED', dueAt: new Date(NOW + 4 * HOUR).toISOString() }],
      [
        { id: 'apt-1', title: 'Luyện nói N3', status: 'CONFIRMED', appointmentDate: localDate, startTime: localTime },
        { id: 'apt-2', title: 'Đã hủy', status: 'CANCELLED', appointmentDate: localDate, startTime: localTime },
      ],
      NOW
    );

    expect(planned).toHaveLength(2);
    // Mốc bài tập (NOW + 2h) phải đứng trước mốc lịch hẹn (NOW + 4h30)
    expect(planned[0].data.referenceId).toBe('asgn-soon');
    expect(planned[1].identifier).toBe(`${HOURLINK_REMINDER_PREFIX}apt-30m-apt-1`);
    expect(planned[1].data).toEqual({ type: 'APPOINTMENT_REMINDER', referenceId: 'apt-1' });
  });

  it('giới hạn tối đa 30 mốc nhắc gần nhất để an toàn với giới hạn iOS', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      id: `asgn-${i}`,
      title: `Bài tập ${i}`,
      status: 'ASSIGNED',
      dueAt: new Date(NOW + (30 + i) * HOUR).toISOString(),
    }));

    const planned = planLocalReminders(many, [], NOW);
    expect(planned).toHaveLength(30);
    for (let i = 1; i < planned.length; i++) {
      expect(planned[i].triggerAtMs).toBeGreaterThanOrEqual(planned[i - 1].triggerAtMs);
    }
  });
});

describe('notificationTarget cho nhắc hạn bài tập', () => {
  it('điều hướng ASSIGNMENT_DUE_SOON và ASSIGNMENT_OVERDUE tới chi tiết bài tập', () => {
    expect(notificationTarget({ type: 'ASSIGNMENT_DUE_SOON', referenceId: 'a-123' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'a-123' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_OVERDUE', referenceId: 'a-456' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'a-456' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_DUE_SOON' })).toEqual({
      pathname: '/profile/assignments',
    });
  });
});
