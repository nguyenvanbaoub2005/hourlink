import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Pressable,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { create } from 'zustand';
import { useTheme } from '../theme/ThemeContext';
import { AppAlertPortal } from './AppAlertPortal';
import Logo from './Logo';
import {
  orderAlertButtons,
  type AlertButtonOption,
  type AlertOptions,
  type AlertType,
} from '../utils/alertBridgeMapper';

export type { AlertButtonOption, AlertOptions, AlertType };

interface AlertStoreState {
  isOpen: boolean;
  options: AlertOptions;
  queue: AlertOptions[];
  showAlert: (options: AlertOptions) => void;
  hideAlert: () => void;
  clearAll: () => void;
}

const EMPTY_OPTIONS: AlertOptions = {
  title: '',
  message: '',
  confirmText: 'Đã hiểu',
};

export const useAlertStore = create<AlertStoreState>((set) => ({
  isOpen: false,
  options: EMPTY_OPTIONS,
  queue: [],
  showAlert: (options: AlertOptions) =>
    set((state) => {
      if (state.isOpen) {
        return { queue: [...state.queue, options] };
      }
      return { isOpen: true, options };
    }),
  hideAlert: () =>
    set((state) => {
      if (state.queue.length > 0) {
        const [next, ...rest] = state.queue;
        return { isOpen: true, options: next, queue: rest };
      }
      return { isOpen: false };
    }),
  clearAll: () => set({ isOpen: false, options: EMPTY_OPTIONS, queue: [] }),
}));

/**
 * Hàm toàn cục gọi hộp thoại mang nhận diện HourLink (chạy đồng nhất trên iOS, Android & Web).
 */
export const showAppAlert = (options: AlertOptions) => {
  useAlertStore.getState().showAlert(options);
};

interface AlertVisual {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  ribbon: [string, string, string];
  btnGradient: [string, string];
  ringBgLight: string;
  ringBgDark: string;
  badgeLabel: string;
  badgeColorLight: string;
  badgeColorDark: string;
}

const DESTRUCTIVE_GRADIENT: [string, string] = ['#DC2626', '#E11D48'];

const TYPE_CONFIG: Record<AlertType, AlertVisual> = {
  info: {
    icon: 'information-circle',
    ribbon: ['#047857', '#10B981', '#0D9488'],
    btnGradient: ['#059669', '#0D9488'],
    ringBgLight: 'rgba(16, 185, 129, 0.14)',
    ringBgDark: 'rgba(52, 211, 153, 0.16)',
    badgeLabel: 'THÔNG BÁO',
    badgeColorLight: '#047857',
    badgeColorDark: '#6EE7B7',
  },
  success: {
    icon: 'checkmark',
    ribbon: ['#047857', '#10B981', '#34D399'],
    btnGradient: ['#059669', '#10B981'],
    ringBgLight: 'rgba(16, 185, 129, 0.15)',
    ringBgDark: 'rgba(52, 211, 153, 0.18)',
    badgeLabel: 'THÀNH CÔNG',
    badgeColorLight: '#047857',
    badgeColorDark: '#6EE7B7',
  },
  warning: {
    icon: 'alert',
    ribbon: ['#D97706', '#F59E0B', '#FB923C'],
    btnGradient: ['#D97706', '#EA580C'],
    ringBgLight: 'rgba(245, 158, 11, 0.15)',
    ringBgDark: 'rgba(251, 191, 36, 0.18)',
    badgeLabel: 'LƯU Ý',
    badgeColorLight: '#B45309',
    badgeColorDark: '#FDE68A',
  },
  offline: {
    icon: 'cloud-offline',
    ribbon: ['#D97706', '#F59E0B', '#FBBF24'],
    btnGradient: ['#D97706', '#F59E0B'],
    ringBgLight: 'rgba(245, 158, 11, 0.16)',
    ringBgDark: 'rgba(251, 191, 36, 0.18)',
    badgeLabel: 'NGOẠI TUYẾN',
    badgeColorLight: '#B45309',
    badgeColorDark: '#FDE68A',
  },
  error: {
    icon: 'close',
    ribbon: ['#B91C1C', '#DC2626', '#F97316'],
    btnGradient: ['#DC2626', '#EF4444'],
    ringBgLight: 'rgba(239, 68, 68, 0.14)',
    ringBgDark: 'rgba(248, 113, 113, 0.18)',
    badgeLabel: 'LỖI',
    badgeColorLight: '#B91C1C',
    badgeColorDark: '#FCA5A5',
  },
  logout: {
    icon: 'log-out-outline',
    ribbon: ['#047857', '#0D9488', '#DC2626'],
    btnGradient: ['#DC2626', '#E11D48'],
    ringBgLight: 'rgba(239, 68, 68, 0.13)',
    ringBgDark: 'rgba(248, 113, 113, 0.16)',
    badgeLabel: 'TÀI KHOẢN',
    badgeColorLight: '#047857',
    badgeColorDark: '#6EE7B7',
  },
};

function resolveAlertButtons(options: AlertOptions): AlertButtonOption[] {
  if (options.buttons && options.buttons.length > 0) {
    return options.buttons;
  }
  const result: AlertButtonOption[] = [];
  if (options.cancelText) {
    result.push({
      text: options.cancelText,
      style: 'cancel',
      onPress: options.onCancel,
    });
  }
  result.push({
    text: options.confirmText || 'Đã hiểu',
    style: 'default',
    onPress: options.onConfirm,
  });
  return result;
}

export const AppAlertModal: React.FC = () => {
  const { isOpen, options, hideAlert } = useAlertStore();
  const { colors, isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const type = options.type || 'info';
  const cfg = TYPE_CONFIG[type] ?? TYPE_CONFIG.info;
  const cardWidth = Math.min(Math.max(windowWidth - 44, 280), 376);
  const buttons = useMemo(() => resolveAlertButtons(options), [options]);

  const cancelButton = useMemo(
    () => buttons.find((b) => b.style === 'cancel'),
    [buttons]
  );

  // Sắp xếp nút: 2 nút thì cancel bên trái; 3+ nút thì cancel dưới cùng
  const orderedButtons = useMemo(() => orderAlertButtons(buttons), [buttons]);

  useEffect(() => {
    if (isOpen) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 7,
          tension: 75,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    } else {
      scaleAnim.setValue(0.9);
      opacityAnim.setValue(0);
    }
  }, [isOpen, options]);

  const handlePressButton = useCallback(
    (btn: AlertButtonOption) => {
      const cb = btn.onPress;
      hideAlert();
      cb?.();
    },
    [hideAlert]
  );

  const handleBackdropDismiss = useCallback(() => {
    if (options.cancelable === false) return;
    const cancelCb = cancelButton?.onPress;
    const dismissCb = options.onDismiss;
    hideAlert();
    if (cancelCb) {
      cancelCb();
    } else if (dismissCb) {
      dismissCb();
    }
  }, [cancelButton, hideAlert, options.cancelable, options.onDismiss]);

  if (!isOpen) return null;

  const isStacked = orderedButtons.length >= 3;
  const hasMessage = Boolean(options.message && options.message.trim().length > 0);

  return (
    <AppAlertPortal visible={isOpen} onRequestClose={handleBackdropDismiss}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleBackdropDismiss}
          accessibilityLabel="Đóng hộp thoại"
        />

        <Animated.View
          style={[
            styles.card,
            {
              width: cardWidth,
              backgroundColor: isDark ? '#111827' : '#FFFFFF',
              borderColor: isDark ? '#334155' : 'rgba(15, 23, 42, 0.08)',
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          {/* Dải chuyển sắc nhận diện HourLink ở cạnh trên */}
          <LinearGradient
            colors={cfg.ribbon}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.topRibbon}
          />

          <View style={styles.body}>
            {/* Huy hiệu thương hiệu HourLink */}
            <View
              style={[
                styles.brandPill,
                {
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.25)' : '#A7F3D0',
                },
              ]}
            >
              <Logo size={16} />
              <Text
                style={[
                  styles.brandPillText,
                  { color: isDark ? cfg.badgeColorDark : cfg.badgeColorLight },
                ]}
              >
                {cfg.badgeLabel}
              </Text>
            </View>

            {/* Biểu tượng 2 vòng nổi bật */}
            <View
              style={[
                styles.iconHalo,
                { backgroundColor: isDark ? cfg.ringBgDark : cfg.ringBgLight },
              ]}
            >
              <LinearGradient
                colors={cfg.btnGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.iconCore}
              >
                <Ionicons name={cfg.icon} size={28} color="#FFFFFF" />
              </LinearGradient>
            </View>

            {/* Tiêu đề & Nội dung */}
            <Text style={[styles.title, { color: colors.onSurface }]}>{options.title}</Text>
            {hasMessage ? (
              <Text style={[styles.message, { color: colors.onSurfaceVariant }]}>
                {options.message}
              </Text>
            ) : (
              <View style={{ height: 14 }} />
            )}

            {/* Thanh nút hành động (1 nút, 2 nút ngang, hoặc 3+ nút dọc) */}
            <View style={isStacked ? styles.actionColumn : styles.actionRow}>
              {orderedButtons.map((btn, idx) => {
                const isCancel = btn.style === 'cancel';
                const isDestructive = btn.style === 'destructive';
                const isPrimarySolid =
                  !isCancel &&
                  (orderedButtons.length <= 2 ||
                    (isStacked && idx === 0));

                if (isCancel) {
                  return (
                    <TouchableOpacity
                      key={`${btn.text}-${idx}`}
                      activeOpacity={0.75}
                      onPress={() => handlePressButton(btn)}
                      style={[
                        styles.cancelBtn,
                        isStacked && styles.stackedBtn,
                        {
                          backgroundColor: isDark ? '#1F2937' : '#F1F5F9',
                          borderColor: isDark ? '#374151' : '#E2E8F0',
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.cancelBtnText, { color: colors.onSurface }]}
                      >
                        {btn.text}
                      </Text>
                    </TouchableOpacity>
                  );
                }

                if (isPrimarySolid) {
                  const gradientColors = isDestructive ? DESTRUCTIVE_GRADIENT : cfg.btnGradient;
                  return (
                    <TouchableOpacity
                      key={`${btn.text}-${idx}`}
                      activeOpacity={0.85}
                      onPress={() => handlePressButton(btn)}
                      style={[
                        styles.confirmWrap,
                        (orderedButtons.length === 1 || isStacked) && styles.confirmWrapFull,
                      ]}
                    >
                      <LinearGradient
                        colors={gradientColors}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.confirmBtn}
                      >
                        <Text numberOfLines={1} style={styles.confirmBtnText}>
                          {btn.text}
                        </Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  );
                }

                // Các nút phụ trong hộp thoại 3+ lựa chọn
                return (
                  <TouchableOpacity
                    key={`${btn.text}-${idx}`}
                    activeOpacity={0.8}
                    onPress={() => handlePressButton(btn)}
                    style={[
                      styles.secondaryActionBtn,
                      {
                        backgroundColor: isDestructive
                          ? isDark
                            ? 'rgba(239, 68, 68, 0.14)'
                            : '#FEF2F2'
                          : isDark
                            ? 'rgba(16, 185, 129, 0.14)'
                            : '#ECFDF5',
                        borderColor: isDestructive
                          ? isDark
                            ? 'rgba(248, 113, 113, 0.4)'
                            : '#FECACA'
                          : isDark
                            ? 'rgba(52, 211, 153, 0.35)'
                            : '#A7F3D0',
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.secondaryActionText,
                        {
                          color: isDestructive
                            ? isDark
                              ? '#FCA5A5'
                              : '#DC2626'
                            : isDark
                              ? '#6EE7B7'
                              : '#047857',
                        },
                      ]}
                    >
                      {btn.text}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Animated.View>
      </View>
    </AppAlertPortal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 12,
  },
  topRibbon: {
    width: '100%',
    height: 5,
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
    alignItems: 'center',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 16,
  },
  brandPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  iconHalo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconCore: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 18.5,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 22,
    paddingHorizontal: 4,
  },
  actionRow: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  actionColumn: {
    width: '100%',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  stackedBtn: {
    flex: 0,
    width: '100%',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  confirmWrap: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  confirmWrapFull: {
    flex: 0,
    width: '100%',
  },
  confirmBtn: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  secondaryActionBtn: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryActionText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
});
