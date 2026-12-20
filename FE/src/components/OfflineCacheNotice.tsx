import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import { formatCacheUpdatedAtVi } from '@utils/offlineCache';

export interface OfflineCacheNoticeProps {
  updatedAt?: number | null;
  subtitle?: string;
  onRetry?: () => void;
  retrying?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Thẻ thông báo gọn dùng khi màn hình đang hiển thị bản lưu ngoại tuyến (SQLite / localStorage),
 * hài hòa với OfflineBanner nổi phía dưới ở cả chế độ Sáng và Tối.
 */
export const OfflineCacheNotice: React.FC<OfflineCacheNoticeProps> = ({
  updatedAt,
  subtitle,
  onRetry,
  retrying = false,
  style,
}) => {
  const { isDark } = useTheme();
  const bg = isDark ? 'rgba(69, 26, 3, 0.55)' : '#FFFBEB';
  const border = isDark ? '#B45309' : '#FCD34D';
  const iconColor = isDark ? '#FBBF24' : '#D97706';
  const titleColor = isDark ? '#FDE68A' : '#92400E';
  const metaColor = isDark ? 'rgba(253, 230, 138, 0.85)' : '#B45309';
  const pillBg = isDark ? 'rgba(251, 191, 36, 0.16)' : '#FEF3C7';

  return (
    <View style={[styles.container, { backgroundColor: bg, borderColor: border }, style]}>
      <View style={[styles.iconBadge, { backgroundColor: pillBg }]}>
        <Ionicons name="cloud-offline-outline" size={18} color={iconColor} />
      </View>

      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: titleColor }]}>
          Đang xem dữ liệu lưu ngoại tuyến
        </Text>
        <Text style={[styles.meta, { color: metaColor }]}>
          {formatCacheUpdatedAtVi(updatedAt)}
        </Text>
        {!!subtitle && (
          <Text style={[styles.subtitle, { color: metaColor }]}>{subtitle}</Text>
        )}
      </View>

      {onRetry && (
        <TouchableOpacity
          onPress={onRetry}
          disabled={retrying}
          activeOpacity={0.78}
          style={[styles.retryBtn, { backgroundColor: pillBg, borderColor: border }]}
        >
          {retrying ? (
            <ActivityIndicator size="small" color={iconColor} />
          ) : (
            <Text style={[styles.retryText, { color: titleColor }]}>Thử lại</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  meta: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 1,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});

export default OfflineCacheNotice;
