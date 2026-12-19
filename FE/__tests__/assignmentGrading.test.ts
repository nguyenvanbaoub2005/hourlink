import {
  balanceBaremToTen,
  formatScore,
  getGradeMeta,
  normalizeToTen,
  parseDecimalInput,
  sumBaremScores,
} from '../src/utils/assignmentGrading';
import { notificationTarget } from '../src/utils/notificationNav';

describe('assignmentGrading utilities', () => {
  test('parseDecimalInput handles dot, comma, and rejects invalid/3-decimal strings', () => {
    expect(parseDecimalInput('7.75')).toBe(7.75);
    expect(parseDecimalInput('7,75')).toBe(7.75);
    expect(parseDecimalInput('10')).toBe(10);
    expect(parseDecimalInput('0')).toBe(0);
    expect(parseDecimalInput('  8,5 ')).toBe(8.5);
    expect(parseDecimalInput('7.333')).toBeNull();
    expect(parseDecimalInput('-1')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('')).toBeNull();
  });

  test('normalizeToTen converts arbitrary scales cleanly to 10-point scale', () => {
    expect(normalizeToTen(31, 40)).toBe(7.75);
    expect(normalizeToTen(17, 20)).toBe(8.5);
    expect(normalizeToTen(8.25, 10)).toBe(8.25);
    expect(normalizeToTen(100, 100)).toBe(10);
    expect(normalizeToTen(0, 40)).toBe(0);
  });

  test('sumBaremScores avoids JS floating-point drift', () => {
    expect(sumBaremScores([0.1, 0.2])).toBe(0.3);
    expect(sumBaremScores([2.25, 3.75, 2.5])).toBe(8.5);
    expect(sumBaremScores([4, 2.5, 1.5, 2])).toBe(10);
  });

  test('balanceBaremToTen sums strictly to 10 for 1..6 items', () => {
    for (let n = 1; n <= 6; n++) {
      const parts = balanceBaremToTen(n);
      expect(parts).toHaveLength(n);
      expect(sumBaremScores(parts)).toBe(10);
    }
  });

  test('getGradeMeta classifies according to Vietnamese 10-point scale and custom passingScore', () => {
    expect(getGradeMeta(9.5, 5).label).toBe('Xuất sắc');
    expect(getGradeMeta(8.25, 5).label).toBe('Giỏi');
    expect(getGradeMeta(7.0, 5).label).toBe('Khá');
    expect(getGradeMeta(5.5, 5).label).toBe('Đạt');
    expect(getGradeMeta(4.75, 5, false).label).toBe('Cần làm lại');
    expect(getGradeMeta(4.75, 5, true).label).toBe('Chưa đạt');

    // Custom passingScore = 7.0: 6.5 phải bị tính chưa đạt
    const strict = getGradeMeta(6.5, 7, false);
    expect(strict.passed).toBe(false);
    expect(strict.label).toBe('Cần làm lại');
  });

  test('formatScore trims trailing zeros cleanly', () => {
    expect(formatScore(8.0)).toBe('8');
    expect(formatScore(7.75)).toBe('7.75');
    expect(formatScore(null)).toBe('—');
  });

  test('notificationTarget routes ASSIGNMENT_* notifications directly to assignment detail', () => {
    expect(notificationTarget({ type: 'ASSIGNMENT_ASSIGNED', referenceId: 'abc-123' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'abc-123' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_SUBMITTED', referenceId: 'xyz-9' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'xyz-9' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_GRADED' })).toEqual({
      pathname: '/profile/assignments',
    });
  });
});
