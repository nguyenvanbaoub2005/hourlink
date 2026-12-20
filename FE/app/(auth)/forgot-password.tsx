import { useMemo } from 'react';
import { Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';

// TODO: implement ForgotPasswordScreen screen
// Quên mật khẩu — nhập email nhận OTP reset
export default function ForgotPasswordScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.text}>ForgotPassword</Text>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen, justifyContent: 'center', alignItems: 'center' },
  text: { color: colors.textPrimary, fontSize: 20, fontWeight: 'bold' },
});
