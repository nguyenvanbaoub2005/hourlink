import { useCallback, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { streamAiChat, type AiActionCard, type AiChatMessage } from '@api/aichat';
import { streamOfflineAiReply } from '@/ai/offlineAiConcierge';
import { useNetwork } from '@offline';
import { useAuthStore } from '@store/authStore';
import { useTheme } from '@theme';
import {
  buildActionNavigationTarget,
  getActionCardVisual,
  parseAiMessageBlocks,
} from '@utils/aiConcierge';

export interface AiChatUiMessage extends AiChatMessage {
  id: string;
  isError?: boolean;
  isLocalOffline?: boolean;
  actions?: AiActionCard[];
}

export const AI_SUGGESTIONS = [
  'Tuần này tôi có lịch hẹn và bài tập nào sắp đến hạn?',
  'Số dư Time Credit hiện tại của tôi là bao nhiêu?',
  'Đánh giá tiến độ bài tập gần đây và nên làm bài nào trước?',
  'Gợi ý mentor phù hợp với kỹ năng tôi muốn học',
];

export function createInitialGreetingMessage(): AiChatUiMessage {
  return {
    id: 'greeting',
    role: 'model',
    content:
      'Xin chào! Mình là Trợ lý HourLink 👋\nMình có thể xem trực tiếp lịch hẹn sắp tới, bài tập cần làm, số dư Time Credit và gợi ý mentor phù hợp cho riêng bạn — kèm thẻ hành động mở nhanh 1 chạm.',
  };
}

let idCounter = 0;
const nextId = () => `m${Date.now()}_${idCounter++}`;

function FormattedAiText({
  content,
  textColor,
  accentColor,
  codeBg,
  fontSize,
}: {
  content: string;
  textColor: string;
  accentColor: string;
  codeBg: string;
  fontSize: number;
}) {
  const blocks = parseAiMessageBlocks(content);
  const lineHeight = fontSize + 7;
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
                  fontSize: fontSize - 1,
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
              <Text style={[styles.bulletDot, { color: accentColor, fontSize, lineHeight }]}>•</Text>
              <Text style={{ color: textColor, fontSize, lineHeight, flex: 1 }} selectable>
                {inlineContent}
              </Text>
            </View>
          );
        }

        return (
          <Text key={blockIdx} style={{ color: textColor, fontSize, lineHeight }} selectable>
            {inlineContent}
          </Text>
        );
      })}
    </View>
  );
}

export interface AiChatPanelProps {
  messages: AiChatUiMessage[];
  setMessages: Dispatch<SetStateAction<AiChatUiMessage[]>>;
  streaming: boolean;
  setStreaming: Dispatch<SetStateAction<boolean>>;
  abortRef: MutableRefObject<AbortController | null>;
  onBeforeNavigate?: () => void;
  compact?: boolean;
}

export default function AiChatPanel({
  messages,
  setMessages,
  streaming,
  setStreaming,
  abortRef,
  onBeforeNavigate,
  compact = false,
}: AiChatPanelProps) {
  const { colors, isDark } = useTheme();
  const { isOffline } = useNetwork();
  const currentUser = useAuthStore((s) => s.user);
  const router = useRouter();
  const [input, setInput] = useState('');
  const listRef = useRef<FlatList<AiChatUiMessage>>(null);

  const fontSize = compact ? 14 : 15;
  const lineHeight = fontSize + 7;

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const handleOpenAction = useCallback(
    (card: AiActionCard) => {
      const target = buildActionNavigationTarget(card);
      if (!target) return;
      onBeforeNavigate?.();
      router.push(target as any);
    },
    [onBeforeNavigate, router],
  );

  const send = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || streaming) return;

      const userMsg: AiChatUiMessage = { id: nextId(), role: 'user', content: question };
      const replyId = nextId();
      const history: AiChatMessage[] = [...messages, userMsg]
        .filter((m) => m.id !== 'greeting' && !m.isError && m.content)
        .map(({ role, content }) => ({ role, content }));

      setMessages((prev) => [...prev, userMsg, { id: replyId, role: 'model', content: '' }]);
      setInput('');
      setStreaming(true);
      scrollToEnd();

      const controller = new AbortController();
      abortRef.current = controller;

      const appendToken = (token: string) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === replyId ? { ...m, content: m.content + token } : m)),
        );
        scrollToEnd();
      };
      const attachActions = (actions: AiActionCard[]) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === replyId ? { ...m, actions } : m)),
        );
        scrollToEnd();
      };

      if (isOffline) {
        setMessages((prev) =>
          prev.map((m) => (m.id === replyId ? { ...m, isLocalOffline: true } : m)),
        );
        await streamOfflineAiReply(
          question,
          { onToken: appendToken, onActions: attachActions },
          controller.signal,
          currentUser,
        );
      } else {
        const outcome = await streamAiChat(
          history,
          {
            onToken: appendToken,
            onActions: attachActions,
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
        if (!controller.signal.aborted && outcome.canFallbackOffline) {
          setMessages((prev) =>
            prev.map((m) => (m.id === replyId ? { ...m, isLocalOffline: true } : m)),
          );
          await streamOfflineAiReply(
            question,
            { onToken: appendToken, onActions: attachActions },
            controller.signal,
            currentUser,
          );
        }
      }
      setStreaming(false);
    },
    [abortRef, currentUser, isOffline, messages, scrollToEnd, setMessages, setStreaming, streaming],
  );

  const stop = () => abortRef.current?.abort();

  const renderItem = ({ item }: { item: AiChatUiMessage }) => {
    const mine = item.role === 'user';
    const waiting = !mine && streaming && item.content === '';
    return (
      <View style={styles.msgGroup}>
        <View style={[styles.row, mine ? styles.rowMine : styles.rowBot]}>
          {!mine && (
            <View
              style={[
                compact ? styles.avatarCompact : styles.avatar,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Ionicons name="sparkles" size={compact ? 14 : 16} color={colors.primary} />
            </View>
          )}
          <View
            style={[
              compact ? styles.bubbleCompact : styles.bubble,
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
              <View style={styles.botContentWrap}>
                {item.isLocalOffline && (
                  <View
                    style={[
                      styles.localAiBadge,
                      {
                        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
                        borderColor: isDark ? 'rgba(251, 191, 36, 0.45)' : '#FCD34D',
                      },
                    ]}
                  >
                    <Ionicons
                      name="hardware-chip-outline"
                      size={11}
                      color={isDark ? '#FDE68A' : '#B45309'}
                    />
                    <Text
                      style={[
                        styles.localAiBadgeText,
                        { color: isDark ? '#FDE68A' : '#92400E' },
                      ]}
                    >
                      AI cục bộ · Offline
                    </Text>
                  </View>
                )}
                <FormattedAiText
                  content={item.content}
                  textColor={colors.onSurface}
                  accentColor={colors.primary}
                  codeBg={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'}
                  fontSize={fontSize}
                />
              </View>
            ) : (
              <Text
                style={{
                  color: mine ? colors.onPrimary : colors.onErrorContainer,
                  fontSize,
                  lineHeight,
                }}
                selectable
              >
                {item.content}
              </Text>
            )}
          </View>
        </View>

        {!mine && item.actions && item.actions.length > 0 && (
          <View style={[styles.actionsWrap, compact && styles.actionsWrapCompact]}>
            {item.actions.map((card, idx) => {
              const visual = getActionCardVisual(card.type);
              return (
                <TouchableOpacity
                  key={`${item.id}_action_${idx}`}
                  style={[
                    compact ? styles.actionCardCompact : styles.actionCard,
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
                      compact ? styles.actionIconBoxCompact : styles.actionIconBox,
                      { backgroundColor: isDark ? visual.darkBg : visual.lightBg },
                    ]}
                  >
                    <Ionicons name={visual.icon} size={compact ? 16 : 18} color={visual.color} />
                  </View>
                  <View style={styles.actionTextCol}>
                    <Text
                      style={[
                        styles.actionLabel,
                        { color: colors.onSurface, fontSize: compact ? 13 : 13.5 },
                      ]}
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
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.flex}>
      {isOffline && (
        <View
          style={[
            styles.offlineStrip,
            {
              backgroundColor: isDark ? 'rgba(69, 26, 3, 0.65)' : '#FFFBEB',
              borderBottomColor: isDark ? '#B45309' : '#FCD34D',
            },
          ]}
        >
          <Ionicons
            name="hardware-chip-outline"
            size={14}
            color={isDark ? '#FBBF24' : '#D97706'}
          />
          <Text
            style={[
              styles.offlineStripText,
              { color: isDark ? '#FDE68A' : '#92400E' },
            ]}
            numberOfLines={1}
          >
            Chế độ AI cục bộ (Offline) · Đọc dữ liệu đã lưu trên máy
          </Text>
        </View>
      )}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, compact && styles.listCompact]}
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={
          messages.length === 1 ? (
            <View style={[styles.chips, compact && styles.chipsCompact]}>
              {AI_SUGGESTIONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    compact ? styles.chipCompact : styles.chip,
                    {
                      borderColor: colors.outline,
                      backgroundColor: colors.surfaceCard,
                    },
                  ]}
                  onPress={() => send(s)}
                >
                  <Text
                    style={{
                      color: colors.primary,
                      fontSize: compact ? 12.5 : 13,
                      fontWeight: '500',
                    }}
                  >
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : undefined
        }
      />

      <View
        style={[
          styles.inputBar,
          compact && styles.inputBarCompact,
          { borderTopColor: colors.outlineVariant, backgroundColor: colors.surface },
        ]}
      >
        <TextInput
          style={[
            compact ? styles.inputCompact : styles.input,
            { backgroundColor: colors.surfaceContainer, color: colors.onSurface },
          ]}
          placeholder="Hỏi về lịch học, bài tập, ví TC hoặc mentor..."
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
            style={[compact ? styles.sendBtnCompact : styles.sendBtn, { backgroundColor: colors.error }]}
            onPress={stop}
            accessibilityLabel="Dừng"
          >
            <Ionicons name="stop" size={compact ? 17 : 20} color={colors.onError} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              compact ? styles.sendBtnCompact : styles.sendBtn,
              { backgroundColor: input.trim() ? colors.primary : colors.surfaceContainerHigh },
            ]}
            onPress={() => send(input)}
            disabled={!input.trim()}
            accessibilityLabel="Gửi"
          >
            <Ionicons
              name="send"
              size={compact ? 16 : 18}
              color={input.trim() ? colors.onPrimary : colors.onSurfaceVariant}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 12, paddingBottom: 6 },
  listCompact: { padding: 10, paddingBottom: 6 },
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
  avatarCompact: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  bubble: { maxWidth: '80%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleCompact: { maxWidth: '84%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9 },
  botContentWrap: { gap: 6 },
  localAiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  localAiBadgeText: { fontSize: 10, fontWeight: '700' },
  offlineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  offlineStripText: { fontSize: 11.5, fontWeight: '600', flex: 1 },
  formattedWrap: { gap: 5 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingLeft: 2 },
  bulletDot: { fontWeight: '700' },
  actionsWrap: { marginLeft: 36, marginTop: 8, gap: 7, maxWidth: '82%' },
  actionsWrapCompact: { marginLeft: 30, marginTop: 7, gap: 6, maxWidth: '86%' },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actionCardCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconBoxCompact: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextCol: { flex: 1 },
  actionLabel: { fontWeight: '700' },
  actionSubtitle: { fontSize: 11.5, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginLeft: 36 },
  chipsCompact: { gap: 6, marginTop: 4, marginLeft: 30 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  chipCompact: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 10,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputBarCompact: { padding: 8, gap: 6 },
  input: {
    flex: 1,
    maxHeight: 110,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
  },
  inputCompact: {
    flex: 1,
    maxHeight: 92,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnCompact: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
