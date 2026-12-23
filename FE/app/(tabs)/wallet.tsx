import { Redirect } from 'expo-router';

/**
 * Chuyển hướng tương thích ngược tới route Stack `/profile/wallet`
 * (tránh việc `href: null` trên tab gây bật ngược về `/(tabs)/home`).
 */
export default function LegacyWalletTabRedirect() {
  return <Redirect href="/profile/wallet" />;
}
