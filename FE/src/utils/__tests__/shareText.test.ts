jest.mock('react-native', () => ({
  Linking: {
    openURL: jest.fn(),
    canOpenURL: jest.fn(),
  },
  Platform: {
    OS: 'web',
  },
  Share: {
    share: jest.fn(),
  },
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(),
}));

jest.mock('@components/AppAlertModal', () => ({
  showAppAlert: jest.fn(),
}));

import { normalizeExternalUrl } from '../shareText';

describe('normalizeExternalUrl', () => {
  it('keeps valid explicit schemes unchanged', () => {
    expect(normalizeExternalUrl('https://hourlink.vn/docs')).toBe('https://hourlink.vn/docs');
    expect(normalizeExternalUrl('  http://example.com/a  ')).toBe('http://example.com/a');
    expect(normalizeExternalUrl('mailto:contact@hourlink.vn')).toBe('mailto:contact@hourlink.vn');
    expect(normalizeExternalUrl('tel:0901234567')).toBe('tel:0901234567');
  });

  it('prepends https:// for bare domains', () => {
    expect(normalizeExternalUrl('drive.google.com/file/d/123')).toBe(
      'https://drive.google.com/file/d/123'
    );
    expect(normalizeExternalUrl('meet.jit.si/hourlink-room')).toBe(
      'https://meet.jit.si/hourlink-room'
    );
  });

  it('rejects empty inputs and unsafe schemes', () => {
    expect(normalizeExternalUrl('')).toBeNull();
    expect(normalizeExternalUrl('   ')).toBeNull();
    expect(normalizeExternalUrl(null)).toBeNull();
    expect(normalizeExternalUrl(undefined)).toBeNull();
    expect(normalizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalUrl('JAVASCRIPT:alert(1)')).toBeNull();
    expect(normalizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });
});
