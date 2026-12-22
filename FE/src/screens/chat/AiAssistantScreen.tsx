import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { streamAiChat, type AiActionCard, type AiChatMessage } from '@api/aichat';
import { useTheme } from '@theme';
import {
  buildActionNavigationTarget,
  getActionCardVisual,
  parseAiMessageBlocks,
} from '@utils/aiConcierge';
import { safeGoBack } from '@utils/navigation';

interface UiMessage extends AiChatMessage {
  id: string;
  isError?: boolean;
  actions?: AiActionCard[];
}

const SUGGESTIONS = [
  'Tuần này tôi có lịch hẹn và bài tập nào sắp đến hạn?',
  'Số dư Time Credit hiện tại của tôi là bao nhiêu?',
  'Đánh giá tiến độ bài tập gần đây và nên làm bài nào trước?',
  'Gợi ý mentor phù hợp với kỹ năng tôi muốn học',
];

const GREETING: UiMessage = {
  id: 'greeting',
  role: 'model',
  content:
    'Xin chào! Mình là Trợ lý HourLink 👋\nMình có thể xem trực tiếp lịch hẹn sắp tới, bài tập cần làm, số dư Time Credit và gợi ý mentor phù hợp cho riêng bạn — kèm thẻ hành động mở nhanh 1 chạm.',
};

let idCounter = 0;
const nextId = () => `m${Date.now()}_${idCounter++}`;

function FormattedAiText({
  content,
  textColor,
  accentColor,
  codeBg,
}: {
  content: string;
  textColor: string;
  accentColor: string;
  codeBg: string;
}) {
  const blocks = parseAiMessageBlocks(content);
  return (
    <View style={styles.formattedWrap}>
      {blocks.map((block, blockIdx) => {
        const inlineContent = block.segments.map((seg, segIdx) => {
          if (seg.bold) {
            return (
              <Text key={segIdx} style={{ fontWeight: '700', color: textColor }}>
                {seg.text}
              </Text>
            );
          }
          if (seg.code) {
            return (
              <Text
                key={segIdx}
                style={{
                  fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                  fontSize: 13.5,
                  backgroundColor: codeBg,
                  color: accentColor,
                }}
              >
                {seg.text}
              </Text>
            );
          }
          return seg.text;
        });

        if (block.type === 'bullet') {
          return (
            <View key={blockIdx} style={styles.bulletRow}>
              <Text style={[styles.bulletDot, { color: accentColor }]}>•</Text>
              <Text style={[styles.aiText, { color: textColor, flex: 1 }]} selectable>
                {inlineContent}
              </Text>
            </View>
          );
        }

        return (
          <Text key={blockIdx} style={[styles.aiText, { color: textColor }]} selectable>
            {inlineContent}
          </Text>
        );
      })}
    </View>
  );
}

export default function AiAssistantScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [messages, setMessages] = useState<UiMessage[]>([GREETING]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const listRef = useRef<FlatList<UiMessage>>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const resetChat = useCallback(() => {
    if (streaming) return;
    setMessages([GREETING]);
    setInput('');
  }, [streaming]);

  const handleOpenAction = useCallback(
    (card: AiActionCard) => {
      const target = buildActionNavigationTarget(card);
      if (!target) return;
      router.push(target as any);
    },
    [router],
  );

  const send = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || streaming) return;

      const userMsg: UiMessage = { id: nextId(), role: 'user', content: question };
      const replyId = nextId();
      // Lịch sử gửi lên BE: bỏ lời chào và tin lỗi; Gemini yêu cầu bắt đầu bằng lượt của user
      const history: AiChatMessage[] = [...messages, userMsg]
        .filter((m) => m.id !== 'greeting' && !m.isError && m.content)
        .map(({ role, content }) => ({ role, content }));

      setMessages((prev) => [...prev, userMsg, { id: replyId, role: 'model', content: '' }]);
      setInput('');
      setStreaming(true);
      scrollToEnd();

      const controller = new AbortController();
      abortRef.current = controller;

      await streamAiChat(
        history,
        {
          onToken: (token) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === replyId ? { ...m, content: m.content + token } : m)),
            );
            scrollToEnd();
          },
          onActions: (actions) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === replyId ? { ...m, actions } : m)),
            );
            scrollToEnd();
          },
          onError: (message) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === replyId ? { ...m, content: m.content || message, isError: !m.content } : m,
              ),
            );
          },
        },
        controller.signal,
      );
      setStreaming(false);
    },
    [messages, streaming, scrollToEnd],
  );

  const stop = () => abortRef.current?.abort();

  const renderItem = ({ item }: { item: UiMessage }) => {
    const mine = item.role === 'user';
    const waiting = !mine && streaming && item.content === '';
    return (
      <View style={styles.msgGroup}>
        <View style={[styles.row, mine ? styles.rowMine : styles.rowBot]}>
          {!mine && (
            <View style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}>
              <Ionicons name="sparkles" size={16} color={colors.primary} />
            </View>
          )}
          <View
            style={[
              styles.bubble,
              mine
                ? { backgroundColor: colors.primary, borderBottomRightRadius: 4 }
                : {
                    backgroundColor: item.isError ? colors.errorContainer : colors.surfaceContainer,
                    borderBottomLeftRadius: 4,
                  },
            ]}
          >
            {waiting ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : !mine && !item.isError ? (
              <FormattedAiText
                content={item.content}
                textColor={colors.onSurface}
                accentColor={colors.primary}
                codeBg={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}
              />
            ) : (
              <Text
                style={{
                  color: mine ? colors.onPrimary : colors.onErrorContainer,
                  fontSize: 15,
                  lineHeight: 22,
                }}
                selectable
              >
                {item.content}
              </Text>
            )}
          </View>
        </View>

        {!mine && item.actions && item.actions.length > 0 && (
          <View style={styles.actionsWrap}>
            {item.actions.map((card, idx) => {
              const visual = getActionCardVisual(card.type);
              return (
                <TouchableOpacity
                  key={`${item.id}_action_${idx}`}
                  style={[
                    styles.actionCard,
                    {
                      backgroundColor: colors.surfaceCard,
                      borderColor: colors.outlineVariant,
                    },
                  ]}
                  activeOpacity={0.78}
                  onPress={() => handleOpenAction(card)}
                  accessibilityRole="button"
                  accessibilityLabel={card.label}
                >
                  <View
                    style={[
                      styles.actionIconBox,
                      { backgroundColor: isDark ? visual.darkBg : visual.lightBg },
                    ]}
                  >
                    <Ionicons name={visual.icon} size={18} color={visual.color} />
                  </View>
                  <View style={styles.actionTextCol}>
                    <Text
                      style={[styles.actionLabel, { color: colors.onSurface }]}
                      numberOfLines={1}
                    >
                      {card.label}
                    </Text>
                    {!!card.subtitle && (
                      <Text
                        style={[styles.actionSubtitle, { color: colors.onSurfaceVariant }]}
                        numberOfLines={1}
                      >
                        {card.subtitle}
                      </Text>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  };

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
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            messages.length === 1 ? (
              <View style={styles.chips}>
                {SUGGESTIONS.map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[
                      styles.chip,
                      {
                        borderColor: colors.outline,
                        backgroundColor: colors.surfaceCard,
                      },
                    ]}
                    onPress={() => send(s)}
                  >
                    <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '500' }}>
                      {s}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : undefined
          }
        />

        <View style={[styles.inputBar, { borderTopColor: colors.outlineVariant }]}>
          <TextInput
            style={[
              styles.input,
              { backgroundColor: colors.surfaceContainer, color: colors.onSurface },
            ]}
            placeholder="Hỏi về lịch học, bài tập, ví TC hoặc gợi ý mentor..."
            placeholderTextColor={colors.onSurfaceVariant}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={500}
            editable={!streaming}
            onSubmitEditing={() => send(input)}
            onKeyPress={(e) => {
              if (
                Platform.OS === 'web' &&
                e.nativeEvent.key === 'Enter' &&
                !(e.nativeEvent as { shiftKey?: boolean }).shiftKey
              ) {
                (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                void send(input);
              }
            }}
          />
          {streaming ? (
            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: colors.error }]}
              onPress={stop}
              accessibilityLabel="Dừng"
            >
              <Ionicons name="stop" size={20} color={colors.onError} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.sendBtn,
                { backgroundColor: input.trim() ? colors.primary : colors.surfaceContainerHigh },
              ]}
              onPress={() => send(input)}
              disabled={!input.trim()}
              accessibilityLabel="Gửi"
            >
              <Ionicons
                name="send"
                size={18}
                color={input.trim() ? colors.onPrimary : colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          )}
        </View>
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
  list: { padding: 12, paddingBottom: 4 },
  msgGroup: { marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  rowMine: { justifyContent: 'flex-end' },
  rowBot: { justifyContent: 'flex-start' },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  formattedWrap: { gap: 5 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 2 },
  bulletDot: { fontSize: 15, lineHeight: 22, fontWeight: '700' },
  aiText: { fontSize: 15, lineHeight: 22 },
  actionsWrap: { marginLeft: 36, marginTop: 8, gap: 7, maxWidth: '82%' },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actionIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextCol: { flex: 1 },
  actionLabel: { fontSize: 13.5, fontWeight: '700' },
  actionSubtitle: { fontSize: 11.5, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginLeft: 36 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
