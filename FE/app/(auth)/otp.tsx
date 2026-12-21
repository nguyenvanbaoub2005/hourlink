import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
import { showAppAlert } from '@components/AppAlertModal';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import { safeGoBack } from '@utils/navigation';
import {
  OTP_LENGTH,
  formatCountdown,
  validateConfirmPassword,
  validateOtp,
  validatePassword,
} from '@utils/validation';

export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    email?: string;
    maskedEmail?: string;
    cooldownSeconds?: string;
  }>();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const email = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
  const maskedEmail = typeof params.maskedEmail === 'string' && params.maskedEmail.trim()
    ? params.maskedEmail.trim()
    : email;
  const initialCooldown = Number.parseInt(params.cooldownSeconds ?? '60', 10);

  const [step, setStep] = useState<'otp' | 'password' | 'done'>('otp');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [cooldown, setCooldown] = useState(
    Number.isFinite(initialCooldown) && initialCooldown >= 0 ? initialCooldown : 60
  );
  const [resending, setResending] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const otpInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (cooldown <= 0 || step !== 'otp') return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown, step]);

  const handleOtpChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setOtp(digitsOnly);
    if (error) setError(null);
  };

  const handleVerifyOtp = async () => {
    if (submitting) return;
    const otpError = validateOtp(otp);
    if (otpError) {
      setError(otpError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const response = await AuthApi.verifyOtp({ email, otp });
      const token = response.data?.data?.resetToken;
      if (!token) {
        setError('Không nhận được mã phiên đặt lại mật khẩu. Vui lòng thử lại.');
        return;
      }
      setResetToken(token);
      setStep('password');
    } catch (err: any) {
      const message =
        err?.response?.data?.message || 'Mã OTP không đúng hoặc đã hết hạn.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resending || cooldown > 0 || !email) return;
    setError(null);
    setResending(true);
    try {
      const response = await AuthApi.forgotPassword({ email });
      const nextCooldown = response.data?.data?.cooldownSeconds ?? 60;
      setOtp('');
      setCooldown(nextCooldown);
      showAppAlert({
        type: 'success',
        title: 'Đã gửi lại mã OTP',
        message: `Mã xác minh mới đã được gửi tới ${maskedEmail}.`,
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Chưa thể gửi lại mã OTP lúc này.');
    } finally {
      setResending(false);
    }
  };

  const navigateToLogin = () => {
    const target = {
      pathname: '/(auth)/login',
      params: email ? { email } : {},
    } as any;
    const anyRouter = router as any;
    try {
      if (typeof anyRouter.dismissTo === 'function') {
        anyRouter.dismissTo(target);
        return;
      }
    } catch {
      // Fallback sang replace nếu không có màn login trong stack (vd mở URL trực tiếp)
    }
    router.replace(target);
  };

  const handleResetPassword = async () => {
    if (submitting) return;
    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    const confirmError = validateConfirmPassword(newPassword, confirmPassword);
    if (confirmError) {
      setError(confirmError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await AuthApi.resetPassword({
        email,
        resetToken,
        newPassword,
      });
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
      setOtp('');
      setStep('done');
      navigateToLogin();
      showAppAlert({
        type: 'success',
        title: 'Đặt lại mật khẩu thành công',
        message:
          'Mật khẩu mới đã được cập nhật và các phiên đăng nhập cũ đã được đăng xuất. Vui lòng đăng nhập lại bằng mật khẩu mới.',
        confirmText: 'Đã hiểu',
      });
    } catch (err: any) {
      const code = err?.response?.data?.status;
      const message =
        err?.response?.data?.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.';
      if (code === 1013) {
        setStep('otp');
        setOtp('');
        setResetToken('');
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!email) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.missingWrap}>
          <Ionicons name="mail-unread-outline" size={48} color={colors.textMuted} />
          <Text style={styles.missingTitle}>Thiếu thông tin email</Text>
          <Text style={styles.missingSubtitle}>
            Vui lòng nhập lại email tài khoản để nhận mã OTP đặt lại mật khẩu.
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.replace('/(auth)/forgot-password' as any)}
          >
            <Text style={styles.primaryButtonText}>Quay lại nhập email</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() =>
              step === 'done'
                ? navigateToLogin()
                : safeGoBack(router, '/(auth)/forgot-password')
            }
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {step === 'otp'
              ? 'Xác minh OTP'
              : step === 'password'
                ? 'Tạo mật khẩu mới'
                : 'Hoàn tất'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <View style={styles.stepper}>
              <View style={[styles.stepDot, styles.stepDone]} />
              <View style={[styles.stepLine, styles.stepLineDone]} />
              <View style={[styles.stepDot, step === 'otp' ? styles.stepActive : styles.stepDone]} />
              <View style={[styles.stepLine, step !== 'otp' && styles.stepLineDone]} />
              <View
                style={[
                  styles.stepDot,
                  step === 'password' ? styles.stepActive : step === 'done' ? styles.stepDone : null,
                ]}
              />
            </View>
            <Text style={styles.stepLabel}>
              {step === 'otp'
                ? 'Bước 2/3 · Nhập mã xác minh 6 chữ số'
                : step === 'password'
                  ? 'Bước 3/3 · Đặt mật khẩu mới'
                  : 'Hoàn tất · Sẵn sàng đăng nhập'}
            </Text>

            {step === 'otp' ? (
              <>
                <Text style={styles.title}>Kiểm tra hộp thư của bạn</Text>
                <Text style={styles.subtitle}>
                  Chúng tôi đã gửi mã OTP gồm 6 chữ số tới{' '}
                  <Text style={styles.emailHighlight}>{maskedEmail}</Text>. Mã có hiệu lực trong 10 phút.
                </Text>

                <View style={styles.card}>
                  <Pressable
                    style={styles.otpContainer}
                    onPress={() => otpInputRef.current?.focus()}
                  >
                    <View style={styles.otpRow} pointerEvents="none">
                      {Array.from({ length: OTP_LENGTH }).map((_, idx) => {
                        const char = otp[idx] ?? '';
                        const isFocused = idx === otp.length && otp.length < OTP_LENGTH;
                        return (
                          <View
                            key={idx}
                            style={[
                              styles.otpCell,
                              char ? styles.otpCellFilled : null,
                              isFocused ? styles.otpCellActive : null,
                            ]}
                          >
                            <Text style={styles.otpDigit}>{char}</Text>
                          </View>
                        );
                      })}
                    </View>
                    <TextInput
                      ref={otpInputRef}
                      style={styles.hiddenOtpInput}
                      value={otp}
                      onChangeText={handleOtpChange}
                      keyboardType="number-pad"
                      maxLength={OTP_LENGTH}
                      autoFocus
                      caretHidden
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      accessibilityLabel="Mã OTP 6 chữ số"
                    />
                  </Pressable>

                  {error ? (
                    <View style={styles.errorBanner}>
                      <Ionicons name="alert-circle" size={16} color={colors.danger} />
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={[styles.primaryButton, submitting && styles.buttonDisabled]}
                    onPress={() => void handleVerifyOtp()}
                    disabled={submitting}
                    activeOpacity={0.85}
                  >
                    {submitting ? (
                      <ActivityIndicator color={colors.onPrimary} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Xác minh OTP</Text>
                    )}
                  </TouchableOpacity>

                  <View style={styles.resendRow}>
                    <Text style={styles.resendLabel}>Chưa nhận được mã?</Text>
                    <TouchableOpacity
                      disabled={cooldown > 0 || resending}
                      onPress={() => void handleResendOtp()}
                    >
                      <Text
                        style={[
                          styles.resendButtonText,
                          (cooldown > 0 || resending) && styles.resendDisabled,
                        ]}
                      >
                        {resending
                          ? 'Đang gửi...'
                          : cooldown > 0
                            ? `Gửi lại (${formatCountdown(cooldown)})`
                            : 'Gửi lại mã OTP'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            ) : step === 'password' ? (
              <>
                <Text style={styles.title}>Thiết lập mật khẩu mới</Text>
                <Text style={styles.subtitle}>
                  Mật khẩu tối thiểu 6 ký tự, không chứa khoảng trắng. Sau khi lưu, các thiết bị khác sẽ cần đăng nhập lại.
                </Text>

                <View style={styles.card}>
                  <Text style={styles.label}>Mật khẩu mới</Text>
                  <View style={styles.inputWrap}>
                    <Feather name="lock" size={18} color={colors.textMuted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Tối thiểu 6 ký tự"
                      placeholderTextColor={colors.textMuted}
                      value={newPassword}
                      onChangeText={(value) => {
                        setNewPassword(value);
                        if (error) setError(null);
                      }}
                      secureTextEntry={!showNewPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      style={styles.eyeButton}
                      onPress={() => setShowNewPassword((prev) => !prev)}
                      accessibilityRole="button"
                      accessibilityLabel={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      <Feather
                        name={showNewPassword ? 'eye' : 'eye-off'}
                        size={19}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.label, { marginTop: Spacing.md }]}>Nhập lại mật khẩu mới</Text>
                  <View style={styles.inputWrap}>
                    <Feather name="lock" size={18} color={colors.textMuted} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Xác nhận lại mật khẩu"
                      placeholderTextColor={colors.textMuted}
                      value={confirmPassword}
                      onChangeText={(value) => {
                        setConfirmPassword(value);
                        if (error) setError(null);
                      }}
                      secureTextEntry={!showConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleResetPassword()}
                    />
                    <TouchableOpacity
                      style={styles.eyeButton}
                      onPress={() => setShowConfirmPassword((prev) => !prev)}
                      accessibilityRole="button"
                      accessibilityLabel={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                    >
                      <Feather
                        name={showConfirmPassword ? 'eye' : 'eye-off'}
                        size={19}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  {error ? (
                    <View style={styles.errorBanner}>
                      <Ionicons name="alert-circle" size={16} color={colors.danger} />
                      <Text style={styles.errorText}>{error}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={[styles.primaryButton, submitting && styles.buttonDisabled]}
                    onPress={() => void handleResetPassword()}
                    disabled={submitting}
                    activeOpacity={0.85}
                  >
                    {submitting ? (
                      <ActivityIndicator color={colors.onPrimary} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Lưu mật khẩu mới</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.doneCard}>
                <View style={styles.doneIconWrap}>
                  <Ionicons name="checkmark-circle" size={56} color={colors.primary} />
                </View>
                <Text style={styles.title}>Đặt lại mật khẩu thành công</Text>
                <Text style={styles.subtitle}>
                  Mật khẩu mới đã được lưu và các phiên đăng nhập cũ đã được đăng xuất. Vui lòng đăng nhập lại bằng mật khẩu mới.
                </Text>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={navigateToLogin}
                  activeOpacity={0.85}
                >
                  <Text style={styles.primaryButtonText}>Đi tới đăng nhập</Text>
                </TouchableOpacity>
              </View>
            )}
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
    stepDone: {
      backgroundColor: colors.primary,
    },
    stepLine: {
      width: 28,
      height: 2,
      backgroundColor: colors.border,
      marginHorizontal: 6,
    },
    stepLineDone: {
      backgroundColor: colors.primary,
    },
    stepLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
      textAlign: 'center',
      marginBottom: Spacing.md,
    },
    title: {
      fontSize: 25,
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
    emailHighlight: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    card: {
      backgroundColor: colors.surfaceCard,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    otpContainer: {
      position: 'relative',
      alignItems: 'center',
      justifyContent: 'center',
    },
    otpRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      width: '100%',
      gap: 8,
    },
    otpCell: {
      flex: 1,
      aspectRatio: 0.85,
      maxWidth: 52,
      borderRadius: Radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
      alignItems: 'center',
      justifyContent: 'center',
    },
    otpCellFilled: {
      borderColor: colors.primary,
      backgroundColor: isDark ? colors.primaryContainer : '#ECFDF5',
    },
    otpCellActive: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    otpDigit: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
    },
    hiddenOtpInput: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      opacity: 0.01,
      color: 'transparent',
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
    inputIcon: { marginRight: 10 },
    input: {
      flex: 1,
      fontSize: 15,
      color: colors.textPrimary,
      paddingVertical: 12,
    },
    eyeButton: { padding: 4 },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 12,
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
      paddingHorizontal: 20,
    },
    buttonDisabled: { opacity: 0.65 },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 16,
      fontWeight: '700',
    },
    resendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: Spacing.md,
    },
    resendLabel: {
      fontSize: 13,
      color: colors.textMuted,
    },
    resendButtonText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primary,
    },
    resendDisabled: {
      color: colors.textMuted,
    },
    missingWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: Spacing.xl,
      gap: 10,
    },
    missingTitle: {
      fontSize: 20,
      fontWeight: '800',
      color: colors.textPrimary,
      marginTop: 8,
    },
    missingSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
      maxWidth: 320,
    },
    doneCard: {
      backgroundColor: colors.surfaceCard,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    doneIconWrap: {
      marginBottom: Spacing.sm,
    },
  });
