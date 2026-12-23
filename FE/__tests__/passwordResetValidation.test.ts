import {
  formatCountdown,
  validateConfirmPassword,
  validateEmail,
  validateOtp,
  validatePassword,
} from '../src/utils/validation';

describe('passwordResetValidation', () => {
  test('validateOtp accepts exactly 6 digits and rejects invalid inputs', () => {
    expect(validateOtp('123456')).toBeNull();
    expect(validateOtp('000000')).toBeNull();
    expect(validateOtp('')).toBe('Vui lòng nhập mã OTP');
    expect(validateOtp('12345')).toBe('Mã OTP phải gồm đúng 6 chữ số');
    expect(validateOtp('12ab56')).toBe('Mã OTP phải gồm đúng 6 chữ số');
    expect(validateOtp('1234567')).toBe('Mã OTP phải gồm đúng 6 chữ số');
  });

  test('formatCountdown renders mm:ss safely', () => {
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(60)).toBe('01:00');
    expect(formatCountdown(9)).toBe('00:09');
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-5)).toBe('00:00');
  });

  test('email and new password validators work for reset flow', () => {
    expect(validateEmail('viet@hourlink.vn')).toBeNull();
    expect(validateEmail('invalid-email')).not.toBeNull();
    expect(validatePassword('NewPass1')).toBeNull();
    expect(validatePassword('123')).not.toBeNull();
    expect(validatePassword('bad pass')).not.toBeNull();
    expect(validateConfirmPassword('NewPass1', 'NewPass1')).toBeNull();
    expect(validateConfirmPassword('NewPass1', 'NewPass2')).not.toBeNull();
  });
});
