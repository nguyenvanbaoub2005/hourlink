import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { safeGoBack } from '@utils/navigation';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { showAppAlert } from '@components/AppAlertModal';
import OfflineCacheNotice from '@components/OfflineCacheNotice';
import { useNetwork } from '../../offline/NetworkContext';
import {
  getLocalAssignmentDetail,
  removeLocalAssignmentDetail,
  saveAssignmentDetailToLocal,
} from '../../offline/database';
import { shouldFallbackToOfflineCache } from '@utils/offlineCache';
import { buildAssignmentCalendarEvent } from '@utils/calendarExport';
import { promptAddToCalendar } from '@utils/calendarActions';
import DateTimePickerModal from '@components/DateTimePickerModal';
import AttachmentPickerSection from '@components/assignment/AttachmentPickerSection';
import AttachmentPreviewModal from '@components/assignment/AttachmentPreviewModal';
import { openExternalUrlSafe } from '@utils/shareText';
import GradingPanel from '@components/assignment/GradingPanel';
import ScoreSummaryCard from '@components/assignment/ScoreSummaryCard';
import type {
  AssignmentAttachment,
  AssignmentDetailEntity,
  AssignmentSubmissionEntity,
} from '@domain/entities/Assignment';
import type { GradeSubmissionPayload } from '@api/assignment';
import {
  ASSIGNMENT_STATUS_META,
  ASSIGNMENT_TYPE_LABEL,
  formatDeadlineVi,
  formatFileSize,
  formatScore,
  resolveAttachmentKind,
  type AttachmentKind,
} from '@utils/assignmentGrading';

const ATT_STYLE: Record<
  AttachmentKind,
  { icon: keyof typeof Ionicons.glyphMap; color: string; actionLabel: string }
> = {
  IMAGE: { icon: 'image-outline', color: '#0EA5E9', actionLabel: 'Xem ảnh' },
  VIDEO: { icon: 'play-circle-outline', color: '#7C3AED', actionLabel: 'Xem video' },
  AUDIO: { icon: 'musical-notes-outline', color: '#059669', actionLabel: 'Nghe ngay' },
  PDF: { icon: 'document-text-outline', color: '#DC2626', actionLabel: 'Xem PDF' },
  OFFICE: { icon: 'document-outline', color: '#2563EB', actionLabel: 'Xem tệp' },
  ARCHIVE: { icon: 'archive-outline', color: '#D97706', actionLabel: 'Tải ZIP' },
  DOCUMENT: { icon: 'document-attach-outline', color: '#475569', actionLabel: 'Xem tệp' },
};

export default function AssignmentDetailScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const assignmentId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { colors, isDark } = useTheme();
  const { isOffline } = useNetwork();
  const router = useRouter();

  const [detail, setDetail] = useState<AssignmentDetailEntity | null>(null);
  const detailRef = useRef<AssignmentDetailEntity | null>(null);
  detailRef.current = detail;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<number | null>(null);

  // Learner submission state
  const [subContent, setSubContent] = useState('');
  const [subLink, setSubLink] = useState('');
  const [subAttachments, setSubAttachments] = useState<AssignmentAttachment[]>([]);

  // Mentor regrade toggle
  const [regrading, setRegrading] = useState(false);

  // History expanded state
  const [showHistory, setShowHistory] = useState(false);

  // In-app attachment preview modal
  const [previewState, setPreviewState] = useState<{
    items: AssignmentAttachment[];
    index: number;
  } | null>(null);

  // Deadline extension modal state
  const [deadlineModalVisible, setDeadlineModalVisible] = useState(false);
  const [extDateStr, setExtDateStr] = useState('');
  const [extTimeStr, setExtTimeStr] = useState('23:55');
  const [extAllowLate, setExtAllowLate] = useState(true);
  const [extPickerMode, setExtPickerMode] = useState<'date' | 'time' | null>(null);

  const warnOfflineAction = useCallback(() => {
    showAppAlert({
      type: 'offline',
      title: 'Đang ngoại tuyến',
      message: 'Vui lòng kết nối mạng để thực hiện thao tác này.',
    });
  }, []);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!assignmentId) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await container.assignmentRepository.getDetail(assignmentId);
        setDetail(res);
        setIsFromCache(false);
        setCacheUpdatedAt(null);
        void saveAssignmentDetailToLocal(res).catch(() => {});
      } catch (e: any) {
        if (shouldFallbackToOfflineCache(e, isOffline)) {
          const cached = await getLocalAssignmentDetail(assignmentId);
          if (cached.data) {
            setDetail(cached.data);
            setIsFromCache(true);
            setCacheUpdatedAt(cached.updatedAt);
            return;
          }
          if (!detailRef.current) {
            showAppAlert({
              type: 'offline',
              title: 'Chưa có bản lưu ngoại tuyến',
              message: 'Bài tập này chưa được mở khi có mạng nên chưa có dữ liệu lưu trong máy.',
            });
          }
          return;
        }
        const msg = e?.response?.data?.message || 'Không thể tải thông tin bài tập.';
        showAppAlert({ type: 'error', title: 'Lỗi', message: msg });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [assignmentId, isOffline]
  );

  useFocusEffect(
    useCallback(() => {
      void loadDetail();
    }, [loadDetail])
  );

  const handleDelete = () => {
    if (!assignmentId) return;
    if (isOffline) {
      warnOfflineAction();
      return;
    }
    showAppAlert({
      type: 'warning',
      title: 'Xóa bài tập này?',
      message: 'Bài tập sẽ bị xóa khỏi buổi học (chỉ xóa được khi chưa có bài nộp).',
      confirmText: 'Xóa bài',
      cancelText: 'Hủy',
      onConfirm: async () => {
        try {
          setBusy(true);
          await container.assignmentRepository.delete(assignmentId);
          void removeLocalAssignmentDetail(assignmentId).catch(() => {});
          showAppAlert({
            type: 'success',
            title: 'Đã xóa bài tập',
            message: 'Bài tập đã được gỡ khỏi buổi học.',
            onConfirm: () => safeGoBack(router, '/profile/assignments'),
          });
        } catch (e: any) {
          showAppAlert({
            type: 'error',
            title: 'Không thể xóa',
            message: e?.response?.data?.message || 'Không thể xóa bài tập lúc này.',
          });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleSubmit = () => {
    if (!detail || !assignmentId) return;
    if (isOffline) {
      warnOfflineAction();
      return;
    }
    const trimmedContent = subContent.trim();
    const trimmedLink = subLink.trim();

    if (!trimmedContent && !trimmedLink && subAttachments.length === 0) {
      showAppAlert({
        type: 'warning',
        title: 'Thiếu nội dung bài nộp',
        message: 'Vui lòng nhập nội dung bài làm, dán đường link hoặc đính kèm ít nhất 1 tệp.',
      });
      return;
    }
    if (trimmedLink && !/^https?:\/\//i.test(trimmedLink)) {
      showAppAlert({
        type: 'warning',
        title: 'Đường link chưa hợp lệ',
        message: 'Đường link bài nộp cần bắt đầu bằng http:// hoặc https://.',
      });
      return;
    }

    const a = detail.assignment;
    const isLateNow = Boolean(a.dueAt && new Date(a.dueAt).getTime() < Date.now());
    const nextAttempt = a.attemptCount + 1;
    const confirmMsg =
      (isLateNow ? 'Bài tập đã quá hạn — bài nộp sẽ được gắn nhãn "Nộp trễ".\n' : '') +
      `Bạn chắc chắn muốn nộp bài (Lần ${nextAttempt}${a.maxAttempts ? `/${a.maxAttempts}` : ''})? Hãy kiểm tra kỹ nội dung và tệp đính kèm trước khi gửi.`;

    showAppAlert({
      type: isLateNow ? 'warning' : 'info',
      title: 'Xác nhận nộp bài',
      message: confirmMsg,
      confirmText: 'Nộp bài ngay',
      cancelText: 'Kiểm tra lại',
      onConfirm: async () => {
        try {
          setBusy(true);
          const updated = await container.assignmentRepository.submit(assignmentId, {
            content: trimmedContent || undefined,
            submissionLink: trimmedLink || undefined,
            attachments: subAttachments,
          });
          setDetail(updated);
          setIsFromCache(false);
          setCacheUpdatedAt(null);
          void saveAssignmentDetailToLocal(updated).catch(() => {});
          setSubContent('');
          setSubLink('');
          setSubAttachments([]);
          showAppAlert({
            type: 'success',
            title: 'Nộp bài thành công',
            message: 'Người hướng dẫn đã nhận thông báo và sẽ chấm điểm cho bạn.',
          });
        } catch (e: any) {
          showAppAlert({
            type: 'error',
            title: 'Không thể nộp bài',
            message: e?.response?.data?.message || 'Vui lòng thử lại sau.',
          });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleGrade = async (submissionId: string, payload: GradeSubmissionPayload) => {
    if (!assignmentId) return;
    if (isOffline) {
      warnOfflineAction();
      return;
    }
    try {
      setBusy(true);
      const updated = await container.assignmentRepository.grade(assignmentId, submissionId, payload);
      setDetail(updated);
      setIsFromCache(false);
      setCacheUpdatedAt(null);
      void saveAssignmentDetailToLocal(updated).catch(() => {});
      setRegrading(false);
      showAppAlert({
        type: 'success',
        title: 'Đã lưu kết quả chấm điểm',
        message: `Học viên đã nhận thông báo điểm ${formatScore(updated.assignment.latestScore)}/10 (${updated.assignment.latestGradeLabel}).`,
      });
    } catch (e: any) {
      showAppAlert({
        type: 'error',
        title: 'Không thể lưu điểm',
        message: e?.response?.data?.message || 'Vui lòng kiểm tra lại điểm và nhận xét.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGrantAttempt = () => {
    if (!assignmentId) return;
    if (isOffline) {
      warnOfflineAction();
      return;
    }
    showAppAlert({
      type: 'info',
      title: 'Cấp thêm 1 lượt nộp?',
      message: 'Bài tập sẽ mở lại trạng thái "Cần làm lại" để học viên nộp thêm 1 lần nữa.',
      confirmText: 'Cấp thêm 1 lượt',
      cancelText: 'Hủy',
      onConfirm: async () => {
        try {
          setBusy(true);
          const updated = await container.assignmentRepository.grantExtraAttempt(assignmentId);
          setDetail(updated);
          setIsFromCache(false);
          setCacheUpdatedAt(null);
          void saveAssignmentDetailToLocal(updated).catch(() => {});
          showAppAlert({ type: 'success', title: 'Đã cấp thêm lượt', message: 'Học viên đã nhận thông báo và có thể nộp bài lại.' });
        } catch (e: any) {
          showAppAlert({ type: 'error', title: 'Lỗi', message: e?.response?.data?.message || 'Không thể cấp thêm lượt.' });
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const openDeadlineModal = () => {
    if (!detail) return;
    if (isOffline) {
      warnOfflineAction();
      return;
    }
    const base = detail.assignment.dueAt
      ? new Date(Math.max(new Date(detail.assignment.dueAt).getTime(), Date.now() + 86400000))
      : new Date(Date.now() + 3 * 86400000);
    setExtDateStr(
      `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
    );
    setExtTimeStr(`${String(base.getHours()).padStart(2, '0')}:${String(base.getMinutes()).padStart(2, '0')}`);
    setExtAllowLate(detail.assignment.allowLateSubmission);
    setDeadlineModalVisible(true);
  };

  const saveExtendedDeadline = async () => {
    if (!assignmentId || !extDateStr) return;
    const [y, m, d] = extDateStr.split('-').map((n) => parseInt(n, 10));
    const [hh, mm] = (extTimeStr || '23:55').split(':').map((n) => parseInt(n, 10));
    const dt = new Date(y, (m || 1) - 1, d || 1, hh || 23, mm || 55, 0);
    if (dt.getTime() <= Date.now()) {
      showAppAlert({ type: 'warning', title: 'Hạn nộp chưa hợp lệ', message: 'Hạn nộp mới phải ở tương lai.' });
      return;
    }
    try {
      setBusy(true);
      const updated = await container.assignmentRepository.updateDeadline(assignmentId, {
        dueAt: dt.toISOString(),
        allowLateSubmission: extAllowLate,
      });
      setDetail(updated);
      setIsFromCache(false);
      setCacheUpdatedAt(null);
      void saveAssignmentDetailToLocal(updated).catch(() => {});
      setDeadlineModalVisible(false);
      showAppAlert({ type: 'success', title: 'Đã gia hạn', message: 'Học viên đã nhận thông báo hạn nộp mới.' });
    } catch (e: any) {
      showAppAlert({ type: 'error', title: 'Lỗi', message: e?.response?.data?.message || 'Không thể cập nhật hạn nộp.' });
    } finally {
      setBusy(false);
    }
  };

  const renderAttachmentList = (items: AssignmentAttachment[], heading: string) => {
    if (!items || items.length === 0) return null;
    return (
      <View style={{ marginTop: 10 }}>
        <Text style={[styles.subHeading, { color: colors.onSurfaceVariant }]}>{heading}</Text>
        <View style={{ gap: 7, marginTop: 6 }}>
          {items.map((att, idx) => {
            const kind = resolveAttachmentKind(att);
            const meta = ATT_STYLE[kind];
            return (
              <TouchableOpacity
                key={`${att.url}-${idx}`}
                activeOpacity={0.78}
                style={[
                  styles.attRow,
                  { backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9', borderColor: colors.outlineVariant },
                ]}
                onPress={() => setPreviewState({ items, index: idx })}
              >
                {kind === 'IMAGE' ? (
                  <Image source={{ uri: att.url }} style={styles.attThumb} />
                ) : (
                  <View
                    style={[
                      styles.attIconWrap,
                      { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' },
                    ]}
                  >
                    <Ionicons name={meta.icon} size={20} color={meta.color} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.attName, { color: colors.onSurface }]} numberOfLines={1}>
                    {att.name}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                    {att.fileSize ? `${formatFileSize(att.fileSize)} • ` : ''}
                    {meta.actionLabel}
                  </Text>
                </View>
                <View
                  style={[
                    styles.attActionPill,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#FFFFFF', borderColor: colors.outlineVariant },
                  ]}
                >
                  <Ionicons
                    name={kind === 'VIDEO' || kind === 'AUDIO' ? 'play' : kind === 'ARCHIVE' ? 'download-outline' : 'eye-outline'}
                    size={13}
                    color={meta.color}
                  />
                  <Text style={[styles.attActionText, { color: meta.color }]}>
                    {kind === 'VIDEO' || kind === 'AUDIO' ? 'Phát' : kind === 'ARCHIVE' ? 'Tải' : 'Xem'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  const renderSubmissionContent = (sub: AssignmentSubmissionEntity) => (
    <View style={[styles.subContentBox, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
          Bài nộp Lần {sub.attemptNo}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {sub.late && (
            <View style={[styles.lateBadge, { backgroundColor: '#FEF3C7' }]}>
              <Text style={{ color: '#B45309', fontSize: 11, fontWeight: '700' }}>Nộp trễ</Text>
            </View>
          )}
          <Text style={{ fontSize: 11.5, color: colors.textMuted }}>
            {new Date(sub.submittedAt).toLocaleString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
            })}
          </Text>
        </View>
      </View>

      {!!sub.content && (
        <Text style={[styles.bodyText, { color: colors.onSurface, marginTop: 8 }]}>{sub.content}</Text>
      )}

      {!!sub.submissionLink && (
        <TouchableOpacity
          style={[styles.linkBtn, { backgroundColor: isDark ? 'rgba(37,99,235,0.18)' : '#EFF6FF' }]}
          onPress={() => void openExternalUrlSafe(sub.submissionLink, 'Không mở được liên kết bài nộp')}
        >
          <Ionicons name="link" size={16} color="#2563EB" />
          <Text style={styles.linkText} numberOfLines={1}>
            {sub.submissionLink}
          </Text>
        </TouchableOpacity>
      )}

      {renderAttachmentList(sub.attachments, 'Tệp đính kèm bài làm')}
    </View>
  );

  if (loading && !detail) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!detail) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.center}>
          <Text style={{ color: colors.onSurfaceVariant }}>Không tìm thấy bài tập.</Text>
          <TouchableOpacity
            style={{ marginTop: 12 }}
            onPress={() => safeGoBack(router, '/profile/assignments')}
          >
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Quay lại</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const a = detail.assignment;
  const st = ASSIGNMENT_STATUS_META[a.status] ?? ASSIGNMENT_STATUS_META.ASSIGNED;
  const dl = formatDeadlineVi(a.dueAt);
  const latestSub = detail.submissions[0] ?? null;
  const previousSub = detail.submissions.length > 1 ? detail.submissions[1] : null;
  const olderSubs = detail.submissions.slice(1);
  const inputBg = isDark ? colors.surfaceContainerHigh : '#F8FAFC';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/profile/assignments')}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Text style={[styles.headerTitle, { color: colors.onSurface }]} numberOfLines={1}>
            Bài {a.orderIndex}: {a.title}
          </Text>
          <Text style={[styles.headerSub, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
            {a.skillName || a.appointmentTitle}
          </Text>
        </View>

        {detail.canEdit && (
          <TouchableOpacity
            style={styles.iconAction}
            onPress={() => {
              if (isOffline) {
                warnOfflineAction();
                return;
              }
              router.push({ pathname: '/assignment/create', params: { assignmentId: a.id } } as any);
            }}
          >
            <Ionicons name="create-outline" size={21} color={colors.primary} />
          </TouchableOpacity>
        )}
        {detail.canDelete && (
          <TouchableOpacity style={styles.iconAction} onPress={handleDelete} disabled={busy}>
            <Ionicons name="trash-outline" size={20} color={colors.error} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void loadDetail(true)} tintColor={colors.primary} />
        }
        keyboardShouldPersistTaps="handled"
      >
        {isFromCache && (
          <OfflineCacheNotice
            updatedAt={cacheUpdatedAt}
            subtitle="Chế độ chỉ xem · Cần mạng để nộp bài, chấm điểm hoặc mở tệp trực tuyến."
            onRetry={() => void loadDetail(true)}
            retrying={refreshing}
          />
        )}

        {/* Thông tin tổng quan & trạng thái */}
        <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
          <View style={styles.badgeRow}>
            <View style={[styles.statusChip, { backgroundColor: isDark ? st.darkBg : st.bg }]}>
              <Ionicons name={st.icon as any} size={14} color={st.color} />
              <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
            </View>
            <View style={[styles.typeChip, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.onSurfaceVariant }}>
                {ASSIGNMENT_TYPE_LABEL[a.assignmentType]} · {a.required ? 'Bắt buộc' : 'Luyện thêm'}
              </Text>
            </View>
          </View>

          <Text style={[styles.bigTitle, { color: colors.onSurface }]}>{a.title}</Text>

          <View style={styles.metaList}>
            <View style={styles.metaItem}>
              <Ionicons name="person-outline" size={15} color={colors.onSurfaceVariant} />
              <Text style={[styles.metaText, { color: colors.onSurfaceVariant }]}>
                Mentor: <Text style={{ color: colors.onSurface, fontWeight: '600' }}>{a.mentorName}</Text> · Học viên:{' '}
                <Text style={{ color: colors.onSurface, fontWeight: '600' }}>{a.learnerName}</Text>
              </Text>
            </View>

            <View style={styles.metaItem}>
              <Ionicons
                name="time-outline"
                size={15}
                color={a.overdue ? '#DC2626' : dl.isSoon ? '#D97706' : colors.onSurfaceVariant}
              />
              <Text
                style={[
                  styles.metaText,
                  { color: a.overdue ? '#DC2626' : dl.isSoon ? '#D97706' : colors.onSurfaceVariant },
                ]}
              >
                Hạn nộp: {dl.text}
                {a.dueAt ? (a.allowLateSubmission ? ' (cho nộp trễ)' : ' (khóa sau hạn)') : ''}
              </Text>
            </View>

            <View style={styles.metaItem}>
              <Ionicons name="ribbon-outline" size={15} color={colors.onSurfaceVariant} />
              <Text style={[styles.metaText, { color: colors.onSurfaceVariant }]}>
                Thang {formatScore(a.maxScore)}đ · Đạt từ {formatScore(a.passingScore)}/10 ·{' '}
                {a.maxAttempts != null
                  ? `Lượt nộp ${a.attemptCount}/${a.maxAttempts}`
                  : `Đã nộp ${a.attemptCount} lần (không giới hạn)`}
              </Text>
            </View>
          </View>

          {/* Nút tiện ích: Xem buổi hẹn / Gia hạn / Cấp thêm lượt */}
          <View style={styles.quickActionRow}>
            <TouchableOpacity
              style={[styles.outlineBtn, { borderColor: colors.outline }]}
              onPress={() =>
                router.push({ pathname: '/appointment/[id]', params: { id: a.appointmentId } } as any)
              }
            >
              <Ionicons name="calendar-outline" size={15} color={colors.primary} />
              <Text style={[styles.outlineBtnText, { color: colors.onSurface }]}>Xem lịch hẹn</Text>
            </TouchableOpacity>

            {!!a.dueAt && (
              <TouchableOpacity
                style={[styles.outlineBtn, { borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#6EE7B7' }]}
                onPress={() => {
                  const event = buildAssignmentCalendarEvent(a);
                  if (!event) return;
                  promptAddToCalendar(event, 'hourlink-han-nop');
                }}
              >
                <Ionicons name="calendar-number-outline" size={15} color={colors.primary} />
                <Text style={[styles.outlineBtnText, { color: colors.primary }]}>Thêm vào Lịch</Text>
              </TouchableOpacity>
            )}

            {detail.canExtendDeadline && (
              <TouchableOpacity
                style={[styles.outlineBtn, { borderColor: colors.primary }]}
                onPress={openDeadlineModal}
              >
                <Ionicons name="time-outline" size={15} color={colors.primary} />
                <Text style={[styles.outlineBtnText, { color: colors.primary }]}>Gia hạn</Text>
              </TouchableOpacity>
            )}

            {detail.canGrantAttempt && (
              <TouchableOpacity
                style={[styles.outlineBtn, { borderColor: '#D97706' }]}
                onPress={handleGrantAttempt}
                disabled={busy}
              >
                <Ionicons name="add-circle-outline" size={15} color="#D97706" />
                <Text style={[styles.outlineBtnText, { color: '#D97706' }]}>Cấp thêm 1 lượt</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Đề bài & Tệp đính kèm đề bài */}
        <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Yêu cầu bài tập</Text>
          <Text style={[styles.bodyText, { color: colors.onSurface, marginTop: 6 }]}>{a.description}</Text>
          {renderAttachmentList(a.promptAttachments, 'Tài liệu đính kèm từ người hướng dẫn')}

          {/* Hiển thị barem trước cho học viên & mentor biết rõ cách tính điểm */}
          {a.gradingMode === 'CRITERIA_SUM' && detail.criteria.length > 0 && (
            <View style={[styles.baremBox, { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC', borderColor: colors.outlineVariant }]}>
              <Text style={[styles.subHeading, { color: colors.onSurface }]}>
                Barem chấm điểm (Tổng {formatScore(a.maxScore)}đ)
              </Text>
              {detail.criteria.map((c, idx) => (
                <View key={c.id} style={styles.baremRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.baremName, { color: colors.onSurface }]}>
                      {idx + 1}. {c.name}
                    </Text>
                    {!!c.description && (
                      <Text style={{ fontSize: 12, color: colors.onSurfaceVariant }}>{c.description}</Text>
                    )}
                  </View>
                  <Text style={[styles.baremPts, { color: colors.primary }]}>
                    {formatScore(c.maxScore)}đ
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Kết quả chấm mới nhất (nếu đã chấm) */}
        {Boolean(latestSub?.gradedAt) && !regrading && latestSub && (
          <View>
            <ScoreSummaryCard
              assignment={a}
              submission={latestSub}
              criteria={detail.criteria}
              previousScore={previousSub?.score ?? null}
            />
            {detail.canRegrade && (
              <TouchableOpacity
                style={[styles.regradeBtn, { borderColor: colors.primary, backgroundColor: colors.surfaceCard }]}
                onPress={() => setRegrading(true)}
              >
                <Ionicons name="pencil-outline" size={15} color={colors.primary} />
                <Text style={[styles.regradeBtnText, { color: colors.primary }]}>
                  Sửa điểm chấm (trong vòng 24 giờ)
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Bài nộp mới nhất */}
        {latestSub && renderSubmissionContent(latestSub)}

        {/* Mentor: Bảng chấm điểm (khi chờ chấm HOẶC đang sửa điểm 24h) */}
        {latestSub && (detail.canGrade || (detail.canRegrade && regrading)) && (
          <GradingPanel
            assignment={a}
            criteria={detail.criteria}
            submission={latestSub}
            isRegrade={regrading}
            saving={busy}
            onSubmitGrade={(payload) => handleGrade(latestSub.id, payload)}
            onCancelRegrade={() => setRegrading(false)}
          />
        )}

        {/* Learner: Form nộp bài / nộp lại */}
        {!detail.viewerIsMentor && detail.canSubmit && (
          <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.primary }]}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
              {a.attemptCount > 0
                ? `Nộp lại bài (Lần ${a.attemptCount + 1}${a.maxAttempts ? `/${a.maxAttempts}` : ''})`
                : 'Nộp bài tập'}
            </Text>

            {a.overdue && a.allowLateSubmission && (
              <View style={[styles.warnBox, { backgroundColor: isDark ? 'rgba(217,119,6,0.2)' : '#FEF3C7' }]}>
                <Ionicons name="warning-outline" size={16} color="#D97706" />
                <Text style={{ flex: 1, fontSize: 12, color: isDark ? '#FDE68A' : '#92400E' }}>
                  Bài tập đã quá hạn. Bạn vẫn có thể nộp nhưng bài sẽ được gắn nhãn "Nộp trễ".
                </Text>
              </View>
            )}

            <TextInput
              style={[styles.textArea, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface, marginTop: 10 }]}
              value={subContent}
              onChangeText={setSubContent}
              multiline
              placeholder="Trình bày kết quả, câu trả lời hoặc ghi chú cho người hướng dẫn..."
              placeholderTextColor={colors.textMuted}
              maxLength={5000}
            />

            <TextInput
              style={[styles.input, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface, marginTop: 8 }]}
              value={subLink}
              onChangeText={setSubLink}
              placeholder="Link sản phẩm (Drive, YouTube >50MB, GitHub, Figma... tùy chọn)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              maxLength={500}
            />

            <AttachmentPickerSection
              appointmentId={a.appointmentId}
              attachments={subAttachments}
              onChange={setSubAttachments}
              label="Tệp đính kèm bài làm"
            />

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: busy ? 0.65 : 1 }]}
              onPress={handleSubmit}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Ionicons name="paper-plane" size={17} color="#FFF" />
                  <Text style={styles.submitBtnText}>
                    {a.attemptCount > 0 ? 'Gửi bài nộp lại' : 'Nộp bài tập'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Learner: Lý do chưa thể nộp (VD: đang chờ chấm / đã đạt / quá hạn khóa) */}
        {!detail.viewerIsMentor && !detail.canSubmit && !!detail.cannotSubmitReason && (
          <View style={[styles.infoBanner, { backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9' }]}>
            <Ionicons name="information-circle-outline" size={18} color={colors.onSurfaceVariant} />
            <Text style={{ flex: 1, fontSize: 13, color: colors.onSurfaceVariant }}>
              {detail.cannotSubmitReason}
            </Text>
          </View>
        )}

        {/* Lịch sử các lần nộp trước */}
        {olderSubs.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
            <TouchableOpacity
              style={styles.rowBetween}
              onPress={() => setShowHistory((v) => !v)}
            >
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                Lịch sử các lần nộp trước ({olderSubs.length})
              </Text>
              <Ionicons
                name={showHistory ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            {showHistory && (
              <View style={{ gap: 10, marginTop: 10 }}>
                {olderSubs.map((sub, idx) => {
                  const prevOld = olderSubs[idx + 1];
                  return (
                    <View key={sub.id}>
                      {renderSubmissionContent(sub)}
                      {Boolean(sub.gradedAt) && (
                        <ScoreSummaryCard
                          assignment={a}
                          submission={sub}
                          criteria={detail.criteria}
                          previousScore={prevOld?.score ?? null}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Modal Gia hạn hạn nộp */}
      <Modal
        visible={deadlineModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDeadlineModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Gia hạn hạn nộp</Text>
              <TouchableOpacity onPress={() => setDeadlineModalVisible(false)}>
                <Ionicons name="close" size={22} color={colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            <View style={[styles.dateRow, { marginTop: 12 }]}>
              <TouchableOpacity
                style={[styles.dateBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
                onPress={() => setExtPickerMode('date')}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <Text style={{ color: colors.onSurface, fontWeight: '700' }}>{extDateStr || 'Chọn ngày'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dateBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
                onPress={() => setExtPickerMode('time')}
              >
                <Ionicons name="time-outline" size={16} color={colors.primary} />
                <Text style={{ color: colors.onSurface, fontWeight: '700' }}>{extTimeStr || '23:55'}</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.rowBetween, { marginTop: 14 }]}>
              <Text style={{ color: colors.onSurface, fontSize: 13.5, fontWeight: '600' }}>
                Cho phép nộp trễ sau hạn mới
              </Text>
              <Switch value={extAllowLate} onValueChange={setExtAllowLate} trackColor={{ true: colors.primary }} />
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 16 }]}
              onPress={saveExtendedDeadline}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.submitBtnText}>Lưu hạn nộp mới</Text>
              )}
            </TouchableOpacity>
          </View>

          <DateTimePickerModal
            visible={extPickerMode !== null}
            mode={extPickerMode || 'date'}
            initialValue={extPickerMode === 'time' ? extTimeStr : extDateStr}
            title={extPickerMode === 'time' ? 'Chọn giờ hạn nộp' : 'Chọn ngày hạn nộp'}
            onClose={() => setExtPickerMode(null)}
            onSelect={(val) => {
              if (extPickerMode === 'date') setExtDateStr(val);
              else if (extPickerMode === 'time') setExtTimeStr(val);
              setExtPickerMode(null);
            }}
          />
        </View>
      </Modal>

      <AttachmentPreviewModal
        visible={previewState !== null}
        attachments={previewState?.items ?? []}
        initialIndex={previewState?.index ?? 0}
        onClose={() => setPreviewState(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 16.5, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 1 },
  iconAction: { padding: 6, marginLeft: 4 },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 42 },
  card: { borderRadius: 15, borderWidth: 1, padding: 14 },
  subContentBox: { borderRadius: 15, borderWidth: 1, padding: 14 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusText: { fontSize: 12, fontWeight: '700' },
  typeChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  bigTitle: { fontSize: 18, fontWeight: '800', lineHeight: 24 },
  metaList: { gap: 6, marginTop: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  metaText: { flex: 1, fontSize: 13, lineHeight: 18 },
  quickActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  outlineBtnText: { fontSize: 12.5, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  subHeading: { fontSize: 12.5, fontWeight: '700' },
  bodyText: { fontSize: 14, lineHeight: 21 },
  baremBox: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  baremRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  baremName: { fontSize: 13, fontWeight: '700' },
  baremPts: { fontSize: 13, fontWeight: '800' },
  attRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  attThumb: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#CBD5E1',
  },
  attIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attName: { fontSize: 13, fontWeight: '600' },
  attActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  attActionText: { fontSize: 11.5, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lateBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  linkBtn: {
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 9,
    borderRadius: 10,
  },
  linkText: { flex: 1, color: '#2563EB', fontSize: 13, fontWeight: '600' },
  regradeBtn: {
    marginTop: 8,
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  regradeBtnText: { fontSize: 13, fontWeight: '700' },
  warnBox: {
    marginTop: 8,
    borderRadius: 10,
    padding: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
    minHeight: 96,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  submitBtn: {
    marginTop: 14,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitBtnText: { color: '#FFF', fontSize: 14.5, fontWeight: '800' },
  infoBanner: {
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
});
