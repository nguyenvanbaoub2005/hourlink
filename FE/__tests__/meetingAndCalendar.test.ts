import {
  generateHourLinkMeetUrl,
  getMeetingPlatformLabel,
  isHourLinkMeetUrl,
  isValidMeetingUrl,
} from '../src/utils/meetingRoom';
import {
  buildAppointmentCalendarEvent,
  buildAssignmentCalendarEvent,
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildIcsFilename,
  escapeIcsText,
  formatIcsUtcDate,
} from '../src/utils/calendarExport';

describe('meetingRoom helpers', () => {
  it('tạo và nhận diện đúng đường dẫn phòng HourLink Meet (Jitsi)', () => {
    const url1 = generateHourLinkMeetUrl();
    const url2 = generateHourLinkMeetUrl();
    expect(url1).toMatch(/^https:\/\/meet\.jit\.si\/HourLink-[a-z0-9]{12}$/);
    expect(url1).not.toBe(url2);
    expect(isHourLinkMeetUrl(url1)).toBe(true);
    expect(isHourLinkMeetUrl('https://meet.google.com/abc-def')).toBe(false);
    expect(isValidMeetingUrl(url1)).toBe(true);
    expect(isValidMeetingUrl('meet.google.com/abc')).toBe(false);
    expect(isValidMeetingUrl('')).toBe(false);
  });

  it('nhận diện đúng nhãn nền tảng họp trực tuyến', () => {
    expect(getMeetingPlatformLabel('https://meet.jit.si/HourLink-abcdef123456')).toBe(
      'HourLink Meet (Jitsi)'
    );
    expect(getMeetingPlatformLabel('https://meet.google.com/xyz-123')).toBe('Google Meet');
    expect(getMeetingPlatformLabel('https://us04web.zoom.us/j/123456')).toBe('Zoom');
    expect(getMeetingPlatformLabel('https://teams.microsoft.com/l/meetup')).toBe('Microsoft Teams');
    expect(getMeetingPlatformLabel('https://meet.jit.si/custom-room')).toBe('Jitsi Meet');
    expect(getMeetingPlatformLabel('https://example.com/room')).toBe('Phòng học trực tuyến');
  });
});

describe('calendarExport helpers', () => {
  it('định dạng ngày UTC và escape ký tự đặc biệt theo chuẩn RFC 5545', () => {
    const date = new Date(Date.UTC(2026, 11, 20, 7, 5, 9));
    expect(formatIcsUtcDate(date)).toBe('20261220T070509Z');
    expect(escapeIcsText('Dòng 1\nDòng 2, có; dấu \\ gạch')).toBe(
      'Dòng 1\\nDòng 2\\, có\\; dấu \\\\ gạch'
    );
  });

  it('tạo đúng URL Google Calendar và tệp .ics kèm VALARM', () => {
    const startAt = new Date(Date.UTC(2026, 11, 21, 12, 0, 0));
    const endAt = new Date(Date.UTC(2026, 11, 21, 13, 0, 0));
    const event = {
      uid: 'appointment-abc@hourlink.app',
      title: '[HourLink] Luyện nói N3',
      description: 'Kỹ năng: Tiếng Nhật N3\nHình thức: Trực tuyến',
      location: 'https://meet.jit.si/HourLink-123456abcdef',
      startAt,
      endAt,
      alarmMinutesBefore: 30,
    };

    const gUrl = buildGoogleCalendarUrl(event);
    expect(gUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(gUrl).toContain('action=TEMPLATE');
    expect(gUrl).toContain('dates=20261221T120000Z%2F20261221T130000Z');
    expect(gUrl).toContain('HourLink-123456abcdef');

    const ics = buildIcsContent(event, new Date(Date.UTC(2026, 11, 20, 0, 0, 0)));
    expect(ics).toContain('\r\n');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('UID:appointment-abc@hourlink.app');
    expect(ics).toContain('SUMMARY:[HourLink] Luyện nói N3');
    expect(ics).toContain('LOCATION:https://meet.jit.si/HourLink-123456abcdef');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('TRIGGER:-PT30M');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('chuyển đổi lịch hẹn và hạn nộp bài tập an toàn', () => {
    const aptEvent = buildAppointmentCalendarEvent({
      id: 'apt-1',
      title: 'Dạy N3',
      appointmentDate: '2026-12-22',
      startTime: '19:00:00',
      endTime: '18:30:00', // end <= start -> fallback +60m
      meetingType: 'ONLINE',
      locationOrLink: 'https://meet.jit.si/HourLink-aaa111bbb222',
      providerName: 'Mentor A',
      receiverName: 'Học viên B',
      timeCreditAmount: 1,
    });
    expect(aptEvent).not.toBeNull();
    expect(aptEvent!.endAt.getTime() - aptEvent!.startAt.getTime()).toBe(60 * 60 * 1000);
    expect(aptEvent!.title).toBe('[HourLink] Dạy N3');
    expect(buildAppointmentCalendarEvent({ id: 'bad', appointmentDate: 'invalid' })).toBeNull();

    const dueIso = '2026-12-25T10:00:00Z';
    const asgEvent = buildAssignmentCalendarEvent({
      id: 'asg-1',
      title: 'Bài đọc hiểu N3',
      skillName: 'Tiếng Nhật N3',
      mentorName: 'Mentor A',
      dueAt: dueIso,
      maxScore: 10,
      passingScore: 5,
    });
    expect(asgEvent).not.toBeNull();
    expect(asgEvent!.endAt.toISOString()).toBe('2026-12-25T10:00:00.000Z');
    expect(asgEvent!.endAt.getTime() - asgEvent!.startAt.getTime()).toBe(30 * 60 * 1000);
    expect(buildAssignmentCalendarEvent({ id: 'asg-2', title: 'No deadline', dueAt: null })).toBeNull();
  });

  it('tạo tên tệp .ics an toàn không dấu tiếng Việt', () => {
    expect(buildIcsFilename('hourlink-lich-hen', '[HourLink] Luyện nói N3 — Buổi đầu')).toBe(
      'hourlink-lich-hen-hourlink-luyen-noi-n3-buoi-dau.ics'
    );
  });
});
