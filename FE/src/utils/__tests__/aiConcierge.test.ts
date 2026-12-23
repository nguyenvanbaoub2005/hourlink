/// <reference types="jest" />
import {
  buildActionNavigationTarget,
  clampBubblePosition,
  extractTokenText,
  getActionCardVisual,
  parseAiActionCards,
  parseAiMessageBlocks,
  parseInlineMarkdown,
  shouldShowFloatingAiBubble,
  snapBubbleToEdge,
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

  it('extractTokenText preserves leading spaces, single space, newlines, and falls back to raw text', () => {
    expect(extractTokenText(JSON.stringify({ text: ' Văn' }))).toBe(' Văn');
    expect(extractTokenText(JSON.stringify({ text: ' ' }))).toBe(' ');
    expect(extractTokenText(JSON.stringify({ text: 'dòng 1\ndòng 2' }))).toBe('dòng 1\ndòng 2');
    expect(extractTokenText('plain legacy token')).toBe('plain legacy token');
    expect(extractTokenText('{not json')).toBe('{not json');
  });

  it('parseInlineMarkdown and parseAiMessageBlocks render bold, bullets, inline code, and strip dangling **', () => {
    expect(parseInlineMarkdown('**Khả dụng:** 4 TC')).toEqual([
      { text: 'Khả dụng:', bold: true },
      { text: ' 4 TC' },
    ]);
    expect(parseInlineMarkdown('Dùng lệnh `foo` nhé')).toEqual([
      { text: 'Dùng lệnh ' },
      { text: 'foo', code: true },
      { text: ' nhé' },
    ]);
    expect(parseInlineMarkdown('**Đang stream')).toEqual([
      { text: 'Đang stream' },
    ]);

    const blocks = parseAiMessageBlocks(
      'Chào bạn!\n\n- **Tổng đã kiếm:** 6 TC\n- **Tổng đã dùng:** 2 TC\n\n### Kết luận',
    );
    expect(blocks).toEqual([
      { type: 'paragraph', segments: [{ text: 'Chào bạn!' }] },
      {
        type: 'bullet',
        segments: [
          { text: 'Tổng đã kiếm:', bold: true },
          { text: ' 6 TC' },
        ],
      },
      {
        type: 'bullet',
        segments: [
          { text: 'Tổng đã dùng:', bold: true },
          { text: ' 2 TC' },
        ],
      },
      { type: 'paragraph', segments: [{ text: 'Kết luận', bold: true }] },
    ]);
  });

  it('clampBubblePosition and snapBubbleToEdge keep chat head inside viewport and snap cleanly', () => {
    expect(clampBubblePosition(-50, 10, 400, 800, 56)).toEqual({ x: 12, y: 64 });
    expect(clampBubblePosition(999, 999, 400, 800, 56)).toEqual({ x: 332, y: 666 });

    expect(snapBubbleToEdge(100, 300, 400, 800, 56)).toEqual({ x: 12, y: 300 });
    expect(snapBubbleToEdge(260, 300, 400, 800, 56)).toEqual({ x: 332, y: 300 });
  });

  it('shouldShowFloatingAiBubble shows on normal screens and hides on auth, AI page, post, chat room, QR/OTP', () => {
    expect(shouldShowFloatingAiBubble(false, ['(tabs)', 'home'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['(auth)', 'login'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['legal', 'terms'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['profile', 'ai-assistant'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['(tabs)', 'post'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['chat', '[id]'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['appointment', 'qr'])).toBe(false);
    expect(shouldShowFloatingAiBubble(true, ['appointment', 'otp'])).toBe(false);

    expect(shouldShowFloatingAiBubble(true, ['(tabs)', 'home'])).toBe(true);
    expect(shouldShowFloatingAiBubble(true, ['(tabs)', 'explore'])).toBe(true);
    expect(shouldShowFloatingAiBubble(true, ['(tabs)', 'appointments'])).toBe(true);
    expect(shouldShowFloatingAiBubble(true, ['(tabs)', 'profile'])).toBe(true);
    expect(shouldShowFloatingAiBubble(true, ['appointment', '[id]'])).toBe(true);
    expect(shouldShowFloatingAiBubble(true, ['assignment', '[id]'])).toBe(true);
  });
});
