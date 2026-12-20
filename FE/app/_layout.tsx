import { useEffect, useMemo } from 'react';
import { Platform, View } from 'react-native';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@store/authStore';
import NotificationToast from '@components/NotificationToast';
import { AppThemeProvider, useTheme } from '@theme';
import { NetworkProvider } from '../src/offline/NetworkContext';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { AppAlertModal } from '../src/components/AppAlertModal';
import { setUnauthorizedHandler } from '@api/axiosInstance';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60 * 5, // 5 phút
    },
  },
});

function RootNavigationContent() {
  const { colors, isDark } = useTheme();
  const { isAuthenticated, isLoading } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  // Bảo vệ toàn cục: chưa đăng nhập (hoặc vừa đăng xuất / token hết hạn) thì chỉ được ở nhóm (auth)
  // hoặc trang gốc. Chặn các màn như chat/community/appointment tiếp tục gọi API không có token.
  useEffect(() => {
    if (isLoading) return;
    const root = String(segments[0] ?? '');
    const inPublicArea = root === '' || root === '(auth)' || root === 'legal';
    if (!isAuthenticated && !inPublicArea) {
      router.replace('/(auth)/login');
    }
  }, [isAuthenticated, isLoading, segments]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.backgroundColor = colors.background;
      document.body.style.backgroundColor = colors.background;
    }
  }, [colors.background]);

  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: isDark,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.onSurface,
        border: colors.outline,
        notification: colors.danger,
      },
    };
  }, [colors, isDark]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="chat/index" />
          <Stack.Screen name="chat/[id]" />
        </Stack>
        {/* Toast thông báo nổi — hoạt động trên tất cả màn hình */}
        <NotificationToast />
        {/* Modal thông báo tùy chỉnh hiện đại toàn app */}
        <AppAlertModal />
        {/* Thanh thông báo ngoại tuyến Offline Banner (nổi phía trên thanh tab đáy) */}
        <OfflineBanner />
      </View>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const { loadStoredAuth, logout } = useAuthStore();

  useEffect(() => {
    loadStoredAuth();
    setUnauthorizedHandler(() => {
      logout();
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider>
        <AppThemeProvider>
          <RootNavigationContent />
        </AppThemeProvider>
      </NetworkProvider>
    </QueryClientProvider>
  );
}
