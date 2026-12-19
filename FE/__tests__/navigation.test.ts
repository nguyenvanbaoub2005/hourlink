import {
  __resetSafeGoBackGuardForTest,
  safeGoBack,
  type SafeBackRouter,
} from '../src/utils/navigation';

describe('safeGoBack navigation helper', () => {
  beforeEach(() => {
    __resetSafeGoBackGuardForTest();
    jest.restoreAllMocks();
  });

  test('calls router.back() when router.canGoBack() returns true', () => {
    const router: SafeBackRouter = {
      canGoBack: jest.fn(() => true),
      back: jest.fn(),
      replace: jest.fn(),
    };

    safeGoBack(router, '/(tabs)/appointments' as any);

    expect(router.canGoBack).toHaveBeenCalledTimes(1);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('falls back to router.replace(fallback) when router.canGoBack() returns false', () => {
    const router: SafeBackRouter = {
      canGoBack: jest.fn(() => false),
      back: jest.fn(),
      replace: jest.fn(),
    };

    safeGoBack(router, '/(tabs)/appointments' as any);

    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/appointments');
  });

  test('defaults fallback to /(tabs)/home when omitted and canGoBack() throws', () => {
    const router: SafeBackRouter = {
      canGoBack: jest.fn(() => {
        throw new Error('Navigator not mounted');
      }),
      back: jest.fn(),
      replace: jest.fn(),
    };

    safeGoBack(router);

    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  test('ignores rapid double-tap within 350ms to prevent unhandled second GO_BACK', () => {
    let now = 1000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);

    const router: SafeBackRouter = {
      canGoBack: jest.fn(() => true),
      back: jest.fn(),
      replace: jest.fn(),
    };

    safeGoBack(router);
    now = 1150; // 150ms later -> blocked
    safeGoBack(router);
    expect(router.back).toHaveBeenCalledTimes(1);

    now = 1400; // 400ms later -> allowed again
    safeGoBack(router);
    expect(router.back).toHaveBeenCalledTimes(2);
  });
});
