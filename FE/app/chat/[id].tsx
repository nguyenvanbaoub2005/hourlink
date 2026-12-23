import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
  Image,
  Linking,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File as ExpoFile, Paths } from 'expo-file-system';
import * as Location from 'expo-location';
import * as Clipboard from 'expo-clipboard';
import ChatApi from '@api/chat';
import AppointmentApi from '@api/appointment';
import Avatar from '@components/Avatar';
import CancelAppointmentModal from '@components/CancelAppointmentModal';
import UserProfileSheet from '@components/UserProfileSheet';
import DateTimePickerModal from '@components/DateTimePickerModal';
import PartnerAvailabilityPanel from '@components/PartnerAvailabilityPanel';
import MapPickerModal from '@components/MapPickerModal';
import { safeGoBack } from '@utils/navigation';
import { openExternalUrlSafe } from '@utils/shareText';
import { generateHourLinkMeetUrl, getMeetingPlatformLabel } from '@utils/meetingRoom';
import { useChatStore } from '@store/chatStore';
import { useAuthStore } from '@store/authStore';
import { initFirebaseAuth, isRealtimeReady, listenToMessages } from '@lib/firebase';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import {
  formatTime,
  formatDateSeparator,
  formatBytes,
  fileIconOf,
} from '@utils/chatFormat';
import { formatLocalDateInput, getNextAppointmentSlot } from '@utils/dateTime';
import type { ChatMessage, ChatReportReason, Conversation } from '@types';

/** Lý do báo cáo tin nhắn — khớp enum ChatReportReason ở backend */
const REPORT_REASONS: { value: ChatReportReason; label: string; icon: string }[] = [
  { value: 'OFFENSIVE', label: 'Nội dung xúc phạm', icon: 'warning-outline' },
  { value: 'HARASSMENT', label: 'Quấy rối', icon: 'hand-left-outline' },
  { value: 'SPAM', label: 'Spam, làm phiền', icon: 'repeat-outline' },
  { value: 'SCAM', label: 'Lừa đảo', icon: 'alert-circle-outline' },
  { value: 'OUTSIDE_PAYMENT', label: 'Đòi thanh toán ngoài hệ thống', icon: 'cash-outline' },
  { value: 'ASK_CREDENTIALS', label: 'Hỏi mật khẩu / mã OTP', icon: 'key-outline' },
  { value: 'OTHER', label: 'Lý do khác', icon: 'ellipsis-horizontal' },
];

/** Khoảng thời gian poll khi Firebase chưa cấu hình (chế độ dự phòng) */
const POLL_INTERVAL_MS = 4000;
const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024;
// Native picker chỉ cho phép một request tại một thời điểm. Đặt mutex ở cấp
// module để khóa vẫn còn hiệu lực khi route phòng cũ được replace sang phòng
// canonical và ChatRoomScreen bị remount.
let attachmentPickerInProgress = false;

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const fileNameFromUri = (uri: string) => {
  const rawName = uri.split('/').pop()?.split('?')[0];
  if (!rawName) return undefined;
  try {
    return decodeURIComponent(rawName);
  } catch {
    return rawName;
  }
};

const safeUploadFileName = (name: string) => {
  const cleaned = name
    .replace(/[\\/:*?"<>|\r\n]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return `file_${Date.now()}`;

  // Cột original_name ở BE dài 255 ký tự; giữ khoảng trống cho encoding/header.
  if (cleaned.length <= 180) return cleaned;
  const dotIndex = cleaned.lastIndexOf('.');
  const extension = dotIndex > 0 ? cleaned.slice(dotIndex, dotIndex + 21) : '';
  return `${cleaned.slice(0, 180 - extension.length)}${extension}`;
};

const resolveMimeType = (fileName: string, declaredType?: string | null, fallback = 'application/octet-stream') => {
  const normalized = declaredType?.split(';')[0].trim().toLowerCase();
  if (normalized && normalized !== 'application/octet-stream') return normalized;
  const extension = fileName.split('.').pop()?.toLowerCase();
  return (extension && MIME_BY_EXTENSION[extension]) || fallback;
};

// Helper tạo danh sách 14 ngày tới
const getNextDays = (count = 14) => {
  const days = [];
  const today = new Date();
  const dayNames = ['C.Nhật', 'T.Hai', 'T.Ba', 'T.Tư', 'T.Năm', 'T.Sáu', 'T.Bảy'];
  for (let i = 0; i < count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const iso = formatLocalDateInput(d);
    const dateStr = `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    let label = dayNames[d.getDay()];
    if (i === 0) label = 'Hôm nay';
    if (i === 1) label = 'N.mai';
    days.push({ iso, label, dateStr });
  }
  return days;
};

const COMMON_TIMES = ['07:00', '08:00', '09:00', '10:00', '14:00', '15:00', '16:00', '19:00', '20:00', '21:00'];

const CREDIT_OPTIONS = [
  { tc: '0.5', label: '0.5 TC', desc: '(30p)', min: 30 },
  { tc: '1', label: '1.0 TC', desc: '(60p)', min: 60 },
  { tc: '1.5', label: '1.5 TC', desc: '(90p)', min: 90 },
  { tc: '2', label: '2.0 TC', desc: '(120p)', min: 120 },
];

export default function ChatRoomScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const { id, otherName, otherUserId, otherAvatarUrl, skillName, sourceType } = useLocalSearchParams<{
    id: string;
    otherName?: string;
    otherUserId?: string;
    otherAvatarUrl?: string;
    skillName?: string;
    sourceType?: Conversation['sourceType'];
  }>();

  const { clearUnread } = useChatStore();
  const { user } = useAuthStore();

  /**
   * Thông tin hội thoại lấy từ server. Cần thiết khi màn này được mở từ thông
   * báo (chỉ có mỗi conversationId, không có tham số tên/avatar đi kèm).
   * Tham số điều hướng chỉ dùng để hiển thị ngay lập tức trong lúc chờ tải.
   */
  const [conversation, setConversation] = useState<Conversation | null>(null);

  const peerName = conversation?.otherUserName ?? otherName;
  const peerAvatar = conversation?.otherUserAvatarUrl ?? (otherAvatarUrl || undefined);
  const peerId = conversation?.otherUserId ?? otherUserId;
  const peerSkill = conversation?.communityActivityTitle ?? conversation?.skillName ?? skillName;
  const isCommunityChat = conversation?.sourceType === 'COMMUNITY_ACTIVITY'
    || (!conversation && sourceType === 'COMMUNITY_ACTIVITY');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [blockActionBusy, setBlockActionBusy] = useState(false);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [input, setInput] = useState('');
  const [realtime, setRealtime] = useState(false);

  // Set lưu ID tin nhắn đã xóa / thu hồi local — ngăn Firebase listener restore lại
  const hiddenMsgIds = useRef<Set<string>>(new Set());
  const recalledMsgIds = useRef<Set<string>>(new Set());
  // Ground truth từ REST: IDs hợp lệ + thời điểm fetch
  // Firebase listener dùng để phân biệt "tin ẩn" vs "tin mới"
  const restValidIds = useRef<Set<string>>(new Set());
  const restFetchedAt = useRef<number>(0);

  // Modal
  const [menuVisible, setMenuVisible] = useState(false);
  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [reportReason, setReportReason] = useState<ChatReportReason | null>(null);
  const [reportNote, setReportNote] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(() => new Set());
  const [previewImageFailed, setPreviewImageFailed] = useState(false);
  const [rescheduleVisible, setRescheduleVisible] = useState(false);
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [meetingVisible, setMeetingVisible] = useState(false);
  const [meetingLink, setMeetingLink] = useState('');
  
  const [attachSheetVisible, setAttachSheetVisible] = useState(false);
  const [messageActionMsg, setMessageActionMsg] = useState<ChatMessage | null>(null);
  const [profileVisible, setProfileVisible] = useState(false);
  const [aptDetailsModalVisible, setAptDetailsModalVisible] = useState(false);
  const [selectedAptDetails, setSelectedAptDetails] = useState<any>(null);
  const [cancelAppointmentTarget, setCancelAppointmentTarget] = useState<{ id: string; title: string } | null>(null);
  const [cancellingAppointment, setCancellingAppointment] = useState(false);
  const [mapPickerVisible, setMapPickerVisible] = useState(false);

  // Modal Tạo lịch hẹn
  const [aptModalVisible, setAptModalVisible] = useState(false);
  const [aptTitle, setAptTitle] = useState('');
  const [aptDate, setAptDate] = useState(() => getNextAppointmentSlot().date);
  const [aptStart, setAptStart] = useState(() => getNextAppointmentSlot().time);
  const [aptEnd, setAptEnd] = useState('10:00');
  const [aptFormat, setAptFormat] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');
  const [aptCredit, setAptCredit] = useState('1');
  const [aptLocation, setAptLocation] = useState('');
  const [creatingApt, setCreatingApt] = useState(false);
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const appointmentFormScrollRef = useRef<any>(null);
  const appointmentLocationFocusedRef = useRef(false);

  // Lấy thông tin invitation từ conversation để xác định provider/receiver
  const invitationId = conversation?.invitationId;
  const isBlockedByMe = Boolean(conversation?.isBlockedByMe);
  const hasBlockedMe = Boolean(conversation?.hasBlockedMe);
  const interactionBlocked = isBlockedByMe || hasBlockedMe;
  const canInteract = Boolean(conversation) && !interactionBlocked;
  const canOpenAppointment = Boolean(conversation?.activeAppointmentId) || canInteract;

  const updateEndTime = (start: string, creditStr: string) => {
    try {
      const tc = parseFloat(creditStr) || 1;
      const durMin = Math.round(tc * 60);
      const startH = parseInt(start.split(':')[0], 10) || 9;
      const startM = parseInt(start.split(':')[1] || '00', 10) || 0;
      const totalMin = startH * 60 + startM + durMin;
      const endH = Math.min(Math.floor(totalMin / 60), 23);
      const endM = totalMin % 60;
      setAptEnd(`${endH.toString().padStart(2, '0')}:${endM.toString().padStart(2, '0')}`);
    } catch {
      setAptEnd('10:00');
    }
  };

  const unsubscribeRef = useRef<null | (() => void)>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const normaliseMessage = useCallback((message: any): ChatMessage | null => {
    if (!message?.id) return null;
    return {
      ...message,
      isRecalled: message.isRecalled || message.recalled || false,
    } as ChatMessage;
  }, []);

  const upsertMessage = useCallback((message: any) => {
    const normalised = normaliseMessage(message);
    if (!normalised || hiddenMsgIds.current.has(normalised.id)) return;

    restValidIds.current.add(normalised.id);
    setMessages((current) => {
      const merged = new Map(current.map((item) => [item.id, item]));
      merged.set(normalised.id, normalised);
      return [...merged.values()]
        .filter((item) => !hiddenMsgIds.current.has(item.id))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    });
  }, [normaliseMessage]);

  // ─── Tải lịch sử tin nhắn qua REST ──────────────────────────────────────
  const fetchMessages = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      const res = await ChatApi.getMessages(id, 0, 50);
      const raw: any[] = res.data?.data?.content ?? [];
      const normalised = raw
        .map(normaliseMessage)
        .filter((message): message is ChatMessage => Boolean(message));
      // Ghi lại ground truth từ REST: chỉ những tin này mới hợp lệ
      // Firebase listener sẽ dùng để lọc bỏ tin đã ẩn
      restValidIds.current = new Set(normalised.map((m: any) => m.id));
      restFetchedAt.current = Date.now();
      // Merge local hidden/recall state vào REST result
      recalledMsgIds.current.forEach(rid => {
        const idx = normalised.findIndex((m: any) => m.id === rid);
        if (idx >= 0) normalised[idx] = { ...normalised[idx], isRecalled: true };
      });
      setMessages(normalised.filter((m: any) => !hiddenMsgIds.current.has(m.id)));
    } catch (e) {
      console.log('Lỗi tải tin nhắn:', e);
    } finally {
      setLoading(false);
    }
  }, [id, normaliseMessage]);

  // ─── Đánh dấu đã đọc ────────────────────────────────────────────────────
  const markRead = useCallback(async () => {
    if (!id) return;
    try {
      await ChatApi.markAsRead(id);
      clearUnread(id);
    } catch {
      // không quan trọng — bỏ qua
    }
  }, [id, clearUnread]);

  // ─── Thiết lập realtime (Firestore) hoặc polling dự phòng ───────────────
  useEffect(() => {
    let cancelled = false;

    const startPolling = () => {
      if (cancelled || pollRef.current) return;
      setRealtime(false);
      void fetchMessages();
      pollRef.current = setInterval(fetchMessages, POLL_INTERVAL_MS);
    };

    const setup = async () => {
      // Lấy thông tin hội thoại trước — khi mở từ thông báo, đây là nguồn duy
      // nhất biết được người kia là ai (dùng để phân biệt tin của mình/của họ)
      try {
        const res = await ChatApi.getConversation(id);
        const loaded: Conversation | null = res.data?.data ?? null;
        if (cancelled) return;
        // Thông báo cũ có thể còn giữ ID của phòng đã được BE lưu trữ sau khi
        // hợp nhất. Chuyển sang ID chính để REST và Firebase cùng nghe một phòng.
        if (loaded?.id && loaded.id !== id) {
          router.replace({
            pathname: '/chat/[id]' as any,
            params: {
              id: loaded.id,
              otherName: loaded.otherUserName,
              otherUserId: loaded.otherUserId,
              otherAvatarUrl: loaded.otherUserAvatarUrl ?? '',
              skillName: loaded.communityActivityTitle ?? loaded.skillName ?? '',
              sourceType: loaded.sourceType,
            },
          });
          return;
        }
        setConversation(loaded);
      } catch (e) {
        console.log('Lỗi tải hội thoại:', e);
      }

      await fetchMessages();
      await markRead();

      await initFirebaseAuth();
      if (cancelled || !id) return;

      if (isRealtimeReady()) {
        const unsub = listenToMessages(id, (docs) => {
          // Firestore trả về mới nhất trước, đúng thứ tự FlatList inverted
          const normalised = docs
            .filter((m: any) => {
              // Bị ẩn trong session này → lọc bỏ
              if (hiddenMsgIds.current.has(m.id)) return false;
              // Tin đã có trong REST result → hợp lệ, hiển thị
              if (restValidIds.current.has(m.id)) return true;
              // Tin mới hơn thời điểm REST fetch (tin nhắn mới gửi đến) → hiển thị
              const msgTs = typeof m.createdAt === 'number'
                ? m.createdAt
                : new Date(m.createdAt ?? 0).getTime();
              return msgTs >= restFetchedAt.current - 15000;
              // Nếu không thuộc 3 trường hợp trên → tin đã bị ẩn/xóa → lọc bỏ
            })
            .map((m: any) => ({
              ...m,
              isRecalled: m.isRecalled || m.recalled || recalledMsgIds.current.has(m.id) || false,
            }));
          // Cập nhật restValidIds với tin mới nhận được
          normalised.forEach((m: any) => restValidIds.current.add(m.id));
          // Không thay toàn bộ lịch sử REST bằng snapshot Firebase. Khi dữ liệu
          // cũ vừa được hợp nhất, REST có thể đã có các tin chưa mirror xong.
          setMessages((current) => {
            const merged = new Map<string, ChatMessage>();
            current.forEach((message) => merged.set(message.id, message));
            normalised.forEach((message: any) => merged.set(message.id, message as ChatMessage));
            return [...merged.values()]
              .filter((message) => !hiddenMsgIds.current.has(message.id))
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          });
          markRead();
        }, (error) => {
          console.log('[chat] Realtime lỗi, chuyển sang đồng bộ REST:', error.message);
          unsubscribeRef.current?.();
          unsubscribeRef.current = null;
          startPolling();
        });
        if (unsub) {
          unsubscribeRef.current = unsub;
          setRealtime(true);
          return;
        }
      }

      // Dự phòng: Firebase chưa cấu hình → poll định kỳ
      startPolling();
    };

    setup();

    return () => {
      cancelled = true;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [id, fetchMessages, markRead]);

  useFocusEffect(
    useCallback(() => {
      markRead();
      let cancelled = false;
      if (id) {
        ChatApi.getConversation(id)
          .then(res => {
            if (!cancelled) setConversation(res.data?.data ?? null);
          })
          .catch(() => undefined);
      }
      return () => {
        cancelled = true;
      };
    }, [id, markRead])
  );

  // ─── Gửi tin nhắn ───────────────────────────────────────────────────────
  const afterSend = async (response?: any) => {
    setInput('');
    // REST là nguồn ghi chính. Hiển thị ngay message server vừa trả về thay vì
    // chờ Firestore mirror, sau đó luôn reconcile lại lịch sử từ REST.
    const returnedMessage = response?.data?.data ?? response?.data;
    upsertMessage(returnedMessage);
    await fetchMessages();
  };

  const handleError = (e: any, fallback: string) => {
    const rawMessage = e?.response?.data?.message ?? e?.message ?? fallback;
    const pickerAlreadyOpen = /different (document|image) picking in progress/i.test(rawMessage);
    const msg = pickerAlreadyOpen
      ? 'Trình chọn tệp đang mở. Vui lòng hoàn tất hoặc đóng trình chọn hiện tại rồi thử lại.'
      : rawMessage;
    const stage = e?.uploadStage;
    const title = stage === 'prepare'
      ? 'Không đọc được tệp'
      : stage === 'upload'
        ? 'Không tải được tệp'
        : stage === 'server'
          ? 'Máy chủ từ chối tệp'
          : 'Lỗi';
    // Đây là lỗi đã được UI xử lý. Dùng log để Expo dev overlay không hiện
    // thêm một banner đỏ gây hiểu nhầm là ứng dụng phát sinh lỗi thứ hai.
    console.log('Chat request failed:', {
      stage,
      status: e?.response?.status,
      message: e?.message,
      cause: e?.cause,
    });
    Alert.alert(title, msg);
  };

  const sendText = async () => {
    const content = input.trim();
    if (!content || !id || sending || !canInteract) return;

    setSending(true);
    try {
      const response = await ChatApi.sendMessage(id, { type: 'TEXT', content });
      await afterSend(response);
    } catch (e: any) {
      handleError(e, 'Không gửi được tin nhắn. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const sendImage = async () => {
    if (attachmentPickerInProgress || sending || loading || !canInteract) return;
    attachmentPickerInProgress = true;
    setPickerBusy(true);
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Cần quyền truy cập', 'Vui lòng cho phép HourLink truy cập thư viện ảnh.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
      });
      // Chỉ đóng sheet sau khi native picker đã trả kết quả để không vừa
      // dismiss một RN Modal vừa present picker trong cùng một frame trên iOS.
      setAttachSheetVisible(false);
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const pickedName = asset.fileName ?? fileNameFromUri(asset.uri) ?? `image_${Date.now()}.jpg`;
      await uploadFile(
        asset.uri,
        pickedName,
        resolveMimeType(pickedName, asset.mimeType, 'image/jpeg'),
        asset.fileSize,
        asset.file
      );
    } catch (e: any) {
      handleError(e, 'Không thể chọn ảnh. Vui lòng thử lại.');
    } finally {
      setAttachSheetVisible(false);
      attachmentPickerInProgress = false;
      setPickerBusy(false);
    }
  };

  const sendDocument = async () => {
    if (attachmentPickerInProgress || sending || loading || !canInteract) return;
    attachmentPickerInProgress = true;
    setPickerBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
      });
      setAttachSheetVisible(false);
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const pickedName = asset.name ?? fileNameFromUri(asset.uri) ?? `file_${Date.now()}`;
      await uploadFile(
        asset.uri,
        pickedName,
        resolveMimeType(pickedName, asset.mimeType),
        asset.size,
        asset.file
      );
    } catch (e: any) {
      handleError(e, 'Không thể chọn tài liệu. Vui lòng thử lại.');
    } finally {
      setAttachSheetVisible(false);
      attachmentPickerInProgress = false;
      setPickerBusy(false);
    }
  };

  const uploadFile = async (
    uri: string,
    name: string,
    type: string,
    size?: number,
    pickedFile?: Blob | null
  ) => {
    if (!id || !canInteract) return;
    let stagingDirectory: Directory | null = null;
    setSending(true);
    try {
      const fileName = safeUploadFileName(name);
      let uploadUri = uri;
      let actualSize = size ?? 0;
      let sourceFile: ExpoFile | null = null;

      if (Platform.OS === 'web') {
        if (!pickedFile) {
          const error: any = new Error('Trình duyệt không còn quyền đọc tệp. Vui lòng chọn lại.');
          error.uploadStage = 'prepare';
          throw error;
        }
        actualSize = pickedFile.size;
      } else {
        sourceFile = new ExpoFile(uri);
        if (!sourceFile.exists) {
          const error: any = new Error('Tệp đã chọn không còn tồn tại hoặc ứng dụng không có quyền đọc.');
          error.uploadStage = 'prepare';
          throw error;
        }
        actualSize = sourceFile.size;
      }

      if (actualSize <= 0) {
        const error: any = new Error('Tệp đang trống hoặc không đọc được dung lượng.');
        error.uploadStage = 'prepare';
        throw error;
      }
      if (actualSize > MAX_ATTACHMENT_SIZE) {
        const error: any = new Error('Ảnh hoặc tài liệu phải có dung lượng tối đa 20 MB.');
        error.uploadStage = 'prepare';
        throw error;
      }

      if (sourceFile) {
        // uploadAsync lấy basename URI làm filename multipart. Sao chép native
        // vào thư mục tạm giúp giữ đúng tên gốc mà không đọc file vào JS/RAM.
        stagingDirectory = new Directory(
          Paths.cache,
          `chat-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        );
        stagingDirectory.create({ intermediates: true, idempotent: true });
        const stagedFile = new ExpoFile(stagingDirectory, fileName);
        sourceFile.copy(stagedFile);
        if (!stagedFile.exists || stagedFile.size !== actualSize) {
          const error: any = new Error('Không thể chuẩn bị bản sao tạm của tệp để tải lên.');
          error.uploadStage = 'prepare';
          throw error;
        }
        uploadUri = stagedFile.uri;
      }

      const response = await ChatApi.sendAttachment(id, {
        uri: uploadUri,
        mimeType: type,
        webFile: pickedFile ?? undefined,
        fileName,
      });
      await afterSend(response);
    } catch (e: any) {
      handleError(e, 'Không gửi được tệp. Vui lòng thử lại.');
    } finally {
      if (stagingDirectory?.exists) {
        try {
          stagingDirectory.delete();
        } catch (cleanupError) {
          console.log('[chat] Không xóa được tệp upload tạm:', cleanupError);
        }
      }
      setSending(false);
    }
  };

  const sendLocation = async () => {
    if (!id || !canInteract) return;
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Cần quyền vị trí', 'Vui lòng cho phép HourLink truy cập vị trí để chia sẻ.');
      return;
    }

    setSending(true);
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      // Chỉ chia sẻ khu vực gần đúng, không lộ địa chỉ chính xác (mục 9.13)
      let label: string | undefined;
      try {
        const places = await Location.reverseGeocodeAsync(pos.coords);
        const p = places?.[0];
        if (p) label = [p.district ?? p.subregion, p.city ?? p.region].filter(Boolean).join(', ');
      } catch {
        // reverse geocode có thể thất bại — không sao, vẫn gửi toạ độ
      }

      const response = await ChatApi.sendMessage(id, {
        type: 'LOCATION',
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        locationLabel: label,
      });
      await afterSend(response);
    } catch (e: any) {
      handleError(e, 'Không lấy được vị trí. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const sendMeetingLink = async () => {
    const link = meetingLink.trim();
    if (!link || !id || !canInteract) return;

    setSending(true);
    try {
      const response = await ChatApi.sendMessage(id, { type: 'MEETING_LINK', meetingLink: link });
      setMeetingVisible(false);
      setMeetingLink('');
      await afterSend(response);
    } catch (e: any) {
      handleError(e, 'Không gửi được link họp. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const submitReschedule = async () => {
    if (isCommunityChat) return;
    const time = rescheduleTime.trim();
    if (!time || !id || !canInteract) return;

    setSending(true);
    try {
      const response = await ChatApi.proposeReschedule(id, { proposedTime: time });
      setRescheduleVisible(false);
      setRescheduleTime('');
      await afterSend(response);
      Alert.alert('Đã gửi', 'Đề xuất đổi lịch đã được gửi tới người kia.');
    } catch (e: any) {
      handleError(e, 'Không gửi được đề xuất. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const openCreateAppointmentModal = () => {
    if (isCommunityChat) return;
    if (conversation?.activeAppointmentId) {
      router.push(`/appointment/${conversation.activeAppointmentId}` as any);
      return;
    }
    if (!canInteract) return;

    const nextSlot = getNextAppointmentSlot();
    setAptDate(nextSlot.date);
    setAptStart(nextSlot.time);
    updateEndTime(nextSlot.time, aptCredit);
    setAptTitle(peerSkill ? `Hỗ trợ: ${peerSkill}` : 'Buổi hỗ trợ kỹ năng');

    // Tìm tin nhắn chứa link họp gần nhất (MEETING_LINK) để điền tự động
    const lastLinkMsg = [...messages].reverse().find(m => m.type === 'MEETING_LINK');
    if (lastLinkMsg && lastLinkMsg.meetingLink) {
      setAptFormat('ONLINE');
      setAptLocation(lastLinkMsg.meetingLink);
    } else {
      setAptLocation('');
    }

    setAptModalVisible(true);
    requestAnimationFrame(() => {
      appointmentFormScrollRef.current?.scrollTo({ y: 0, animated: false });
    });
  };

  const closeCreateAppointmentModal = () => {
    appointmentLocationFocusedRef.current = false;
    Keyboard.dismiss();
    setPickerMode(null);
    setMapPickerVisible(false);
    setAptModalVisible(false);
  };

  const revealAppointmentLocation = () => {
    requestAnimationFrame(() => {
      appointmentFormScrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const submitCreateAppointment = async () => {
    if (!canInteract) {
      closeCreateAppointmentModal();
      return;
    }
    if (!user?.id || !peerId) {
      Alert.alert('Lỗi', 'Không thể xác định thông tin người dùng.');
      return;
    }
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(aptDate.trim())) {
      Alert.alert('Lỗi định dạng', 'Vui lòng nhập ngày theo định dạng YYYY-MM-DD (ví dụ: 2026-07-28)');
      return;
    }
    const timeRegex = /^\d{2}:\d{2}$/;
    if (!timeRegex.test(aptStart.trim()) || !timeRegex.test(aptEnd.trim())) {
      Alert.alert('Lỗi định dạng', 'Vui lòng nhập giờ theo định dạng HH:MM (ví dụ: 09:00, 14:30)');
      return;
    }
    const trimmedLocation = aptLocation.trim();
    if (aptFormat === 'ONLINE' && trimmedLocation && !/^https?:\/\//i.test(trimmedLocation)) {
      Alert.alert('Link chưa hợp lệ', 'Link họp phải bắt đầu bằng http:// hoặc https://');
      return;
    }

    // Xác định provider/receiver từ invitation (để đúng nghiệp vụ)
    const invitationSenderId = conversation?.invitationSenderId;
    const invitationReceiverId = conversation?.invitationReceiverId;
    // Invitation sender là người cần hỗ trợ; invitation receiver là người cung cấp kỹ năng.
    let providerId = peerId;  // mặc định peer là provider
    let receiverId = user.id; // mặc định mình là receiver
    if (invitationSenderId && invitationReceiverId) {
      providerId = invitationReceiverId;
      receiverId = invitationSenderId;
    }

    setCreatingApt(true);
    try {
      const payload = {
        providerId,
        receiverId,
        invitationId: invitationId || undefined,
        title: aptTitle.trim() || 'Buổi hỗ trợ kỹ năng',
        appointmentDate: aptDate.trim(),
        startTime: `${aptStart.trim()}:00`,
        endTime: `${aptEnd.trim()}:00`,
        meetingType: aptFormat,
        locationOrLink: aptFormat === 'OFFLINE'
          ? (trimmedLocation || 'Gặp mặt trực tiếp')
          : (trimmedLocation || generateHourLinkMeetUrl()),
        timeCreditAmount: parseFloat(aptCredit) || 1,
      };
      const response = await AppointmentApi.create(payload);
      const created = response.data?.data;
      if (created?.id) {
        setConversation(prev => prev ? {
          ...prev,
          activeAppointmentId: created.id,
          activeAppointmentStatus: created.status,
          canCreateAppointment: false,
        } : prev);
      }
      closeCreateAppointmentModal();
      setAptLocation('');
      Alert.alert('Đã gửi đề xuất', 'Buổi học tiếp theo đã được gửi. Hãy đợi người kia xác nhận!', [
        { text: 'OK', style: 'default' }
      ]);
      if (!realtime) await fetchMessages();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể tạo lịch hẹn. Vui lòng thử lại.');
    } finally {
      setCreatingApt(false);
    }
  };

  // ─── Menu đính kèm ──────────────────────────────────────────────────────
  const openAttachMenu = () => {
    if (attachmentPickerInProgress || sending || loading || !canInteract) return;
    setAttachSheetVisible(true);
  };

  const submitAppointmentCancellation = async (reason: string) => {
    if (!cancelAppointmentTarget) return;
    try {
      setCancellingAppointment(true);
      await AppointmentApi.respond(cancelAppointmentTarget.id, { action: 'CANCEL', reason });
      setCancelAppointmentTarget(null);
      setConversation((current) => current ? {
        ...current,
        activeAppointmentId: undefined,
        activeAppointmentStatus: undefined,
        canCreateAppointment: true,
      } : current);
      await fetchMessages();
      Alert.alert('Đã hủy lịch hẹn', 'Lý do hủy đã được gửi cho người còn lại.');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể hủy lịch hẹn.');
    } finally {
      setCancellingAppointment(false);
    }
  };

  // ─── Báo cáo & chặn ─────────────────────────────────────────────────────
  const onLongPressMessage = (msg: ChatMessage) => {
    setMessageActionMsg(msg);
  };

  const submitReport = async () => {
    if (!reportTarget || !reportReason) return;
    setSending(true);
    try {
      await ChatApi.reportMessage(reportTarget.id, {
        reason: reportReason,
        description: reportNote.trim() || undefined,
      });
      setReportTarget(null);
      Alert.alert('Đã gửi báo cáo', 'Quản trị viên sẽ xem xét trong thời gian sớm nhất.');
    } catch (e: any) {
      handleError(e, 'Không gửi được báo cáo. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const confirmBlock = () => {
    setMenuVisible(false);
    if (!conversation || !peerId || isBlockedByMe || blockActionBusy) return;

    Alert.alert(
      'Chặn người dùng',
      `Sau khi chặn, bạn và ${peerName ?? 'người này'} sẽ không gửi được tin nhắn cho nhau nữa.`,
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Chặn',
          style: 'destructive',
          onPress: async () => {
            try {
              setBlockActionBusy(true);
              await ChatApi.blockUser({ userId: peerId });
              setConversation((current) => current ? { ...current, isBlockedByMe: true } : current);
              setInput('');
              setAttachSheetVisible(false);
              setMeetingVisible(false);
              setRescheduleVisible(false);
              setAptModalVisible(false);
              Alert.alert(
                'Đã chặn',
                'Tin nhắn, tệp và đề xuất mới giữa hai bạn đã được khóa. Bạn có thể bỏ chặn ngay tại màn hình này.'
              );
            } catch (e: any) {
              handleError(e, 'Không chặn được người dùng. Vui lòng thử lại.');
            } finally {
              setBlockActionBusy(false);
            }
          },
        },
      ]
    );
  };

  const confirmUnblock = () => {
    setMenuVisible(false);
    if (!conversation || !peerId || !isBlockedByMe || blockActionBusy) return;

    const stillBlockedByOther = hasBlockedMe;
    Alert.alert(
      'Bỏ chặn người dùng',
      stillBlockedByOther
        ? `Bạn sẽ bỏ chặn ${peerName ?? 'người này'}, nhưng chỉ có thể tương tác lại khi họ cũng bỏ chặn bạn.`
        : `Bỏ chặn để khôi phục quyền nhắn tin, gửi tệp và đề xuất với ${peerName ?? 'người này'}?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Bỏ chặn',
          onPress: async () => {
            try {
              setBlockActionBusy(true);
              await ChatApi.unblockUser(peerId);
              setConversation((current) => current ? { ...current, isBlockedByMe: false } : current);
              Alert.alert(
                'Đã bỏ chặn',
                stillBlockedByOther
                  ? 'Bạn đã bỏ chặn phía mình. Các quyền tương tác vẫn tạm khóa vì người kia đang chặn bạn.'
                  : 'Bạn có thể nhắn tin, gửi tệp và đề xuất với người này trở lại.'
              );
            } catch (e: any) {
              handleError(e, 'Không bỏ chặn được người dùng. Vui lòng thử lại.');
            } finally {
              setBlockActionBusy(false);
            }
          },
        },
      ]
    );
  };

  const openDocument = async (url?: string) => {
    await openExternalUrlSafe(url, 'Không mở được tài liệu');
  };

  const markImageFailed = (messageId: string) => {
    setFailedImageIds((current) => new Set(current).add(messageId));
  };

  const retryImage = (messageId: string) => {
    setFailedImageIds((current) => {
      const next = new Set(current);
      next.delete(messageId);
      return next;
    });
  };

  // ─── Render một bong bóng tin nhắn ──────────────────────────────────────
  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    if (item.type === 'SYSTEM') {
      return (
        <View style={styles.systemWrap}>
          <Text style={styles.systemText}>{item.content}</Text>
        </View>
      );
    }

    const isMine = item.senderId !== peerId;

    // Dải ngày — messages sắp xếp mới nhất trước nên so với phần tử kế tiếp
    const next = messages[index + 1]; // Tin nhắn cũ hơn
    const prev = messages[index - 1]; // Tin nhắn mới hơn
    
    const showDate =
      !next ||
      new Date(item.createdAt).toDateString() !== new Date(next.createdAt).toDateString();

    const isNextSame = next && next.senderId === item.senderId && next.type !== 'SYSTEM';
    const isPrevSame = prev && prev.senderId === item.senderId && prev.type !== 'SYSTEM';

    const isRecalled = item.isRecalled || item.recalled;
    
    const bubbleBody = isRecalled ? (
      <>
       <Text style={[styles.msgText, { fontStyle: 'italic', color: colors.textMuted }]}>
         Tin nhắn đã bị thu hồi
       </Text>
       <Text style={[styles.msgTime, { color: colors.textMuted }]}>
         {formatTime(item.createdAt)}
       </Text>
      </>
    ) : (
      <>
        {item.type === 'TEXT' && (
          <Text style={[styles.msgText, isMine && styles.msgTextMine]}>{item.content}</Text>
        )}

        {item.type === 'IMAGE' && (
          <TouchableOpacity
            onPress={() => {
              if (failedImageIds.has(item.id)) {
                retryImage(item.id);
              } else if (item.attachmentUrl) {
                setPreviewImageFailed(false);
                setPreviewImage(item.attachmentUrl);
              }
            }}
          >
            {failedImageIds.has(item.id) || !item.attachmentUrl ? (
              <View style={[styles.msgImage, styles.imageError]}>
                <Ionicons name="image-outline" size={30} color={colors.textMuted} />
                <Text style={styles.imageErrorText}>Không tải được ảnh</Text>
                {!!item.attachmentUrl && <Text style={styles.imageRetryText}>Nhấn để thử lại</Text>}
              </View>
            ) : (
              <Image
                source={{ uri: item.attachmentUrl }}
                style={styles.msgImage}
                onError={() => markImageFailed(item.id)}
              />
            )}
            {!!item.content && (
              <Text style={[styles.msgText, isMine && styles.msgTextMine, { marginTop: 6 }]}>
                {item.content}
              </Text>
            )}
          </TouchableOpacity>
        )}

        {item.type === 'DOCUMENT' && (
          <TouchableOpacity
            style={styles.fileRow}
            onPress={() => void openDocument(item.attachmentUrl)}
          >
            <Ionicons
              name={fileIconOf(item.originalName) as any}
              size={26}
              color={isMine ? '#FFFFFF' : colors.secondary}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.fileName, isMine && styles.msgTextMine]} numberOfLines={1}>
                {item.originalName ?? 'Tài liệu'}
              </Text>
              <Text style={[styles.fileMeta, isMine && { color: '#D1FAE5' }]}>
                {formatBytes(item.fileSize)}
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {item.type === 'LOCATION' && (
          <TouchableOpacity
            style={styles.cardRow}
            onPress={() =>
              void openExternalUrlSafe(
                `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`,
                'Không mở được bản đồ'
              )
            }
          >
            <Ionicons name="location" size={24} color={isMine ? '#FFFFFF' : colors.danger} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.fileName, isMine && styles.msgTextMine]}>
                {item.locationLabel || 'Vị trí được chia sẻ'}
              </Text>
              <Text style={[styles.fileMeta, isMine && { color: '#D1FAE5' }]}>
                Nhấn để mở bản đồ
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {item.type === 'MEETING_LINK' && (
          <TouchableOpacity
            style={styles.cardRow}
            onPress={() =>
              item.meetingLink &&
              void openExternalUrlSafe(item.meetingLink, 'Không mở được phòng họp')
            }
          >
            <Ionicons name="videocam" size={24} color={isMine ? '#FFFFFF' : colors.secondary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.fileName, isMine && styles.msgTextMine]}>
                {getMeetingPlatformLabel(item.meetingLink)}
              </Text>
              <Text
                style={[styles.fileMeta, isMine && { color: '#D1FAE5' }]}
                numberOfLines={1}
              >
                {item.meetingLink}
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {item.type === 'RESCHEDULE_PROPOSAL' && (
          <View style={{ gap: 4 }}>
            <View style={styles.cardRow}>
              <Ionicons name="calendar" size={24} color={isMine ? '#FFFFFF' : colors.warning} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.fileName, isMine && styles.msgTextMine]}>
                  Đề xuất đổi lịch
                </Text>
                <Text style={[styles.fileMeta, isMine && { color: '#D1FAE5' }]}>
                  {item.proposedTime}
                </Text>
              </View>
            </View>
            {!!item.content && (
              <Text style={[styles.msgText, isMine && styles.msgTextMine]}>{item.content}</Text>
            )}
          </View>
        )}

        {item.type === 'APPOINTMENT_CARD' && (() => {
          let aptData: any = {};
          try { aptData = item.appointmentData ? JSON.parse(item.appointmentData) : {}; } catch {}
          const isAwaitingResponse = aptData.status === 'PENDING' || aptData.status === 'RESCHEDULED';
          const canRespond = aptData.proposedById
            ? aptData.proposedById !== user?.id
            : !isMine;
          const endAt = Date.parse(`${aptData.date}T${aptData.end?.slice(0, 8) || '00:00:00'}`);
          const isExpired = Number.isFinite(endAt) && endAt < Date.now();
          const canAccept = canRespond && !isExpired;
          return (
            <View style={{
              backgroundColor: isDark ? colors.surfaceCard : (isMine ? '#F0FDFA' : '#FFFFFF'),
              borderRadius: 12, padding: 12, minWidth: 220,
              borderWidth: 1, borderColor: isMine ? (isDark ? 'rgba(45,212,191,0.45)' : '#14B8A6') : colors.border
            }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                <Ionicons name="calendar" size={18} color={colors.secondary} style={{ marginRight: 6 }} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary, flex: 1 }} numberOfLines={2}>
                  {aptData.title || 'Lịch hẹn mới'}
                </Text>
              </View>
              <View style={{ gap: 4, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="calendar-outline" size={13} color={colors.secondary} />
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    {aptData.date} · {aptData.start?.slice(0,5)} → {aptData.end?.slice(0,5)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name={aptData.meetingType === 'ONLINE' ? 'videocam-outline' : 'location-outline'} size={13} color={colors.secondary} />
                  <Text style={{ fontSize: 12, color: colors.textSecondary }} numberOfLines={1}>
                    {aptData.meetingType === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}{aptData.locationOrLink ? ` · ${aptData.locationOrLink}` : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="time-outline" size={13} color={colors.secondary} />
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                    {aptData.timeCreditAmount} Time Credit
                  </Text>
                </View>
              </View>
              {isAwaitingResponse && canAccept && item.appointmentId && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    style={{ flex: 1, backgroundColor: '#0D9488', borderRadius: 8, paddingVertical: 7, alignItems: 'center' }}
                    onPress={async () => {
                      if (aptData.meetingType === 'ONLINE' && !/^https?:\/\//i.test(aptData.locationOrLink || '')) {
                        Alert.alert('Thiếu link họp', 'Mở chi tiết lịch hẹn để bổ sung link trước khi chấp nhận.', [
                          { text: 'Để sau', style: 'cancel' },
                          { text: 'Mở chi tiết', onPress: () => router.push(`/appointment/${item.appointmentId}` as any) },
                        ]);
                        return;
                      }
                      try {
                        await AppointmentApi.respond(item.appointmentId!.toString(), { action: 'CONFIRM' });
                        await fetchMessages();
                        Alert.alert('Đã xác nhận', 'Lịch hẹn đã được xác nhận thành công!');
                      } catch (e: any) {
                        Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể xác nhận lịch hẹn.');
                      }
                    }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>✓ Đồng ý</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1, backgroundColor: isDark ? 'rgba(220,38,38,0.18)' : '#FEE2E2', borderRadius: 8, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA' }}
                    onPress={() => {
                      setCancelAppointmentTarget({
                        id: item.appointmentId!.toString(),
                        title: aptData.title || 'Lịch hẹn',
                      });
                    }}
                  >
                    <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 12 }}>✗ Từ chối</Text>
                  </TouchableOpacity>
                </View>
              )}
              {isAwaitingResponse && !canAccept && (
                <View style={{ backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7', borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#FBBF24' : '#B45309' }}>
                    {isExpired ? 'Đã quá giờ · mở chi tiết để đổi lịch' : 'Đang chờ người còn lại phản hồi'}
                  </Text>
                </View>
              )}
              {!isAwaitingResponse && (
                <View style={{ backgroundColor: aptData.status === 'CONFIRMED' ? (isDark ? 'rgba(16,185,129,0.18)' : '#DCFCE7') : (isDark ? 'rgba(220,38,38,0.18)' : '#FEE2E2'), borderRadius: 6, paddingVertical: 4, paddingHorizontal: 8, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: aptData.status === 'CONFIRMED' ? (isDark ? '#34D399' : '#15803D') : colors.danger }}>
                    {aptData.status === 'CONFIRMED' ? '✓ Đã xác nhận' : aptData.status === 'CANCELLED' ? '✗ Đã hủy' : aptData.status}
                  </Text>
                </View>
              )}
              {item.appointmentId && (
                <TouchableOpacity
                  style={{ marginTop: 8, backgroundColor: isDark ? colors.surfaceContainer : (isMine ? '#CCFBF1' : '#F1F5F9'), borderRadius: 6, paddingVertical: 6, alignItems: 'center' }}
                  onPress={() => {
                    setSelectedAptDetails(aptData);
                    setAptDetailsModalVisible(true);
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: isMine ? colors.secondary : colors.textSecondary }}>Xem chi tiết</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })()}

        <Text style={[styles.msgTime, isMine && styles.msgTimeMine]}>
          {formatTime(item.createdAt)}
        </Text>
      </>
    );

    return (
      <>
        {showDate && (
          <View style={styles.dateWrap}>
            <Text style={styles.dateText}>{formatDateSeparator(item.createdAt)}</Text>
          </View>
        )}

        <View style={[styles.msgRow, isMine ? styles.msgRowMine : styles.msgRowTheirs]}>
          {!isMine && (
            <View style={{ width: 28 }}>
              {!isPrevSame && (
                <TouchableOpacity onPress={() => setProfileVisible(true)} activeOpacity={0.7}>
                  <Avatar
                    uri={item.senderAvatarUrl || peerAvatar}
                    name={item.senderName || peerName}
                    size={28}
                  />
                </TouchableOpacity>
              )}
            </View>
          )}

          <TouchableOpacity
            activeOpacity={0.9}
            onLongPress={() => onLongPressMessage(item)}
            style={{ maxWidth: '78%' }}
          >
            {isMine ? (
              (!isRecalled && ((item.type === 'IMAGE' && !item.content) || item.type === 'APPOINTMENT_CARD')) ? (
                <View style={[styles.bubble, styles.bubbleMine, { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: 'transparent' }]}>
                  {bubbleBody}
                </View>
              ) : (
                <LinearGradient
                  colors={
                    isRecalled
                      ? (isDark ? [colors.surfaceContainer, colors.surfaceContainer] : ['#F1F5F9', '#F1F5F9'])
                      : (isDark ? ['#0F766E', '#047857'] : [colors.secondary, colors.primary])
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.bubble, { borderTopRightRadius: isNextSame ? 4 : 18, borderBottomRightRadius: isPrevSame ? 4 : 18 }]}
                >
                  {bubbleBody}
                </LinearGradient>
              )
            ) : (
              <View style={[
                styles.bubble, 
                styles.bubbleTheirs, 
                (!isRecalled && ((item.type === 'IMAGE' && !item.content) || item.type === 'APPOINTMENT_CARD')) ? { paddingHorizontal: 0, paddingVertical: 0, borderWidth: 0, backgroundColor: 'transparent' } : {},
                { borderTopLeftRadius: isNextSame ? 4 : 18, borderBottomLeftRadius: isPrevSame ? 4 : 18 }
              ]}>
                {bubbleBody}
              </View>
            )}
          </TouchableOpacity>
        </View>
      </>
    );
  };

  // ─── UI ─────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Header ─────────────────────────────────────────────── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/chat')} style={styles.headerBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>

        {/* Bấm vào avatar hoặc tên để xem hồ sơ chi tiết */}
        <TouchableOpacity
          style={styles.headerPerson}
          activeOpacity={0.6}
          onPress={() => setProfileVisible(true)}
        >
          <Avatar uri={peerAvatar} name={peerName} size={38} showDot />

          <View style={{ flex: 1 }}>
            <View style={styles.headerNameRow}>
              <Text style={styles.headerName} numberOfLines={1}>
                {peerName ?? 'Cuộc trò chuyện'}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>
              {peerSkill || (realtime ? 'Đang hoạt động' : 'Chế độ ngoại tuyến')}
            </Text>
          </View>
        </TouchableOpacity>

        {!isCommunityChat && (
          <TouchableOpacity
            style={[styles.headerBtn, !canOpenAppointment && styles.controlDisabled]}
            onPress={openCreateAppointmentModal}
            disabled={!canOpenAppointment}
          >
            <Ionicons
              name={conversation?.activeAppointmentId ? 'calendar' : 'calendar-outline'}
              size={23}
              color={colors.primary}
            />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.headerBtn, !canInteract && styles.controlDisabled]}
          onPress={() => setMeetingVisible(true)}
          disabled={!canInteract}
        >
          <Ionicons name="videocam-outline" size={23} color={colors.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerBtn} onPress={() => setMenuVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* ── Danh sách tin nhắn ─────────────────────────────────── */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            inverted
            contentContainerStyle={{ paddingVertical: 12, paddingHorizontal: 12 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>
                  Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên!
                </Text>
              </View>
            }
          />
        )}

        {/* ── Ô soạn tin / trạng thái chặn ─────────────────────── */}
        {interactionBlocked ? (
          <View style={styles.blockedNotice}>
            <View style={styles.blockedNoticeIcon}>
              <Ionicons name="shield-outline" size={20} color={colors.danger} />
            </View>
            <View style={styles.blockedNoticeBody}>
              <Text style={styles.blockedNoticeTitle}>
                {isBlockedByMe
                  ? (hasBlockedMe ? 'Hai bạn đang chặn nhau' : 'Bạn đã chặn người dùng này')
                  : 'Bạn không thể tương tác với người này'}
              </Text>
              <Text style={styles.blockedNoticeText}>
                {isBlockedByMe
                  ? (hasBlockedMe
                      ? 'Bỏ chặn phía bạn trước. Tin nhắn chỉ mở lại khi người kia cũng bỏ chặn.'
                      : 'Bỏ chặn để nhắn tin, gửi tệp và đề xuất trở lại.')
                  : 'Người này đang chặn bạn nên tin nhắn và đề xuất mới tạm thời bị khóa.'}
              </Text>
            </View>
            {isBlockedByMe && (
              <TouchableOpacity
                style={[styles.noticeUnblockButton, blockActionBusy && styles.controlDisabled]}
                onPress={confirmUnblock}
                disabled={blockActionBusy}
              >
                {blockActionBusy ? (
                  <ActivityIndicator size="small" color={colors.secondary} />
                ) : (
                  <Text style={styles.noticeUnblockText}>Bỏ chặn</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.composer}>
            <TouchableOpacity
              onPress={openAttachMenu}
              style={styles.attachBtn}
              disabled={sending || pickerBusy || loading || !canInteract}
            >
              <Ionicons name="attach" size={24} color={colors.textMuted} />
            </TouchableOpacity>
            <TextInput
              style={styles.composerInput}
              placeholder="Nhập tin nhắn..."
              placeholderTextColor={colors.textMuted}
              value={input}
              onChangeText={setInput}
              editable={canInteract}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity
              onPress={sendText}
              style={[styles.sendBtn, (!input.trim() || !canInteract) && styles.sendBtnDisabled]}
              disabled={!input.trim() || sending || !canInteract}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name="send"
                  size={20}
                  color={input.trim() && canInteract ? colors.primary : colors.textMuted}
                />
              )}
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* ── Modal Chi tiết lịch hẹn ────────────────────────────────────── */}
      <CancelAppointmentModal
        visible={cancelAppointmentTarget !== null}
        appointmentTitle={cancelAppointmentTarget?.title}
        loading={cancellingAppointment}
        submitLabel="Xác nhận từ chối"
        onClose={() => setCancelAppointmentTarget(null)}
        onSubmit={submitAppointmentCancellation}
      />

      <Modal visible={aptDetailsModalVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setAptDetailsModalVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.sheetTitle}>Thông tin chi tiết</Text>
            {selectedAptDetails && (
              <ScrollView style={{ marginTop: 16, maxHeight: 400 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 }}>
                  {selectedAptDetails.title || 'Lịch hẹn'}
                </Text>
                
                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>Ngày hẹn:</Text>
                  <Text style={{ flex: 2, color: colors.textPrimary, fontSize: 14, fontWeight: '500' }}>{selectedAptDetails.date}</Text>
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>Thời gian:</Text>
                  <Text style={{ flex: 2, color: colors.textPrimary, fontSize: 14, fontWeight: '500' }}>{selectedAptDetails.start?.slice(0,5)} - {selectedAptDetails.end?.slice(0,5)}</Text>
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>Hình thức:</Text>
                  <Text style={{ flex: 2, color: colors.textPrimary, fontSize: 14, fontWeight: '500' }}>{selectedAptDetails.meetingType === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}</Text>
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>{selectedAptDetails.meetingType === 'ONLINE' ? 'Link/Phòng:' : 'Địa điểm:'}</Text>
                  <Text style={{ flex: 2, color: colors.textPrimary, fontSize: 14, fontWeight: '500' }} selectable>{selectedAptDetails.locationOrLink || 'Chưa cung cấp'}</Text>
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>Tín dụng:</Text>
                  <Text style={{ flex: 2, color: colors.textPrimary, fontSize: 14, fontWeight: '500' }}>{selectedAptDetails.timeCreditAmount} Time Credit</Text>
                </View>

                <View style={{ flexDirection: 'row', marginBottom: 8 }}>
                  <Text style={{ flex: 1, color: colors.textMuted, fontSize: 14 }}>Trạng thái:</Text>
                  <Text style={{ flex: 2, color: selectedAptDetails.status === 'CONFIRMED' ? (isDark ? '#34D399' : '#15803D') : (selectedAptDetails.status === 'CANCELLED' ? colors.danger : colors.textPrimary), fontSize: 14, fontWeight: '700' }}>
                    {selectedAptDetails.status === 'PENDING' ? 'Chờ xác nhận' :
                     selectedAptDetails.status === 'CONFIRMED' ? 'Đã xác nhận' :
                     selectedAptDetails.status === 'UPCOMING' ? 'Sắp diễn ra' :
                     selectedAptDetails.status === 'IN_PROGRESS' ? 'Đang diễn ra' :
                     selectedAptDetails.status === 'COMPLETED' ? 'Đã hoàn thành' :
                     selectedAptDetails.status === 'CANCELLED' ? 'Đã hủy' :
                     selectedAptDetails.status === 'DISPUTED' ? 'Đang tranh chấp' :
                     selectedAptDetails.status === 'RESCHEDULED' ? 'Đổi lịch' :
                     selectedAptDetails.status}
                  </Text>
                </View>

                {!!selectedAptDetails.cancelReason && (
                  <View style={{ marginTop: 8, padding: 12, borderRadius: 10, backgroundColor: isDark ? 'rgba(220,38,38,0.16)' : '#FEF2F2', borderWidth: 1, borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA' }}>
                    <Text style={{ color: isDark ? '#FCA5A5' : '#991B1B', fontSize: 13, fontWeight: '700', marginBottom: 5 }}>
                      Thông tin phản hồi
                    </Text>
                    <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 19 }}>
                      <Text style={{ fontWeight: '700' }}>Lý do hủy: </Text>
                      {selectedAptDetails.cancelReason}
                    </Text>
                  </View>
                )}
              </ScrollView>
            )}
            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnPrimary]}
                onPress={() => setAptDetailsModalVisible(false)}
              >
                <Text style={styles.sheetBtnPrimaryText}>Đóng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Menu ⋮ ─────────────────────────────────────────────── */}
      <Modal visible={menuVisible} transparent animationType="fade">
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setMenuVisible(false)}
        >
          <View style={styles.menuSheet}>
            <View style={styles.modalHandle} />
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                setProfileVisible(true);
              }}
            >
              <Ionicons name="person-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Xem hồ sơ</Text>
            </TouchableOpacity>
            {!isCommunityChat && (
              <>
                <TouchableOpacity
                  style={[styles.menuItem, !canOpenAppointment && styles.controlDisabled]}
                  disabled={!canOpenAppointment}
                  onPress={() => {
                    setMenuVisible(false);
                    openCreateAppointmentModal();
                  }}
                >
                  <Ionicons name="calendar" size={22} color={colors.primary} />
                  <Text style={[styles.menuText, { color: colors.primary, fontWeight: '700' }]}>
                    {conversation?.activeAppointmentId ? 'Xem lịch hẹn hiện tại' : 'Tạo buổi học tiếp theo'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, !canInteract && styles.controlDisabled]}
                  disabled={!canInteract}
                  onPress={() => {
                    setMenuVisible(false);
                    setRescheduleVisible(true);
                  }}
                >
                  <Ionicons name="calendar-outline" size={22} color={colors.textPrimary} />
                  <Text style={styles.menuText}>Đề xuất đổi lịch</Text>
                </TouchableOpacity>
              </>
            )}
            {isBlockedByMe ? (
              <TouchableOpacity
                style={[styles.menuItem, (!conversation || blockActionBusy) && styles.controlDisabled]}
                onPress={confirmUnblock}
                disabled={!conversation || blockActionBusy}
              >
                <Ionicons name="lock-open-outline" size={22} color={colors.secondary} />
                <Text style={[styles.menuText, { color: colors.secondary }]}>Bỏ chặn người dùng</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.menuItem, (!conversation || blockActionBusy) && styles.controlDisabled]}
                onPress={confirmBlock}
                disabled={!conversation || blockActionBusy}
              >
                <Ionicons name="ban-outline" size={22} color={colors.danger} />
                <Text style={[styles.menuText, { color: colors.danger }]}>Chặn người dùng</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity 
              style={styles.menuItem} 
              onPress={() => {
                setMenuVisible(false);
                router.push({ pathname: '/report/create', params: { targetId: peerId, targetType: 'USER' } });
              }}
            >
              <Ionicons name="alert-circle-outline" size={22} color={colors.danger} />
              <Text style={[styles.menuText, { color: colors.danger }]}>Báo cáo người dùng</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Bottom sheet: báo cáo tin nhắn ─────────────────────── */}
      <Modal visible={!!reportTarget} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.sheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.sheetTitle}>Báo cáo tin nhắn</Text>
            <Text style={styles.sheetDesc}>Chọn lý do để quản trị viên xem xét</Text>

            {REPORT_REASONS.map((r) => (
              <TouchableOpacity
                key={r.value}
                style={[styles.reasonRow, reportReason === r.value && styles.reasonRowActive]}
                onPress={() => setReportReason(r.value)}
              >
                <Ionicons
                  name={r.icon as any}
                  size={20}
                  color={reportReason === r.value ? colors.primary : colors.textMuted}
                />
                <Text
                  style={[styles.reasonText, reportReason === r.value && styles.reasonTextActive]}
                >
                  {r.label}
                </Text>
              </TouchableOpacity>
            ))}

            {reportReason === 'OTHER' && (
              <TextInput
                style={styles.sheetInput}
                placeholder="Mô tả chi tiết vấn đề..."
                placeholderTextColor={colors.textMuted}
                value={reportNote}
                onChangeText={setReportNote}
                multiline
                textAlignVertical="top"
              />
            )}

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={() => setReportTarget(null)}
              >
                <Text style={styles.sheetBtnGhostText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnPrimary, !reportReason && { opacity: 0.5 }]}
                onPress={submitReport}
                disabled={!reportReason || sending}
              >
                <Text style={styles.sheetBtnPrimaryText}>Gửi báo cáo</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Bottom sheet: đề xuất đổi lịch ─────────────────────── */}
      <Modal visible={rescheduleVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.sheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.sheetTitle}>Đề xuất đổi lịch</Text>
            <Text style={styles.sheetDesc}>
              Thời gian đề xuất sẽ được gửi vào cuộc trò chuyện và cập nhật vào lời mời
            </Text>
            <TextInput
              style={styles.sheetInput}
              placeholder="VD: Tối thứ Bảy 19:00"
              placeholderTextColor={colors.textMuted}
              value={rescheduleTime}
              onChangeText={setRescheduleTime}
            />
            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={() => setRescheduleVisible(false)}
              >
                <Text style={styles.sheetBtnGhostText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.sheetBtn,
                  styles.sheetBtnPrimary,
                  !rescheduleTime.trim() && { opacity: 0.5 },
                ]}
                onPress={submitReschedule}
                disabled={!rescheduleTime.trim() || sending}
              >
                <Text style={styles.sheetBtnPrimaryText}>Gửi đề xuất</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Bottom sheet: Đính kèm (Messenger style) ─────────────────────── */}
      <Modal visible={attachSheetVisible} transparent animationType="slide">
        <TouchableOpacity
          style={styles.overlay}
          activeOpacity={1}
          onPress={() => setAttachSheetVisible(false)}
        >
          <View style={styles.sheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.sheetTitle}>Thêm nội dung</Text>
            
            <View style={{ marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 20, justifyContent: 'center' }}>
              <TouchableOpacity
                style={[styles.attachOption, pickerBusy && { opacity: 0.45 }]}
                disabled={pickerBusy || sending}
                onPress={() => void sendImage()}
              >
                <View style={[styles.attachOptionIcon, { backgroundColor: isDark ? 'rgba(2,132,199,0.2)' : '#E0F2FE' }]}>
                  <Ionicons name="image" size={26} color={isDark ? '#38BDF8' : '#0284C7'} />
                </View>
                <Text style={styles.attachOptionText}>Hình ảnh</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.attachOption, pickerBusy && { opacity: 0.45 }]}
                disabled={pickerBusy || sending}
                onPress={() => void sendDocument()}
              >
                <View style={[styles.attachOptionIcon, { backgroundColor: isDark ? 'rgba(147,51,234,0.2)' : '#F3E8FF' }]}>
                  <Ionicons name="document-text" size={26} color={isDark ? '#C084FC' : '#9333EA'} />
                </View>
                <Text style={styles.attachOptionText}>Tài liệu</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachOption} onPress={() => { setAttachSheetVisible(false); sendLocation(); }}>
                <View style={[styles.attachOptionIcon, { backgroundColor: isDark ? 'rgba(22,163,74,0.2)' : '#DCFCE7' }]}>
                  <Ionicons name="location" size={26} color={isDark ? '#4ADE80' : '#16A34A'} />
                </View>
                <Text style={styles.attachOptionText}>Vị trí</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachOption} onPress={() => { setAttachSheetVisible(false); setMeetingVisible(true); }}>
                <View style={[styles.attachOptionIcon, { backgroundColor: isDark ? 'rgba(234,88,12,0.2)' : '#FFEDD5' }]}>
                  <Ionicons name="videocam" size={26} color={isDark ? '#FB923C' : '#EA580C'} />
                </View>
                <Text style={styles.attachOptionText}>Phòng họp</Text>
              </TouchableOpacity>

              {!isCommunityChat && (
                <TouchableOpacity style={styles.attachOption} onPress={() => { setAttachSheetVisible(false); openCreateAppointmentModal(); }}>
                  <View style={[styles.attachOptionIcon, { backgroundColor: isDark ? 'rgba(202,138,4,0.2)' : '#FEF9C3' }]}>
                    <Ionicons name="calendar" size={26} color={isDark ? '#FACC15' : '#CA8A04'} />
                  </View>
                  <Text style={styles.attachOptionText}>
                    {conversation?.activeAppointmentId ? 'Xem lịch' : 'Buổi tiếp'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Modal Tùy chỉnh tin nhắn (Xóa, Thu hồi, Copy) ─────────────────── */}
      <Modal visible={!!messageActionMsg} transparent animationType="fade">
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMessageActionMsg(null)}>
          <View style={styles.menuSheet}>
            <View style={styles.modalHandle} />
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                if (messageActionMsg?.content) {
                  Clipboard.setStringAsync(messageActionMsg.content);
                  Alert.alert('Đã sao chép');
                }
                setMessageActionMsg(null);
              }}
            >
              <Ionicons name="copy-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Sao chép nội dung</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuItem}
              onPress={async () => {
                const msgId = messageActionMsg?.id;
                setMessageActionMsg(null);
                if (!msgId) return;
                try {
                  await ChatApi.deleteMessageForMe(msgId);
                  hiddenMsgIds.current.add(msgId); // Lưu local — Firebase listener sẽ lọc bỏ
                  setMessages(prev => prev.filter(m => m.id !== msgId));
                } catch (e) {
                  Alert.alert('Lỗi', 'Không thể xóa tin nhắn.');
                }
              }}
            >
              <Ionicons name="trash-bin-outline" size={22} color={colors.textPrimary} />
              <Text style={styles.menuText}>Xóa ở phía tôi</Text>
            </TouchableOpacity>

            {messageActionMsg?.senderId === user?.id && !(messageActionMsg?.isRecalled || messageActionMsg?.recalled) && (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={async () => {
                  const msgId = messageActionMsg?.id;
                  setMessageActionMsg(null);
                  if (!msgId) return;
                  try {
                    await ChatApi.recallMessage(msgId);
                    recalledMsgIds.current.add(msgId); // Lưu local — Firebase listener sẽ áp dụng
                    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, isRecalled: true, content: 'Tin nhắn đã bị thu hồi' } : m));
                  } catch (e: any) {
                    Alert.alert('Lỗi', e?.response?.data?.message || 'Không thể thu hồi tin nhắn.');
                  }
                }}
              >
                <Ionicons name="arrow-undo-outline" size={22} color={colors.danger} />
                <Text style={[styles.menuText, { color: colors.danger }]}>Thu hồi tin nhắn</Text>
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Modal Đặt lịch (Appointment Modal) ───────────────────────────────── */}
      <Modal visible={meetingVisible} transparent animationType="slide">
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.sheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.sheetTitle}>Gửi link phòng họp</Text>
            <Text style={styles.sheetDesc}>Dán link Google Meet, Zoom hoặc nền tảng bạn dùng</Text>
            <TextInput
              style={styles.sheetInput}
              placeholder="https://meet.google.com/..."
              placeholderTextColor={colors.textMuted}
              value={meetingLink}
              onChangeText={setMeetingLink}
              autoCapitalize="none"
              keyboardType="url"
            />
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                backgroundColor: isDark ? 'rgba(37,99,235,0.16)' : '#EFF6FF',
                padding: 10, borderRadius: 10, borderWidth: 1,
                borderColor: isDark ? 'rgba(96,165,250,0.4)' : '#93C5FD', marginBottom: 14,
              }}
              onPress={() => setMeetingLink(generateHourLinkMeetUrl())}
            >
              <Ionicons name="sparkles-outline" size={16} color={isDark ? '#93C5FD' : '#2563EB'} />
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: isDark ? '#93C5FD' : '#2563EB' }}>
                Tạo phòng HourLink Meet nhanh
              </Text>
            </TouchableOpacity>
            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={() => setMeetingVisible(false)}
              >
                <Text style={styles.sheetBtnGhostText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.sheetBtn,
                  styles.sheetBtnPrimary,
                  !meetingLink.trim() && { opacity: 0.5 },
                ]}
                onPress={sendMeetingLink}
                disabled={!meetingLink.trim() || sending}
              >
                <Text style={styles.sheetBtnPrimaryText}>Gửi link</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Hồ sơ người đang trò chuyện ────────────────────────── */}
      <UserProfileSheet
        visible={profileVisible}
        userId={peerId}
        onClose={() => setProfileVisible(false)}
      />

      {/* ── Xem ảnh toàn màn hình ──────────────────────────────── */}
      <Modal visible={!!previewImage} transparent animationType="fade">
        <View style={styles.imageOverlay}>
          <TouchableOpacity style={styles.imageClose} onPress={() => setPreviewImage(null)}>
            <Ionicons name="close" size={30} color="#FFFFFF" />
          </TouchableOpacity>
          {!!previewImage && !previewImageFailed && (
            <Image
              source={{ uri: previewImage }}
              style={{ width: '95%', height: '80%' }}
              resizeMode="contain"
              onError={() => setPreviewImageFailed(true)}
            />
          )}
          {!!previewImage && previewImageFailed && (
            <View style={styles.previewImageError}>
              <Ionicons name="image-outline" size={48} color="#CBD5E1" />
              <Text style={styles.previewImageErrorText}>Không tải được ảnh này</Text>
              <TouchableOpacity
                style={styles.previewImageRetry}
                onPress={() => setPreviewImageFailed(false)}
              >
                <Text style={styles.previewImageRetryText}>Thử lại</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      {/* ── Bottom sheet: Tạo Lịch Hẹn Nhanh ─────────────────────── */}
      <Modal
        visible={aptModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCreateAppointmentModal}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.sheet, styles.appointmentSheet]}>
            <View style={styles.modalHandle} />
            <View style={styles.appointmentHeader}>
              <Text style={styles.sheetTitle}>Đề xuất lịch hẹn</Text>
              <TouchableOpacity
                onPress={closeCreateAppointmentModal}
                style={styles.appointmentCloseButton}
                accessibilityRole="button"
                accessibilityLabel="Đóng đề xuất lịch hẹn"
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.sheetDesc}>Điền thông tin bên dưới, người kia sẽ thấy và có thể phản hồi trong chat</Text>

            <ScrollView
              ref={appointmentFormScrollRef}
              style={styles.appointmentFormScroll}
              contentContainerStyle={styles.appointmentFormContent}
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              onLayout={() => {
                if (appointmentLocationFocusedRef.current) revealAppointmentLocation();
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 4 }}>Tiêu đề *</Text>
              <TextInput
                style={[styles.sheetInput, { marginBottom: 12 }]}
                placeholder="VD: Học lập trình Java buổi 1..."
                placeholderTextColor={colors.textMuted}
                value={aptTitle}
                onChangeText={setAptTitle}
              />

            {/* Chọn Ngày */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>Ngày hẹn *</Text>
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10,
                borderWidth: 1.5, borderColor: colors.secondary, backgroundColor: isDark ? 'rgba(45,212,191,0.12)' : '#F0FDFA', marginBottom: 12
              }}
              onPress={() => setPickerMode('date')}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="calendar-outline" size={20} color={colors.secondary} style={{ marginRight: 10 }} />
                <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>{aptDate || 'Chọn ngày'}</Text>
              </View>
              <Ionicons name="chevron-down" size={20} color={colors.secondary} />
            </TouchableOpacity>

            {/* Chọn Time Credit */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>Số Time Credit (1 TC = 1 giờ) *</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
              {CREDIT_OPTIONS.map((opt) => {
                const active = aptCredit === opt.tc;
                return (
                  <TouchableOpacity
                    key={opt.tc}
                    style={{
                      flex: 1, paddingVertical: 8, borderRadius: 10,
                      borderWidth: 1.5, borderColor: active ? '#0D9488' : colors.border,
                      backgroundColor: active ? '#0D9488' : (isDark ? colors.surfaceContainer : '#F8FAFC'),
                      alignItems: 'center'
                    }}
                    onPress={() => {
                      setAptCredit(opt.tc);
                      updateEndTime(aptStart, opt.tc);
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: 'bold', color: active ? '#fff' : colors.textPrimary }}>{opt.label}</Text>
                    <Text style={{ fontSize: 10, color: active ? '#CCFBF1' : colors.textMuted }}>{opt.desc}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Chọn Khung Giờ */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>Khung giờ bắt đầu *</Text>
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10,
                borderWidth: 1.5, borderColor: colors.secondary, backgroundColor: isDark ? 'rgba(45,212,191,0.12)' : '#F0FDFA', marginBottom: 8
              }}
              onPress={() => setPickerMode('time')}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="time-outline" size={20} color={colors.secondary} style={{ marginRight: 10 }} />
                <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.textPrimary }}>{aptStart || 'Chọn giờ'}</Text>
              </View>
              <Ionicons name="chevron-down" size={20} color={colors.secondary} />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? 'rgba(45,212,191,0.12)' : '#F0FDFA', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: isDark ? 'rgba(45,212,191,0.35)' : '#CCFBF1', marginBottom: 12 }}>
              <Ionicons name="time" size={16} color={colors.secondary} style={{ marginRight: 8 }} />
              <Text style={{ fontSize: 12, color: colors.textPrimary }}>
                Khung giờ: <Text style={{ fontWeight: 'bold', color: colors.secondary }}>{aptStart} ➔ {aptEnd}</Text> ({aptCredit} TC)
              </Text>
            </View>
            <PartnerAvailabilityPanel
              partnerId={peerId}
              partnerName={peerName}
              selectedDate={aptDate}
              selectedStartTime={aptStart}
              selectedEndTime={aptEnd}
              preferredDurationHours={parseFloat(aptCredit) || 1}
              onSelectSlot={(pickedStart, pickedEnd, pickedHours) => {
                setAptStart(pickedStart);
                setAptEnd(pickedEnd);
                setAptCredit(String(pickedHours));
              }}
            />

            {/* Chọn Hình Thức */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>Hình thức gặp mặt *</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {(['ONLINE', 'OFFLINE'] as const).map((fmt) => {
                const active = aptFormat === fmt;
                return (
                  <TouchableOpacity
                    key={fmt}
                    style={{
                      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                      paddingVertical: 10, borderRadius: 10, gap: 6,
                      borderWidth: 1.5, borderColor: active ? colors.secondary : colors.border,
                      backgroundColor: active ? (isDark ? 'rgba(45,212,191,0.14)' : '#F0FDFA') : (isDark ? colors.surfaceContainer : '#F8FAFC'),
                    }}
                    onPress={() => {
                      setAptFormat(fmt);
                      setAptLocation('');
                    }}
                  >
                    <Ionicons name={fmt === 'ONLINE' ? 'videocam-outline' : 'location-outline'} size={16} color={active ? colors.secondary : colors.textMuted} />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: active ? colors.secondary : colors.textMuted }}>
                      {fmt === 'ONLINE' ? 'Trực tuyến' : 'Trực tiếp'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Link họp / Địa điểm */}
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 }}>
              {aptFormat === 'ONLINE' ? 'Link họp (để trống để tự tạo HourLink Meet)' : 'Địa điểm gặp mặt'}
            </Text>
            <TextInput
              style={[styles.sheetInput, { marginBottom: 8 }]}
              placeholder={aptFormat === 'ONLINE' ? 'https://meet.google.com/...' : 'Nhà sách, quán café, trường... (không bắt buộc)'}
              placeholderTextColor={colors.textMuted}
              value={aptLocation}
              onChangeText={setAptLocation}
              autoCapitalize="none"
              keyboardType={aptFormat === 'ONLINE' ? 'url' : 'default'}
              returnKeyType="done"
              onFocus={() => {
                appointmentLocationFocusedRef.current = true;
                revealAppointmentLocation();
              }}
              onBlur={() => {
                appointmentLocationFocusedRef.current = false;
              }}
              onSubmitEditing={Keyboard.dismiss}
            />
            {aptFormat === 'ONLINE' && (
              <TouchableOpacity
                style={{
                  flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                  backgroundColor: isDark ? 'rgba(37,99,235,0.16)' : '#EFF6FF',
                  padding: 10, borderRadius: 8, borderWidth: 1,
                  borderColor: isDark ? 'rgba(96,165,250,0.4)' : '#93C5FD', marginBottom: 16,
                }}
                onPress={() => setAptLocation(generateHourLinkMeetUrl())}
              >
                <Ionicons name="sparkles-outline" size={17} color={isDark ? '#93C5FD' : '#2563EB'} />
                <Text style={{ fontSize: 13.5, fontWeight: '600', color: isDark ? '#93C5FD' : '#2563EB' }}>
                  Tạo phòng HourLink Meet
                </Text>
              </TouchableOpacity>
            )}
            {aptFormat === 'OFFLINE' && (
              <TouchableOpacity 
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? 'rgba(45,212,191,0.12)' : '#F0FDFA', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.secondary, marginBottom: 16 }}
                onPress={() => setMapPickerVisible(true)}
              >
                <Ionicons name="map-outline" size={18} color={colors.secondary} style={{ marginRight: 6 }} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: colors.secondary }}>Chọn trên bản đồ</Text>
              </TouchableOpacity>
            )}
            </ScrollView>

            <View style={[styles.sheetActions, styles.appointmentSheetActions]}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnGhost]}
                onPress={closeCreateAppointmentModal}
              >
                <Text style={styles.sheetBtnGhostText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnPrimary, creatingApt && { opacity: 0.6 }]}
                onPress={submitCreateAppointment}
                disabled={creatingApt}
              >
                {creatingApt ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.sheetBtnPrimaryText}>Xác nhận tạo</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>

        <DateTimePickerModal
          visible={pickerMode !== null}
          mode={pickerMode || 'date'}
          initialValue={pickerMode === 'date' ? aptDate : aptStart}
          onClose={() => setPickerMode(null)}
          onSelect={(val) => {
            if (pickerMode === 'date') {
              setAptDate(val);
            } else {
              setAptStart(val);
              updateEndTime(val, aptCredit);
            }
          }}
        />

        {/* Map Picker Modal (Bên trong Modal Lịch hẹn để không bị đè) */}
        <MapPickerModal 
          visible={mapPickerVisible}
          onClose={() => setMapPickerVisible(false)}
          onSelect={(address) => setAptLocation(address)}
        />
      </Modal>
    </SafeAreaView>

  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  headerPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  headerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  headerName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, flexShrink: 1 },
  headerSub: { fontSize: 12, color: colors.primary },
  controlDisabled: { opacity: 0.45 },

  // Dải ngày
  dateWrap: { alignItems: 'center', marginVertical: 10 },
  dateText: {
    fontSize: 11,
    color: colors.textMuted,
    backgroundColor: isDark ? colors.surfaceContainer : '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },

  // Tin hệ thống
  systemWrap: { alignItems: 'center', marginVertical: 10, paddingHorizontal: 30 },
  systemText: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    backgroundColor: isDark ? 'rgba(59,130,246,0.16)' : '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    lineHeight: 18,
  },

  // Bong bóng
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 10 },
  msgRowMine: { justifyContent: 'flex-end' },
  msgRowTheirs: { justifyContent: 'flex-start' },

  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleMine: { borderBottomRightRadius: 6 },
  bubbleTheirs: {
    backgroundColor: colors.surfaceCard,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  msgText: { fontSize: 14, color: colors.textPrimary, lineHeight: 20 },
  msgTextMine: { color: '#FFFFFF' },
  msgTime: { fontSize: 10, color: colors.textMuted, alignSelf: 'flex-end', marginTop: 4 },
  msgTimeMine: { color: '#D1FAE5' },

  msgImage: { width: 210, height: 210, borderRadius: 12, backgroundColor: isDark ? colors.surfaceContainer : '#E2E8F0' },
  imageError: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 },
  imageErrorText: { marginTop: 8, fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  imageRetryText: { marginTop: 3, fontSize: 11, color: colors.secondary },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190 },
  fileName: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  fileMeta: { fontSize: 11, color: colors.textMuted, marginTop: 1 },

  emptyWrap: { paddingVertical: 40, alignItems: 'center', transform: [{ scaleY: -1 }] },
  emptyText: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  // Ô soạn tin
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  attachBtn: { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  composerInput: {
    flex: 1,
    maxHeight: 110,
    backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
  },
  sendBtn: { width: 38, height: 38, justifyContent: 'center', alignItems: 'center' },
  sendBtnDisabled: { opacity: 0.6 },
  blockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: isDark ? 'rgba(234,88,12,0.14)' : '#FFF7ED',
    borderTopWidth: 1,
    borderTopColor: isDark ? 'rgba(251,146,60,0.35)' : '#FED7AA',
  },
  blockedNoticeIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isDark ? 'rgba(220,38,38,0.2)' : '#FEE2E2',
  },
  blockedNoticeBody: { flex: 1 },
  blockedNoticeTitle: { color: isDark ? '#FDBA74' : '#9A3412', fontSize: 13, fontWeight: '700' },
  blockedNoticeText: { color: isDark ? '#FED7AA' : '#7C2D12', fontSize: 11, lineHeight: 16, marginTop: 2 },
  noticeUnblockButton: {
    minWidth: 72,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    paddingHorizontal: 12,
    backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#ECFDF5',
    borderWidth: 1,
    borderColor: isDark ? 'rgba(52,211,153,0.4)' : '#A7F3D0',
  },
  noticeUnblockText: { color: colors.secondary, fontSize: 12, fontWeight: '700' },

  // Modal chung
  overlay: { flex: 1, backgroundColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalHandle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  menuSheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: 30,
    paddingHorizontal: 20,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15 },
  menuText: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },

  sheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 44 : 28,
    paddingHorizontal: 20,
  },
  appointmentSheet: {
    height: '90%',
    paddingBottom: 24,
    overflow: 'hidden',
  },
  appointmentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  appointmentCloseButton: {
    width: 40,
    height: 40,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appointmentFormScroll: { flex: 1 },
  appointmentFormContent: { paddingBottom: 4 },
  appointmentSheetActions: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  sheetDesc: { fontSize: 13, color: colors.textMuted, marginTop: 4, marginBottom: 14, lineHeight: 18 },
  sheetInput: {
    backgroundColor: isDark ? colors.surfaceContainer : '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
    marginTop: 10,
    minHeight: 46,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  reasonRowActive: { backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5', borderColor: colors.primary },
  reasonText: { fontSize: 14, color: colors.textSecondary },
  reasonTextActive: { color: colors.secondary, fontWeight: '600' },

  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 16, alignItems: 'center' },
  sheetBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sheetBtnGhost: { backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9' },
  sheetBtnGhostText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  sheetBtnPrimary: { backgroundColor: colors.primary },
  sheetBtnPrimaryText: { fontSize: 14, fontWeight: '700', color: colors.onPrimary },

  imageOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageClose: { position: 'absolute', top: 52, right: 20, zIndex: 10 },
  previewImageError: { alignItems: 'center', paddingHorizontal: 24 },
  previewImageErrorText: { marginTop: 12, color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  previewImageRetry: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  previewImageRetryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  // Attachment Bottom Sheet
  attachOption: { alignItems: 'center', width: 70 },
  attachOptionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  attachOptionText: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' }
});
