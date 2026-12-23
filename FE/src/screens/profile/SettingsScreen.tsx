import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Spacing } from '@constants/Colors';
import { useTheme } from '@theme';
import { ProfilePage, SettingsGroup, SettingsRow } from '@components/ProfilePage';
import { showAppAlert } from '@components/AppAlertModal';
import { useAuthStore } from '@store/authStore';
import {
  initializeNotifications,
  sendTestSystemNotification,
  syncLocalReminders,
} from '../../services/pushNotifications';

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const logout = useAuthStore(state => state.logout);
  const [pushStatusLabel, setPushStatusLabel] = useState('Nhấn để bật & gửi thử thông báo hệ thống');
  const [testingPush, setTestingPush] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      initializeNotifications(false)
        .then((res) => {
          if (!mounted) return;
          if (!res.permissionGranted) {
            setPushStatusLabel('Chưa cấp quyền · Nhấn để bật nhắc hạn bài tập');
          } else if (res.mode === 'REMOTE_AND_LOCAL') {
            setPushStatusLabel('Đã bật Push + Nhắc hạn tự động · Nhấn để gửi thử');
          } else if (res.mode === 'WEB') {
            setPushStatusLabel('Đã bật thông báo trình duyệt · Nhấn để gửi thử');
          } else {
            setPushStatusLabel('Đã bật nhắc hạn trên thiết bị · Nhấn để gửi thử');
          }
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [])
  );

  const handleTestPush = async () => {
    if (testingPush) return;
    setTestingPush(true);
    try {
      const result = await sendTestSystemNotification();
      if (result.ok) {
        const synced = await syncLocalReminders();
        setPushStatusLabel(
          synced > 0
            ? `Đã bật · Đang hẹn ${synced} mốc nhắc bài tập/lịch hẹn`
            : 'Đã bật thông báo hệ thống · Nhấn để gửi thử'
        );
        showAppAlert({
          type: 'success',
          title: 'Thông báo hệ thống đã sẵn sàng',
          message:
            synced > 0
              ? `${result.message}\n\nĐã tự động đồng bộ ${synced} mốc nhắc hạn sắp tới.`
              : result.message,
        });
      } else {
        showAppAlert({
          type: 'warning',
          title: 'Chưa thể gửi thông báo',
          message: result.message,
        });
      }
    } finally {
      setTestingPush(false);
    }
  };

  const confirmLogout = () => {
    showAppAlert({
      type: 'logout',
      title: 'Đăng xuất khỏi HourLink?',
      message: 'Bạn sẽ cần đăng nhập lại để tiếp tục kết nối và nhận thông báo lịch hẹn.',
      cancelText: 'Ở lại',
      confirmText: 'Đăng xuất',
      onConfirm: async () => {
        await logout();
        router.replace('/(auth)/login');
      },
    });
  };

  return (
    <ProfilePage title="Cài đặt">
      <SettingsGroup title="Tài khoản">
        <SettingsRow
          icon="person-outline"
          title="Chỉnh sửa hồ sơ"
          subtitle="Tên, ảnh đại diện và thông tin giới thiệu"
          onPress={() => router.push('/profile/edit' as any)}
        />
        <SettingsRow
          icon="calendar-outline"
          iconColor="#059669"
          iconBackground="#ECFDF5"
          title="Lịch rảnh theo tuần"
          subtitle="Thiết lập khung giờ trống để tránh trùng lịch hẹn"
          onPress={() => router.push('/profile/availability' as any)}
        />
        <SettingsRow
          icon="lock-closed-outline"
          iconColor="#2563EB"
          iconBackground="#EFF6FF"
          title="Bảo mật"
          subtitle="Đổi mật khẩu đăng nhập"
          onPress={() => router.push('/profile/security' as any)}
        />
        <SettingsRow
          icon="ban-outline"
          iconColor="#7C3AED"
          iconBackground="#F5F3FF"
          title="Người dùng đã chặn"
          subtitle="Xem và quản lý danh sách chặn"
          onPress={() => router.push('/profile/blocked-users' as any)}
        />
      </SettingsGroup>

      <SettingsGroup title="Ứng dụng">
        <SettingsRow
          icon="notifications-outline"
          iconColor="#EA580C"
          iconBackground="#FFF7ED"
          title="Thông báo"
          subtitle="Xem thông báo và đánh dấu đã đọc"
          onPress={() => router.push('/notifications' as any)}
        />
        <SettingsRow
          icon="alarm-outline"
          iconColor="#059669"
          iconBackground="#ECFDF5"
          title="Thông báo đẩy & Nhắc hạn"
          subtitle={testingPush ? 'Đang gửi thông báo thử...' : pushStatusLabel}
          onPress={handleTestPush}
        />
        <SettingsRow
          icon="eye-off-outline"
          iconColor="#475569"
          iconBackground="#F1F5F9"
          title="Quyền riêng tư"
          subtitle="Dữ liệu công khai và kiểm soát tương tác"
          onPress={() => router.push('/profile/privacy' as any)}
        />
      </SettingsGroup>

      <SettingsGroup title="Hỗ trợ & pháp lý">
        <SettingsRow
          icon="help-circle-outline"
          title="Trợ giúp & FAQ"
          onPress={() => router.push('/profile/help' as any)}
        />
        <SettingsRow
          icon="shield-checkmark-outline"
          iconColor="#2563EB"
          iconBackground="#EFF6FF"
          title="Chính sách quyền riêng tư"
          onPress={() => router.push('/legal/privacy' as any)}
        />
        <SettingsRow
          icon="document-text-outline"
          iconColor="#475569"
          iconBackground="#F1F5F9"
          title="Điều khoản dịch vụ"
          onPress={() => router.push('/legal/terms' as any)}
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          icon="log-out-outline"
          iconBackground="#FEF2F2"
          title="Đăng xuất"
          danger
          onPress={confirmLogout}
          showChevron={false}
        />
      </SettingsGroup>

      <Text style={[styles.version, { color: colors.textMuted }]}>HourLink · Phiên bản 1.0.0</Text>
    </ProfilePage>
  );
}

const styles = StyleSheet.create({
  version: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: -Spacing.sm,
  },
});
