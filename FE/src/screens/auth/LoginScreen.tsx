import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts, Spacing, Radius } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AuthApi from '@api/auth';
import { useAuthStore } from '@store/authStore';
import Logo from '@components/Logo';
import { showAppAlert } from '@components/AppAlertModal';
import UserApi from '@api/user';
import { secureStorage } from '@utils/secureStorage';
import { TOKEN_KEY, REFRESH_KEY } from '@api/axiosInstance';
import { signInWithFirebaseOAuth } from '@lib/firebase';
export default function LoginScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email.trim() : '');
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (typeof params.email === 'string' && params.email.trim()) {
      setEmail(params.email.trim());
      setPassword('');
    }
  }, [params.email]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [socialModalProvider, setSocialModalProvider] = useState<'google' | 'apple' | null>(null);
  const [socialEmail, setSocialEmail] = useState('');
  const [socialName, setSocialName] = useState('');
  const setAuth = useAuthStore(state => state.setAuth);

  const openSocialLogin = (provider: 'google' | 'apple') => {
    setSocialModalProvider(provider);
    setSocialEmail(
      email.trim() ||
        (provider === 'google' ? 'baobeo.google@hourlink.vn' : 'baobeo.apple@privaterelay.appleid.com'),
    );
    setSocialName('Nguyễn Văn Bảo');
  };

  const confirmSocialLogin = async () => {
    if (!socialModalProvider || loading) return;
    const cleanEmail = socialEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showAppAlert({ type: 'warning', title: 'Lỗi', message: 'Vui lòng nhập email tài khoản hợp lệ' });
      return;
    }

    try {
      setLoading(true);
      const oauth = await signInWithFirebaseOAuth(socialModalProvider, {
        email: cleanEmail,
        fullName: socialName.trim() || 'Người dùng HourLink',
      });
      const response = await AuthApi.socialLogin({
        provider: socialModalProvider,
        idToken: oauth.idToken,
        email: oauth.email,
        fullName: oauth.fullName,
        avatarUrl: oauth.avatarUrl,
      });

      const { token, refreshToken } = response.data.data;
      await secureStorage.setItemAsync(TOKEN_KEY, token);
      await secureStorage.setItemAsync(REFRESH_KEY, refreshToken);

      const userRes = await UserApi.getMyProfile();
      await setAuth(userRes.data.data, token, refreshToken);
      setSocialModalProvider(null);
      router.replace('/(tabs)/home');
    } catch (error: any) {
      showAppAlert({
        type: 'error',
        title: 'Đăng nhập Firebase BaaS thất bại',
        message: error?.response?.data?.message || 'Không thể kết nối máy chủ, vui lòng thử lại',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (loading) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      showAppAlert({ type: 'warning', title: 'Thiếu thông tin', message: 'Vui lòng nhập email và mật khẩu' });
      return;
    }
    // BE hiện chỉ hỗ trợ đăng nhập bằng email (LoginRequest validate @Email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showAppAlert({ type: 'warning', title: 'Email chưa hợp lệ', message: 'Email không đúng định dạng' });
      return;
    }

    try {
      setLoading(true);
      const response = await AuthApi.login({ email: cleanEmail, password });

      const { token, refreshToken } = response.data.data;

      // Lưu tạm token để axiosInstance lấy ra dùng cho request getMyProfile
      await secureStorage.setItemAsync(TOKEN_KEY, token);
      await secureStorage.setItemAsync(REFRESH_KEY, refreshToken);

      // Fetch hồ sơ thật từ BE
      const userRes = await UserApi.getMyProfile();

      // Lưu đầy đủ state (user, token) vào store
      await setAuth(userRes.data.data, token, refreshToken);

      router.replace('/(tabs)/home');
    } catch (error: any) {
      showAppAlert({
        type: 'error',
        title: 'Đăng nhập thất bại',
        message: error?.response?.data?.message || error?.message || 'Không thể kết nối máy chủ, vui lòng thử lại',
      });
    } finally {
      setLoading(false);
    }
  };

  const navigateRegister = () => {
    router.push('/(auth)/register');
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          <View style={styles.header}>
            <Logo size={36} style={{ marginRight: 8 }} />
            <Text style={styles.brandName}>HourLink</Text>
          </View>

          <View style={styles.titleContainer}>
            <Text style={styles.title}>Chào mừng trở lại</Text>
            <Text style={styles.subtitle}>Đăng nhập để tiếp tục kết nối cộng đồng</Text>
          </View>

          <View style={styles.formContainer}>
            {/* BE chưa hỗ trợ đăng nhập bằng SĐT — chỉ hiện Email */}
            <Text style={styles.label}>Email</Text>
            <View style={styles.inputContainer}>
              <Feather name="mail" size={20} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="example@email.com"
                placeholderTextColor={colors.textMuted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <Text style={[styles.label, { marginTop: Spacing.md }]}>Mật khẩu</Text>
            <View style={styles.inputContainer}>
              <Feather name="lock" size={20} color={colors.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Nhập mật khẩu"
                placeholderTextColor={colors.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeIcon}>
                <Feather name={showPassword ? "eye" : "eye-off"} size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.forgotPassword}
              onPress={() =>
                router.push({
                  pathname: '/(auth)/forgot-password' as any,
                  params: email.trim() ? { email: email.trim() } : {},
                })
              }
            >
              <Text style={styles.forgotPasswordText}>Quên mật khẩu?</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.loginButton, loading && { opacity: 0.7 }]} 
              onPress={handleLogin}
              disabled={loading}
            >
              <Text style={styles.loginButtonText}>{loading ? 'Đang xử lý...' : 'Đăng nhập'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>hoặc</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.socialContainer}>
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => openSocialLogin('google')}
              disabled={loading}
            >
              <Ionicons name="logo-google" size={20} color="#DB4437" />
              <Text style={styles.socialButtonText}>Tiếp tục với Google (Firebase Auth)</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.socialButton}
              onPress={() => openSocialLogin('apple')}
              disabled={loading}
            >
              <Ionicons name="logo-apple" size={22} color={colors.textPrimary} />
              <Text style={styles.socialButtonText}>Tiếp tục với Apple ID (Firebase Auth)</Text>
            </TouchableOpacity>
          </View>

          <Modal
            visible={socialModalProvider !== null}
            transparent
            animationType="fade"
            onRequestClose={() => setSocialModalProvider(null)}
          >
            <View style={styles.modalBackdrop}>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Ionicons
                    name={socialModalProvider === 'google' ? 'logo-google' : 'logo-apple'}
                    size={24}
                    color={socialModalProvider === 'google' ? '#DB4437' : colors.textPrimary}
                  />
                  <Text style={styles.modalTitle}>
                    {socialModalProvider === 'google'
                      ? 'Đăng nhập Google · Firebase BaaS'
                      : 'Đăng nhập Apple · Firebase BaaS'}
                  </Text>
                </View>
                <Text style={styles.modalDesc}>
                  Xác thực qua Firebase Authentication và tự động khởi tạo ví Time Credit (5.0 giờ) nếu là tài khoản mới.
                </Text>

                <Text style={styles.label}>Email tài khoản</Text>
                <View style={styles.inputContainer}>
                  <Feather name="mail" size={18} color={colors.textMuted} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={socialEmail}
                    onChangeText={setSocialEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="you@gmail.com"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <Text style={[styles.label, { marginTop: Spacing.md }]}>Tên hiển thị</Text>
                <View style={styles.inputContainer}>
                  <Feather name="user" size={18} color={colors.textMuted} style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    value={socialName}
                    onChangeText={setSocialName}
                    placeholder="Nguyễn Văn A"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalCancelBtn]}
                    onPress={() => setSocialModalProvider(null)}
                  >
                    <Text style={styles.modalCancelText}>Huỷ</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modalBtn, styles.modalConfirmBtn]}
                    onPress={confirmSocialLogin}
                    disabled={loading}
                  >
                    <Text style={styles.loginButtonText}>
                      {loading ? 'Đang xác thực...' : 'Tiếp tục'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          <View style={styles.registerContainer}>
            <Text style={styles.registerText}>Chưa có tài khoản? </Text>
            <TouchableOpacity onPress={navigateRegister}>
              <Text style={styles.registerLink}>Đăng ký ngay</Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgScreen,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoBadge: {
    width: 36,
    height: 36,
    backgroundColor: colors.primary,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.sm,
  },
  logoText: {
    color: colors.onPrimary,
    fontSize: 20,
    fontWeight: 'bold',
    fontFamily: Fonts.bold,
  },
  brandName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  titleContainer: {
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.textPrimary,
    fontFamily: Fonts.bold,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: 15,
    color: colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  formContainer: {
    marginBottom: Spacing.xl,
  },
  label: {
    fontSize: 14,
    color: colors.textPrimary,
    fontFamily: Fonts.medium,
    marginBottom: Spacing.sm,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Radius.md,
    height: 52,
    backgroundColor: isDark ? colors.surfaceContainer : colors.surfaceCard,
  },
  inputIcon: {
    paddingHorizontal: Spacing.md,
  },
  input: {
    flex: 1,
    height: '100%',
    color: colors.textPrimary,
    fontFamily: Fonts.regular,
    fontSize: 15,
  },
  eyeIcon: {
    paddingHorizontal: Spacing.md,
    height: '100%',
    justifyContent: 'center',
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  forgotPasswordText: {
    color: colors.secondary,
    fontSize: 14,
    fontFamily: Fonts.medium,
  },
  loginButton: {
    backgroundColor: colors.primary,
    height: 52,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: 'bold',
    fontFamily: Fonts.bold,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    marginHorizontal: Spacing.md,
    color: colors.textMuted,
    fontSize: 14,
  },
  socialContainer: {
    marginBottom: Spacing.xl,
  },
  socialButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Radius.md,
    marginBottom: Spacing.md,
    backgroundColor: colors.surfaceCard,
  },
  socialButtonText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: Fonts.medium,
    marginLeft: Spacing.md,
    fontWeight: '600',
  },
  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  registerText: {
    color: colors.textSecondary,
    fontSize: 15,
  },
  registerLink: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    borderWidth: isDark ? 1 : 0,
    borderColor: colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    marginLeft: Spacing.sm,
  },
  modalDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
    marginBottom: Spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: Spacing.lg,
    gap: 10,
  },
  modalBtn: {
    height: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCancelBtn: {
    backgroundColor: isDark ? colors.surfaceContainer : colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCancelText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    backgroundColor: colors.primary,
  },
});
