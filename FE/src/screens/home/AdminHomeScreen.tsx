import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Spacing, Radius } from '@constants/Colors';
import { Feather } from '@expo/vector-icons';
import { useAuthStore } from '@store/authStore';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';

export default function AdminHomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { logout } = useAuthStore();

  return (
    <View style={styles.container}>
      <Feather name="shield" size={64} color={colors.danger} style={{ marginBottom: Spacing.lg }} />
      <Text style={styles.title}>Admin Dashboard</Text>
      <Text style={styles.subtitle}>
        Vui lòng truy cập trang Web Admin (ReactJS) để thực hiện các nghiệp vụ quản trị hệ thống đầy đủ nhất.
      </Text>
      
      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </TouchableOpacity>
    </View>
  );
}

const createStyles = (colors: ColorScheme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen, padding: Spacing.xl, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', color: colors.textPrimary, marginBottom: Spacing.sm },
  subtitle: { fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: Spacing.xl },
  logoutButton: { backgroundColor: colors.primary, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderRadius: Radius.md },
  logoutText: { color: colors.onPrimary, fontSize: 16, fontWeight: 'bold' },
});
