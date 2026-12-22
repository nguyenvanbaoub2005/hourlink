import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AiChatPanel, {
  createInitialGreetingMessage,
  type AiChatUiMessage,
} from '@components/AiChatPanel';
import { useTheme } from '@theme';
import { safeGoBack } from '@utils/navigation';

/**
 * Màn hình toàn trang Trợ lý AI HourLink (mở từ Cá nhân → Trợ giúp & FAQ → Trợ lý AI).
 * Có lịch sử trò chuyện hoàn toàn độc lập với bong bóng chat nổi Messenger-style.
 */
export default function AiAssistantScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [messages, setMessages] = useState<AiChatUiMessage[]>(() => [createInitialGreetingMessage()]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const resetChat = useCallback(() => {
    if (streaming) return;
    setMessages([createInitialGreetingMessage()]);
  }, [streaming]);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.outlineVariant }]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)/home')}
          accessibilityLabel="Quay lại"
          hitSlop={12}
        >
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.onSurface }]}>Trợ lý HourLink</Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
            Cá nhân hóa từ dữ liệu thật · Hành động 1 chạm
          </Text>
        </View>
        <TouchableOpacity
          onPress={resetChat}
          disabled={streaming || messages.length <= 1}
          accessibilityLabel="Cuộc trò chuyện mới"
          hitSlop={10}
          style={{ opacity: streaming || messages.length <= 1 ? 0.35 : 1 }}
        >
          <Ionicons name="refresh-outline" size={22} color={colors.onSurface} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <AiChatPanel
          messages={messages}
          setMessages={setMessages}
          streaming={streaming}
          setStreaming={setStreaming}
          abortRef={abortRef}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerText: { marginLeft: 8, flex: 1 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12 },
});
