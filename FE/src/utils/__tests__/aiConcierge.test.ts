/// <reference types="jest" />
import {
  buildActionNavigationTarget,
  getActionCardVisual,
  parseAiActionCards,
} from '../aiConcierge';

describe('aiConcierge helpers', () => {
  it('parseAiActionCards parses valid cards, sanitizes params, filters unsafe routes, and caps at 3', () => {
    const raw = JSON.stringify([
      {
        type: 'assignment',
        label: 'Làm bài Kanji',
        subtitle: 'Quá hạn',
        route: '/assignment/a1',
      },
      {
        type: 'invalid-route',
        label: 'Unsafe',
        route: 'https://evil.example',
      },
      {
        type: 'mentor',
        label: 'Mời Trần Nhật Linh',
        subtitle: 'Tiếng Nhật N3',
        route: '/profile/send-invitation',
        params: { receiverId: 'u1', empty: '   ', badNum: 123 },
      },
      {
        type: 'wallet',
        label: 'Mở Ví',
        route: '/profile/wallet',
      },
      {
        type: 'explore',
        label: 'Extra card beyond limit',
        route: '/(tabs)/explore',
      },
    ]);

    const cards = parseAiActionCards(raw);
    expect(cards).toHaveLength(3);
    expect(cards[0]).toEqual({
      type: 'ASSIGNMENT',
      label: 'Làm bài Kanji',
      subtitle: 'Quá hạn',
      route: '/assignment/a1',
      params: undefined,
    });
    expect(cards[1]).toEqual({
      type: 'MENTOR',
      label: 'Mời Trần Nhật Linh',
      subtitle: 'Tiếng Nhật N3',
      route: '/profile/send-invitation',
      params: { receiverId: 'u1' },
    });
    expect(cards[2].route).toBe('/profile/wallet');
  });

  it('parseAiActionCards returns empty array for malformed input', () => {
    expect(parseAiActionCards('')).toEqual([]);
    expect(parseAiActionCards('{not json')).toEqual([]);
    expect(parseAiActionCards('{"label":"object"}')).toEqual([]);
    expect(parseAiActionCards('[{"label":"X","route":"//protocol-relative"}]')).toEqual([]);
  });

  it('getActionCardVisual returns icon and colors for known and unknown types', () => {
    expect(getActionCardVisual('WALLET').icon).toBe('wallet-outline');
    expect(getActionCardVisual('MENTOR').icon).toBe('person-add-outline');
    expect(getActionCardVisual('UNKNOWN').icon).toBe('arrow-forward-circle-outline');
  });

  it('buildActionNavigationTarget rejects invalid routes and preserves params', () => {
    expect(
      buildActionNavigationTarget({
        type: 'MENTOR',
        label: 'Mời',
        route: '/profile/send-invitation',
        params: { receiverId: 'u1', skillId: 's1' },
      }),
    ).toEqual({
      pathname: '/profile/send-invitation',
      params: { receiverId: 'u1', skillId: 's1' },
    });
    expect(
      buildActionNavigationTarget({
        type: 'WALLET',
        label: 'Ví',
        route: '/profile/wallet',
      }),
    ).toEqual({ pathname: '/profile/wallet' });
    expect(
      buildActionNavigationTarget({
        type: 'EXPLORE',
        label: 'Bad',
        route: 'profile/wallet',
      }),
    ).toBeNull();
  });
});
