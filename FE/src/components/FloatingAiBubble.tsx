import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSegments } from 'expo-router';
import AiChatPanel, {
  createInitialGreetingMessage,
  type AiChatUiMessage,
} from '@components/AiChatPanel';
import { useAuthStore } from '@store/authStore';
import { useTheme } from '@theme';
import {
  clampBubblePosition,
  shouldShowFloatingAiBubble,
  snapBubbleToEdge,
} from '@utils/aiConcierge';

const BUBBLE_SIZE = 56;

/**
 * Bong bóng chat AI nổi kiểu Messenger:
 * - Kéo thả tự do khắp màn hình và tự hít vào mép trái/phải khi thả tay.
 * - Bấm để mở cửa sổ trò chuyện nổi độc lập ngay trên màn hình hiện tại
 *   (KHÔNG điều hướng sang /profile/ai-assistant, có lịch sử chat riêng).
 */
export default function FloatingAiBubble() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const segments = useSegments();
  const { width, height } = useWindowDimensions();
  const { colors, isDark } = useTheme();

  const [expanded, setExpanded] = useState(false);
  const [messages, setMessages] = useState<AiChatUiMessage[]>(() => [createInitialGreetingMessage()]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const initialPos = clampBubblePosition(
    width - BUBBLE_SIZE - 12,
    Math.max(64, height - BUBBLE_SIZE - 86),
    width,
    height,
    BUBBLE_SIZE,
  );
  const pan = useRef(new Animated.ValueXY(initialPos)).current;
  const posRef = useRef(initialPos);
  const dragStartRef = useRef(initialPos);
  const sizeRef = useRef({ width, height });

  useEffect(() => {
    sizeRef.current = { width, height };
    const clamped = clampBubblePosition(posRef.current.x, posRef.current.y, width, height, BUBBLE_SIZE);
    posRef.current = clamped;
    pan.setValue(clamped);
  }, [width, height, pan]);

  // Xóa lịch sử bong bóng khi đăng xuất để bảo mật giữa các tài khoản
  useEffect(() => {
    if (!isAuthenticated) {
      abortRef.current?.abort();
      setStreaming(false);
      setExpanded(false);
      setMessages([createInitialGreetingMessage()]);
    }
  }, [isAuthenticated]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        pan.stopAnimation((val) => {
          posRef.current = { x: val.x, y: val.y };
          dragStartRef.current = { x: val.x, y: val.y };
        });
        dragStartRef.current = { ...posRef.current };
      },
      onPanResponderMove: (_, gestureState) => {
        const { width: w, height: h } = sizeRef.current;
        const next = clampBubblePosition(
          dragStartRef.current.x + gestureState.dx,
          dragStartRef.current.y + gestureState.dy,
          w,
          h,
          BUBBLE_SIZE,
        );
        posRef.current = next;
        pan.setValue(next);
      },
      onPanResponderRelease: (_, gestureState) => {
        const moved = Math.hypot(gestureState.dx, gestureState.dy);
        if (moved <= 6) {
          setExpanded(true);
          return;
        }
        const { width: w, height: h } = sizeRef.current;
        const snapped = snapBubbleToEdge(posRef.current.x, posRef.current.y, w, h, BUBBLE_SIZE);
        posRef.current = snapped;
        Animated.spring(pan, {
          toValue: snapped,
          useNativeDriver: false,
          tension: 85,
          friction: 9,
        }).start();
      },
      onPanResponderTerminate: () => {
        const { width: w, height: h } = sizeRef.current;
        const snapped = snapBubbleToEdge(posRef.current.x, posRef.current.y, w, h, BUBBLE_SIZE);
        posRef.current = snapped;
        Animated.spring(pan, {
          toValue: snapped,
          useNativeDriver: false,
          tension: 85,
          friction: 9,
        }).start();
      },
    }),
  ).current;

  const resetChat = useCallback(() => {
    if (streaming) return;
    setMessages([createInitialGreetingMessage()]);
  }, [streaming]);

  const visible = shouldShowFloatingAiBubble(isAuthenticated, segments as readonly string[]);
  if (!visible) {
    return null;
  }

  const isWide = width >= 520;
  const popupWidth = 390;
  const popupHeight = Math.min(580, Math.max(360, height - 96));

  return (
    <View style={styles.layer} pointerEvents="box-none">
      {expanded && (
        <View style={styles.overlay} pointerEvents="auto">
          <Pressable
            style={styles.backdrop}
            onPress={() => setExpanded(false)}
            accessibilityLabel="Thu gọn khung chat AI"
          />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[
              styles.popup,
              isWide
                ? { width: popupWidth, height: popupHeight, right: 20, bottom: 24, borderRadius: 22 }
                : { left: 12, right: 12, top: 58, bottom: 18, borderRadius: 24 },
              {
                backgroundColor: colors.background,
                borderColor: isDark ? colors.outline : colors.outlineVariant,
              },
            ]}
          >
            <View
              style={[
                styles.popupHeader,
                { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant },
              ]}
            >
              <LinearGradient
                colors={isDark ? ['#14B8A6', '#2563EB'] : ['#0D9488', '#1D4ED8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerAvatar}
              >
                <Ionicons name="sparkles" size={16} color="#FFFFFF" />
              </LinearGradient>
              <View style={styles.headerTextCol}>
                <Text style={[styles.headerTitle, { color: colors.onSurface }]} numberOfLines={1}>
                  Trợ lý AI HourLink
                </Text>
                <View style={styles.statusRow}>
                  <View style={styles.statusDot} />
                  <Text style={[styles.headerSubtitle, { color: colors.onSurfaceVariant }]}>
                    Trò chuyện nổi · Dữ liệu thật
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={resetChat}
                disabled={streaming || messages.length <= 1}
                accessibilityLabel="Cuộc trò chuyện nổi mới"
                hitSlop={8}
                style={[styles.headerIconBtn, { opacity: streaming || messages.length <= 1 ? 0.35 : 1 }]}
              >
                <Ionicons name="refresh-outline" size={20} color={colors.onSurface} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setExpanded(false)}
                accessibilityLabel="Thu gọn bong bóng AI"
                hitSlop={8}
                style={styles.headerIconBtn}
              >
                <Ionicons name="chevron-down" size={22} color={colors.onSurface} />
              </TouchableOpacity>
            </View>

            <AiChatPanel
              compact
              messages={messages}
              setMessages={setMessages}
              streaming={streaming}
              setStreaming={setStreaming}
              abortRef={abortRef}
              onBeforeNavigate={() => setExpanded(false)}
            />
          </KeyboardAvoidingView>
        </View>
      )}

      {!expanded && (
        <Animated.View
          {...panResponder.panHandlers}
          accessibilityRole="button"
          accessibilityLabel="Mở cửa sổ chat nổi Trợ lý AI HourLink"
          style={[
            styles.chatHead,
            {
              borderColor: isDark ? '#1E293B' : '#FFFFFF',
              transform: pan.getTranslateTransform(),
            },
          ]}
        >
          <LinearGradient
            colors={isDark ? ['#14B8A6', '#2563EB'] : ['#0D9488', '#1D4ED8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.chatHeadGradient}
          >
            <Ionicons name="chatbubble-ellipses" size={25} color="#FFFFFF" />
            <View style={styles.sparkleOverlay}>
              <Ionicons name="sparkles" size={11} color="#FDE68A" />
            </View>
          </LinearGradient>

          <View style={[styles.aiPill, { borderColor: isDark ? '#0F172A' : '#FFFFFF' }]}>
            <Text style={styles.aiPillText}>AI</Text>
          </View>

          <View
            style={[
              styles.activeDot,
              {
                borderColor: isDark ? '#0F172A' : '#FFFFFF',
                backgroundColor: streaming ? '#F59E0B' : '#22C55E',
              },
            ]}
          />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 90,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 95,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.36)',
  },
  popup: {
    position: 'absolute',
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 16,
  },
  popupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    marginLeft: 10,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  headerSubtitle: {
    fontSize: 11.5,
  },
  headerIconBtn: {
    padding: 6,
    borderRadius: 16,
  },
  chatHead: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 2.5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
    ...(Platform.OS === 'web'
      ? ({
          cursor: 'grab',
          userSelect: 'none',
          touchAction: 'none',
          outlineStyle: 'none',
        } as any)
      : {}),
  },
  chatHeadGradient: {
    flex: 1,
    borderRadius: BUBBLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleOverlay: {
    position: 'absolute',
    top: 9,
    right: 9,
  },
  aiPill: {
    position: 'absolute',
    top: -5,
    right: -4,
    backgroundColor: '#F59E0B',
    borderWidth: 2,
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minWidth: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  activeDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
});
