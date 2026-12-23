import {
  computeBarHeightPercent,
  computeDeltaMeta,
  formatHoursVi,
  formatPercentVi,
  formatShortDateVi,
  getSkillProgressPercent,
  getTrendBarColor,
  truncateLabel,
} from '../src/utils/learningAnalytics';

describe('learningAnalytics helpers', () => {
  it('định dạng phần trăm chính xác và an toàn với null/NaN', () => {
    expect(formatPercentVi(null)).toBe('—');
    expect(formatPercentVi(undefined)).toBe('—');
    expect(formatPercentVi(Number.NaN)).toBe('—');
    expect(formatPercentVi(80)).toBe('80%');
    expect(formatPercentVi(66.66)).toBe('66.7%');
  });

  it('định dạng thời gian phản hồi chấm bài (phút / giờ / ngày)', () => {
    expect(formatHoursVi(null)).toBe('—');
    expect(formatHoursVi(-1)).toBe('—');
    expect(formatHoursVi(0.5)).toBe('30 phút');
    expect(formatHoursVi(6)).toBe('6 giờ');
    expect(formatHoursVi(9.5)).toBe('9.5 giờ');
    expect(formatHoursVi(48)).toBe('2 ngày');
    expect(formatHoursVi(60)).toBe('2.5 ngày');
  });

  it('tính chiều cao cột biểu đồ thang 10 và màu theo trạng thái', () => {
    expect(computeBarHeightPercent(null)).toBe(0);
    expect(computeBarHeightPercent(0, 10)).toBe(10);
    expect(computeBarHeightPercent(7.5)).toBe(75);
    expect(computeBarHeightPercent(12)).toBe(100);

    expect(getTrendBarColor(4.0, 'FAILED')).toBe('#DC2626');
    expect(getTrendBarColor(4.5, 'NEEDS_REVISION')).toBe('#D97706');
    expect(getTrendBarColor(9.2, 'PASSED')).toBe('#059669');
    expect(getTrendBarColor(8.0, 'PASSED')).toBe('#16A34A');
    expect(getTrendBarColor(7.0, 'PASSED')).toBe('#2563EB');
    expect(getTrendBarColor(5.5, 'PASSED')).toBe('#0284C7');
  });

  it('hiển thị nhãn chênh lệch điểm giữa 2 bài gần nhất', () => {
    expect(computeDeltaMeta(null).direction).toBe('none');
    expect(computeDeltaMeta(1.25)).toMatchObject({ direction: 'up', text: '+1.25 so với bài trước' });
    expect(computeDeltaMeta(-0.5)).toMatchObject({ direction: 'down', text: '-0.5 so với bài trước' });
    expect(computeDeltaMeta(0)).toMatchObject({ direction: 'flat', text: 'Giữ vững phong độ' });
  });

  it('tính tiến độ kỹ năng, ngày ngắn và cắt gọn nhãn', () => {
    expect(getSkillProgressPercent(0, 0)).toBe(0);
    expect(getSkillProgressPercent(2, 4)).toBe(50);
    expect(getSkillProgressPercent(5, 3)).toBe(100);

    expect(formatShortDateVi(null)).toBe('—');
    expect(formatShortDateVi('invalid')).toBe('—');
    expect(formatShortDateVi('2026-12-05T10:00:00Z')).toMatch(/^\d{2}\/\d{2}$/);

    expect(truncateLabel('Ngắn', 10)).toBe('Ngắn');
    const shortened = truncateLabel('Đây là một tiêu đề bài tập rất dài', 12);
    expect(shortened).toBe('Đây là một…');
    expect(shortened.length).toBeLessThanOrEqual(12);
    expect(shortened.endsWith('…')).toBe(true);
  });
});
