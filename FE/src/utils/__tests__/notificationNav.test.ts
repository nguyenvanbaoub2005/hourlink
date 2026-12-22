import { notificationTarget } from '../notificationNav';

describe('notificationTarget routing', () => {
  it('routes NEW_RATING notifications to /profile/reputation', () => {
    expect(notificationTarget({ type: 'NEW_RATING', referenceId: 'apt-1' })).toEqual({
      pathname: '/profile/reputation',
    });
  });

  it('routes SYSTEM_BROADCAST notifications to /notifications', () => {
    expect(notificationTarget({ type: 'SYSTEM_BROADCAST', referenceId: 'bc-1' })).toEqual({
      pathname: '/notifications',
    });
  });
});
