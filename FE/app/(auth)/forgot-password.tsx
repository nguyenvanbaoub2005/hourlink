import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import AuthApi from '@api/auth';
import Logo from '@components/Logo';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import { safeGoBack } from '@utils/navigation';
import { validateEmail } from '@utils/validation';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSendOtp = async () => {
    if (submitting) return;
    const normalized = email.trim().toLowerCase();
    const emailError = validateEmail(normalized);
    if (emailError) {
      setError(emailError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response = await AuthApi.forgotPassword({ email: normalized });
      const data = response.data?.data;
      router.push({
        pathname: '/(auth)/otp' as any,
        params: {
          email: normalized,
          maskedEmail: data?.maskedEmail ?? normalized,
          cooldownSeconds: String(data?.cooldownSeconds ?? 60),
        },
      });
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        'Không thể gửi mã OTP lúc này. Vui lòng kiểm tra kết nối và thử lại.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => safeGoBack(router, '/(auth)/login')}
            accessibilityRole="button"
            accessibilityLabel="Quay lại đăng nhập"
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Quên mật khẩu</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <View style={styles.brandBlock}>
              <Logo size={48} />
            </View>

            <View style={styles.stepper}>
              <View style={[styles.stepDot, styles.stepActive]} />
              <View style={styles.stepLine} />
              <View style={styles.stepDot} />
              <View style={styles.stepLine} />
              <View style={styles.stepDot} />
            </View>
            <Text style={styles.stepLabel}>Bước 1/3 · Nhập email tài khoản</Text>

            <Text style={styles.title}>Khôi phục mật khẩu</Text>
            <Text style={styles.subtitle}>
              Nhập địa chỉ email đã đăng ký với HourLink. Chúng tôi sẽ gửi mã OTP gồm 6 chữ số để xác minh.
            </Text>

            <View style={styles.card}>
              <Text style={styles.label}>Email tài khoản</Text>
              <View style={[styles.inputWrap, error ? styles.inputError : null]}>
                <Feather name="mail" size={19} color={colors.textMuted} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="example@email.com"
                  placeholderTextColor={colors.textMuted}
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (error) setError(null);
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="send"
                  onSubmitEditing={() => void handleSendOtp()}
                />
              </View>

              {error ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={16} color={colors.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.primaryButton, submitting && styles.buttonDisabled]}
                onPress={() => void handleSendOtp()}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Gửi mã OTP</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.infoNote}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
              <Text style={styles.infoNoteText}>
                Mã OTP có hiệu lực trong 10 phút. Sau khi đặt lại mật khẩu, mọi phiên đăng nhập cũ trên thiết bị khác sẽ tự động đăng xuất.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.loginLink}
              onPress={() => {
                const anyRouter = router as any;
                try {
                  if (typeof anyRouter.dismissTo === 'function') {
                    anyRouter.dismissTo('/(auth)/login');
                    return;
                  }
                } catch {
                  // Fallback sang replace nếu không có login trong stack
                }
                router.replace('/(auth)/login' as any);
              }}
            >
              <Text style={styles.loginLinkText}>
                Đã nhớ mật khẩu?{' '}
                <Text style={styles.loginLinkBold}>Quay lại đăng nhập</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bgScreen },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    headerSpacer: { width: 40 },
    scrollContent: {
      flexGrow: 1,
      padding: Spacing.lg,
      justifyContent: 'center',
    },
    inner: {
      width: '100%',
      maxWidth: 440,
      alignSelf: 'center',
    },
    brandBlock: {
      alignItems: 'center',
      marginBottom: Spacing.md,
    },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    stepDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.border,
    },
    stepActive: {
      width: 24,
      backgroundColor: colors.primary,
    },
    stepLine: {
      width: 28,
      height: 2,
      backgroundColor: colors.border,
      marginHorizontal: 6,
    },
    stepLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    title: {
      fontSize: 26,
      fontWeight: '800',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: 8,
    },
    subtitle: {
      fontSize: 14,
      lineHeight: 21,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: Spacing.lg,
    },
    card: {
      backgroundColor: colors.surfaceCard,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    label: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 8,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceVariant,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      minHeight: 50,
    },
    inputError: {
      borderColor: colors.danger,
    },
    inputIcon: { marginRight: 10 },
    input: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      paddingVertical: 12,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 10,
      backgroundColor: isDark ? 'rgba(239,68,68,0.14)' : '#FEF2F2',
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      color: colors.danger,
      fontWeight: '500',
    },
    primaryButton: {
      backgroundColor: colors.primary,
      borderRadius: Radius.md,
      minHeight: 50,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: Spacing.lg,
    },
    buttonDisabled: { opacity: 0.65 },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '700',
    },
    infoNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginTop: Spacing.lg,
      backgroundColor: isDark ? colors.primaryContainer : '#ECFDF5',
      borderRadius: Radius.lg,
      padding: Spacing.md,
    },
    infoNoteText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 19,
      color: isDark ? colors.onPrimaryContainer : '#065F46',
    },
    loginLink: {
      marginTop: Spacing.lg,
      alignItems: 'center',
      paddingVertical: 8,
    },
    loginLinkText: {
      fontSize: 14,
      color: colors.textMuted,
    },
    loginLinkBold: {
      color: colors.primary,
      fontWeight: '700',
    },
  });
