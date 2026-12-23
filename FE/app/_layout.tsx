import { useEffect, useMemo } from 'react';
import { AppState, Platform, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@store/authStore';
import NotificationToast from '@components/NotificationToast';
import FloatingAiBubble from '@components/FloatingAiBubble';
import { AppThemeProvider, useTheme } from '@theme';
import { NetworkProvider } from '../src/offline/NetworkContext';
import { OfflineBanner } from '../src/components/OfflineBanner';
import { AppAlertModal } from '../src/components/AppAlertModal';
import { AppErrorBoundary } from '../src/components/AppErrorBoundary';
import { installWebAlertBridge } from '../src/utils/installAlertBridge';
import { setUnauthorizedHandler } from '@api/axiosInstance';
import { notificationTarget } from '@utils/notificationNav';
import {
  configureNotificationHandler,
  extractNotificationData,
  initializeNotifications,
  syncLocalReminders,
} from '../src/services/pushNotifications';

installWebAlertBridge();
configureNotificationHandler();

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

  // Đăng ký Push Token + đồng bộ lịch nhắc cục bộ (bài tập & lịch hẹn) khi đã đăng nhập
  useEffect(() => {
    if (!isAuthenticated) return;

    let active = true;
    const sync = async () => {
      await initializeNotifications(true);
      if (active) {
        await syncLocalReminders();
      }
    };
    void sync();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void syncLocalReminders();
      }
    });

    return () => {
      active = false;
      appStateSub.remove();
    };
  }, [isAuthenticated]);

  // Mở đúng màn hình khi người dùng bấm vào thông báo đẩy / thông báo hẹn giờ hệ thống
  useEffect(() => {
    if (Platform.OS === 'web' || !isAuthenticated) return;

    const handleResponse = (response: Notifications.NotificationResponse | null | undefined) => {
      const payload = extractNotificationData(response);
      if (!payload) return;
      const target = notificationTarget(payload);
      if (!target) return;
      router.push(
        (target.params
          ? { pathname: target.pathname, params: target.params }
          : target.pathname) as any
      );
    };

    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        if (last) handleResponse(last);
      })
      .catch(() => {});

    return () => {
      sub.remove();
    };
  }, [isAuthenticated, router]);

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
    <AppErrorBoundary onResetHome={() => router.replace('/(tabs)/home')}>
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
          {/* Bong bóng chat AI nổi kiểu Messenger — cuộc trò chuyện độc lập */}
          <FloatingAiBubble />
          {/* Toast thông báo nổi — hoạt động trên tất cả màn hình */}
          <NotificationToast />
          {/* Modal thông báo tùy chỉnh hiện đại toàn app */}
          <AppAlertModal />
          {/* Thanh thông báo ngoại tuyến Offline Banner (nổi phía trên thanh tab đáy) */}
          <OfflineBanner />
        </View>
      </NavigationThemeProvider>
    </AppErrorBoundary>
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
