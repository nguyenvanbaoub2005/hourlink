import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Props {
  children: React.ReactNode;
  onResetHome?: () => void;
}

interface State {
  hasError: boolean;
}

/**
 * Ranh giới bắt lỗi render toàn cục cho ứng dụng di động/web HourLink.
 * Dùng console.warn thay vì console.error để tránh bật lặp overlay đỏ trong Expo Dev.
 */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.warn('[AppErrorBoundary] Đã chặn lỗi render:', error?.message || error, info?.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false });
    this.props.onResetHome?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="alert-circle-outline" size={38} color="#DC2626" />
          </View>
          <Text style={styles.title}>Ứng dụng gặp sự cố tạm thời</Text>
          <Text style={styles.message}>
            Đã xảy ra lỗi hiển thị không mong muốn. Bạn có thể thử lại hoặc quay về Trang chủ để tiếp tục sử dụng.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={this.handleRetry} activeOpacity={0.85}>
            <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Thử lại</Text>
          </TouchableOpacity>
          {this.props.onResetHome ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={this.handleGoHome} activeOpacity={0.8}>
              <Ionicons name="home-outline" size={18} color="#0F766E" />
              <Text style={styles.secondaryBtnText}>Về Trang chủ</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 6,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 22,
  },
  primaryBtn: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    backgroundColor: '#0D9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    height: 44,
    borderRadius: 14,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryBtnText: {
    color: '#0F766E',
    fontSize: 14.5,
    fontWeight: '700',
  },
});

export default AppErrorBoundary;
