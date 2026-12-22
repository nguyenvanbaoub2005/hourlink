import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Modal, TextInput, Switch,
  Keyboard, TouchableWithoutFeedback, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import AppointmentApi from '@api/appointment';
import RatingApi from '@api/rating';
import Avatar from '@components/Avatar';
import CancelAppointmentModal from '@components/CancelAppointmentModal';
import DateTimePickerModal from '@components/DateTimePickerModal';
import FollowUpBookingModal from '@components/FollowUpBookingModal';
import AppointmentAssignmentsSection from '@components/assignment/AppointmentAssignmentsSection';
import { useAuthStore } from '@store/authStore';
import { safeGoBack } from '@utils/navigation';
import { copyTextSafe, openExternalUrlSafe } from '@utils/shareText';
import { showAppAlert } from '@components/AppAlertModal';
import {
  generateHourLinkMeetUrl,
  getMeetingPlatformLabel,
  isValidMeetingUrl,
} from '@utils/meetingRoom';
import { buildAppointmentCalendarEvent } from '@utils/calendarExport';
import { promptAddToCalendar } from '@utils/calendarActions';
import {
  formatDisputeTc,
  getDisputeOutcomeSummary,
  getDisputeResolutionLabel,
} from '@utils/disputeFormat';
import type { AppointmentItem, RatingResponse } from '@types';

const STATUS_CONFIG: Record<string, { label: string; color: string; darkColor: string; bg: string; icon: any }> = {
  PENDING:     { label: 'Chờ xác nhận',     color: '#D97706', darkColor: '#FBBF24', bg: '#FEF3C7', icon: 'time-outline' },
  CONFIRMED:   { label: 'Đã xác nhận',      color: '#15803D', darkColor: '#34D399', bg: '#DCFCE7', icon: 'checkmark-circle-outline' },
  UPCOMING:    { label: 'Sắp diễn ra',      color: '#0284C7', darkColor: '#38BDF8', bg: '#E0F2FE', icon: 'calendar-outline' },
  IN_PROGRESS: { label: 'Đang diễn ra',     color: '#0D9488', darkColor: '#2DD4BF', bg: '#CCFBF1', icon: 'play-circle-outline' },
  COMPLETED:   { label: 'Hoàn thành',       color: '#9333EA', darkColor: '#C084FC', bg: '#F3E8FF', icon: 'ribbon-outline' },
  CANCELLED:   { label: 'Đã hủy',           color: '#64748B', darkColor: '#CBD5E1', bg: '#F1F5F9', icon: 'close-circle-outline' },
  DISPUTED:    { label: 'Có tranh chấp',    color: '#DC2626', darkColor: '#F87171', bg: '#FEE2E2', icon: 'alert-circle-outline' },
  RESCHEDULED: { label: 'Đề xuất đổi lịch', color: '#F97316', darkColor: '#FB923C', bg: '#FFEDD5', icon: 'repeat-outline' },
};

export default function AppointmentDetailScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [appointment, setAppointment] = useState<AppointmentItem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Thông tin người dùng hiện tại (để xác định reviewee khi điều hướng Rating)
  const currentUser = useAuthStore((s) => s.user);

  // Modal hoàn thành
  const [showModal, setShowModal] = useState<boolean>(false);
  const [actualDuration, setActualDuration] = useState<string>('60');
  const [contentCompleted, setContentCompleted] = useState<string>('');
  const [hasIssue, setHasIssue] = useState<boolean>(false);
  const [issueDescription, setIssueDescription] = useState<string>('');
  // Thông tin đánh giá
  const [allRatings, setAllRatings] = useState<RatingResponse[]>([]);

  const fetchDetail = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await AppointmentApi.getById(id);
      if (res.data?.data) {
        const appt = res.data.data;
        setAppointment(appt);

        // Nếu đã hoàn thành, thử tải danh sách đánh giá
        if (appt.status === 'COMPLETED') {
          try {
            const ratingRes = await RatingApi.getRatingsForAppointment(id);
            if (ratingRes.data?.data) {
              setAllRatings(ratingRes.data.data);
            }
          } catch (e) {
            // Chưa đánh giá hoặc lỗi lấy đánh giá
            console.log('No rating found');
          }
        }
      }
    } catch (err: any) {
      console.warn('Error fetching appointment detail:', err);
      Alert.alert('Lỗi', 'Không thể tải thông tin lịch hẹn.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      fetchDetail();
    }, [fetchDetail])
  );

  const [showLinkModal, setShowLinkModal] = useState(false);
  const [meetingLink, setMeetingLink] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleStart, setRescheduleStart] = useState('');
  const [rescheduleEnd, setRescheduleEnd] = useState('');
  const [reschedulePicker, setReschedulePicker] = useState<'date' | 'start' | 'end' | null>(null);

  const handleRespond = async (action: 'CONFIRM' | 'CANCEL', link?: string) => {
    if (!id || !appointment) return;

    if (action === 'CANCEL') {
      setShowCancelModal(true);
      return;
    }

    // Nếu là xác nhận và là Online, kiểm tra link
    if (action === 'CONFIRM' && (appointment.meetingType?.toUpperCase() === 'ONLINE' || (appointment as any).format === 'online')) {
      const existingLink = appointment.locationOrLink || (appointment as any).meetingLink;
      if ((!existingLink || !/^https?:\/\//i.test(existingLink)) && (!link || !/^https?:\/\//i.test(link))) {
        setShowLinkModal(true);
        return;
      }
    }

    Alert.alert(
      'Xác nhận lịch hẹn',
      'Bạn có chắc chắn muốn xác nhận lịch hẹn này?',
      [
        { text: 'Bỏ qua', style: 'cancel' },
        {
          text: 'Đồng ý',
          onPress: async () => {
            try {
              setActionLoading(true);
              await AppointmentApi.respond(id, {
                action,
                locationOrLink: link
              });
              Alert.alert('Thành công', 'Đã xác nhận lịch hẹn.');
              setShowLinkModal(false);
              fetchDetail();
            } catch (err: any) {
              Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể xác nhận lịch hẹn.');
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const submitCancellation = async (reason: string) => {
    if (!id) return;
    try {
      setActionLoading(true);
      await AppointmentApi.respond(id, { action: 'CANCEL', reason });
      setShowCancelModal(false);
      Alert.alert('Đã hủy lịch hẹn', 'Lý do hủy đã được gửi cho người còn lại.');
      await fetchDetail();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể hủy lịch hẹn.');
    } finally {
      setActionLoading(false);
    }
  };

  const openRescheduleModal = () => {
    if (!appointment) return;
    setRescheduleDate(appointment.appointmentDate || '');
    setRescheduleStart(appointment.startTime?.slice(0, 5) || '09:00');
    setRescheduleEnd(appointment.endTime?.slice(0, 5) || '10:00');
    setShowRescheduleModal(true);
  };

  const handleGenerateMeetRoom = async () => {
    if (!appointment) return;
    try {
      setActionLoading(true);
      const res = await AppointmentApi.generateMeetingRoom(appointment.id);
      if (res.data?.data) {
        setAppointment(res.data.data);
      } else {
        await fetchDetail();
      }
      showAppAlert({
        type: 'success',
        title: 'Đã tạo phòng HourLink Meet',
        message: 'Phòng học Jitsi Meet miễn phí đã sẵn sàng. Bạn có thể bấm "Vào phòng học" ngay.',
      });
    } catch (err: any) {
      showAppAlert({
        type: 'error',
        title: 'Lỗi tạo phòng học',
        message: err?.response?.data?.message || 'Không thể tạo phòng HourLink Meet lúc này.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyMeetingLink = async (link: string) => {
    const copied = await copyTextSafe(link);
    if (copied) {
      showAppAlert({
        type: 'success',
        title: 'Đã sao chép link phòng học',
        message: 'Bạn có thể dán và gửi link này cho đối tác hoặc mở trên trình duyệt.',
      });
    } else {
      showAppAlert({
        type: 'error',
        title: 'Không thể sao chép',
        message: 'Vui lòng nhấn giữ đường dẫn để sao chép thủ công.',
      });
    }
  };

  const handleAddToCalendar = () => {
    if (!appointment) return;
    const event = buildAppointmentCalendarEvent(appointment);
    if (!event) {
      showAppAlert({
        type: 'warning',
        title: 'Chưa đủ thông tin lịch',
        message: 'Lịch hẹn hiện chưa có ngày hoặc giờ hợp lệ để xuất lịch biểu.',
      });
      return;
    }
    promptAddToCalendar(event, 'hourlink-lich-hen');
  };

  const submitReschedule = async () => {
    if (!id) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rescheduleDate)
        || !/^\d{2}:\d{2}$/.test(rescheduleStart)
        || !/^\d{2}:\d{2}$/.test(rescheduleEnd)) {
      Alert.alert('Thông tin chưa hợp lệ', 'Vui lòng chọn đầy đủ ngày, giờ bắt đầu và giờ kết thúc.');
      return;
    }
    if (rescheduleEnd <= rescheduleStart) {
      Alert.alert('Giờ chưa hợp lệ', 'Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }

    try {
      setActionLoading(true);
      await AppointmentApi.respond(id, {
        action: 'RESCHEDULE',
        newAppointmentDate: rescheduleDate,
        newStartTime: `${rescheduleStart}:00`,
        newEndTime: `${rescheduleEnd}:00`,
      });
      setShowRescheduleModal(false);
      Alert.alert('Thành công', 'Đã gửi đề xuất đổi lịch cho người còn lại.');
      fetchDetail();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể đề xuất đổi lịch.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerify = () => {
    if (!appointment) return;
    const isOffline = appointment.meetingType?.toUpperCase() === 'OFFLINE' || (appointment as any).format === 'offline';
    const openVerification = (allowEarlyStart: boolean) => router.push({
      pathname: isOffline ? '/appointment/qr' : '/appointment/otp',
      params: {
        id: appointment.id,
        allowEarlyStart: allowEarlyStart ? 'true' : 'false',
      },
    } as any);
    const startAt = Date.parse(
      `${appointment.appointmentDate}T${appointment.startTime?.slice(0, 8) || '00:00:00'}`,
    );

    if (Number.isFinite(startAt) && Date.now() < startAt) {
      Alert.alert(
        'Chưa tới giờ hẹn',
        `Lịch bắt đầu lúc ${appointment.startTime?.slice(0, 5)} ngày ${appointment.appointmentDate}. Bạn vẫn muốn bắt đầu sớm?`,
        [
          { text: 'Chưa bắt đầu', style: 'cancel' },
          { text: 'Vẫn bắt đầu', onPress: () => openVerification(true) },
        ],
      );
      return;
    }

    openVerification(false);
  };

  const submitCompletion = async () => {
    if (!id) return;
    const durationNum = parseInt(actualDuration, 10);
    if (isNaN(durationNum) || durationNum <= 0) {
      Alert.alert('Lỗi', 'Vui lòng nhập thời lượng thực tế hợp lệ.');
      return;
    }
    if (hasIssue && !issueDescription.trim()) {
      Alert.alert('Lỗi', 'Vui lòng mô tả vấn đề/tranh chấp phát sinh.');
      return;
    }

    try {
      setActionLoading(true);
      await AppointmentApi.confirmCompletion(id, {
        actualDurationMinutes: durationNum,
        contentCompleted: contentCompleted.trim() || 'Đã hoàn thành nội dung trao đổi',
        hasIssue,
        issueDescription: hasIssue ? issueDescription.trim() : undefined,
      });
      Alert.alert(
        hasIssue ? 'Đã gửi báo cáo' : 'Hoàn thành',
        hasIssue
          ? 'Lịch hẹn đã chuyển sang tranh chấp và Time Credit chưa được chuyển.'
          : 'Buổi hỗ trợ đã hoàn thành và Time Credit đã được chuyển.',
      );
      setShowModal(false);
      fetchDetail();
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể xác nhận hoàn thành.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Đang tải chi tiết...</Text>
      </SafeAreaView>
    );
  }

  if (!appointment) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Ionicons name="alert-circle-outline" size={64} color={colors.textMuted} />
        <Text style={styles.errorTitle}>Không tìm thấy lịch hẹn</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeGoBack(router, '/(tabs)/appointments')}>
          <Text style={styles.backBtnText}>Quay lại</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const statusStr = (appointment.status || 'PENDING').toUpperCase();
  const statusCfg = STATUS_CONFIG[statusStr] || STATUS_CONFIG.PENDING;
  const isOffline = appointment.meetingType?.toUpperCase() === 'OFFLINE' || (appointment as any).format === 'offline';
  const activeMeetingLink = (appointment.locationOrLink || (appointment as any).meetingLink || '').trim();
  const hasValidMeetingLink = !isOffline && isValidMeetingUrl(activeMeetingLink);
  const titleStr = appointment.title || (appointment as any).content || 'Buổi hỗ trợ kỹ năng';
  const tcAmount = appointment.timeCreditAmount || (appointment as any).timeCredit || 1;
  const canRespond = !appointment.proposedById || appointment.proposedById !== currentUser?.id;
  const isAwaitingResponse = statusStr === 'PENDING' || statusStr === 'RESCHEDULED';
  const canManageConfirmed = statusStr === 'CONFIRMED' || statusStr === 'UPCOMING';
  const endAt = Date.parse(`${appointment.appointmentDate}T${appointment.endTime?.slice(0, 8) || '00:00:00'}`);
  const isExpired = Number.isFinite(endAt) && endAt < Date.now();
  const canAccept = canRespond && !isExpired;
  const hasSeriesInfo = Boolean(
    appointment.previousAppointmentId ||
    appointment.followUpAppointmentId ||
    (appointment.sessionNumber && appointment.sessionNumber > 1)
  );
  const hasActiveOrDoneFollowUp = Boolean(
    appointment.followUpAppointmentId &&
    String(appointment.followUpAppointmentStatus || '').toUpperCase() !== 'CANCELLED'
  );
  const followUpStatusCfg = appointment.followUpAppointmentStatus
    ? STATUS_CONFIG[String(appointment.followUpAppointmentStatus).toUpperCase()] || STATUS_CONFIG.PENDING
    : null;
  const isProvider = currentUser?.id === appointment.providerId;
  const hasMyRating = Boolean(allRatings.find((r) => r.reviewerId === currentUser?.id));

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/appointments')} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi Tiết Lịch Hẹn</Text>
        <TouchableOpacity
          style={styles.headerBack}
          onPress={() => {
            const isProvider = currentUser?.id === appointment?.providerId;
            const peerId = isProvider ? appointment?.receiverId : appointment?.providerId;
            router.push({ pathname: '/report/create', params: { targetId: peerId || appointment?.id, targetType: 'USER' } } as any);
          }}
        >
          <Ionicons name="alert-circle-outline" size={24} color={colors.danger} />
        </TouchableOpacity>
      </View>

      <View style={[styles.statusBadge, { backgroundColor: isDark ? `${statusCfg.color}26` : statusCfg.bg, alignSelf: 'center', marginBottom: Spacing.md }]}>
        <Text style={[styles.statusText, { color: isDark ? statusCfg.darkColor : statusCfg.color }]}>{statusCfg.label}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Main Info Box */}
        <View style={styles.sectionCard}>
          <Text style={styles.mainTitle}>{titleStr}</Text>
          {!!appointment.skillName && (
            <View style={styles.skillTag}>
              <Ionicons name="ribbon-outline" size={14} color={isDark ? '#38BDF8' : '#0284C7'} />
              <Text style={styles.skillText}>{appointment.skillName}</Text>
            </View>
          )}

          <Text style={styles.descText}>
            {appointment.description || (appointment as any).note || 'Không có mô tả chi tiết'}
          </Text>

          {/* Time Credit Banner */}
          <View style={styles.tcBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="time" size={20} color={colors.credit} />
              <Text style={styles.tcTitle}>Time Credit thanh toán</Text>
            </View>
            <Text style={styles.tcValue}>{tcAmount} TC</Text>
          </View>
        </View>

        {/* Schedule & Location */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>Thời Gian & Địa Điểm</Text>

          <View style={styles.infoRow}>
            <View style={styles.iconBox}>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.infoTextCol}>
              <Text style={styles.infoLabel}>Ngày hẹn</Text>
              <Text style={styles.infoValue}>{appointment.appointmentDate}</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.iconBox}>
              <Ionicons name="time-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.infoTextCol}>
              <Text style={styles.infoLabel}>Khung giờ</Text>
              <Text style={styles.infoValue}>
                {appointment.startTime?.slice(0, 5)} - {appointment.endTime?.slice(0, 5)}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.iconBox}>
              <Ionicons name={isOffline ? 'location-outline' : 'videocam-outline'} size={18} color={colors.primary} />
            </View>
            <View style={styles.infoTextCol}>
              <Text style={styles.infoLabel}>Hình thức hỗ trợ</Text>
              <Text style={styles.infoValue}>{isOffline ? 'Trực tiếp (Offline)' : 'Trực tuyến (Online Video Call)'}</Text>
            </View>
          </View>

          {(!!appointment.locationOrLink || !!(appointment as any).meetingLink || !!(appointment as any).location) && (
            <View style={styles.infoRow}>
              <View style={styles.iconBox}>
                <Ionicons name="link-outline" size={18} color={colors.primary} />
              </View>
              <View style={styles.infoTextCol}>
                <Text style={styles.infoLabel}>
                  {isOffline
                    ? 'Địa điểm gặp mặt'
                    : getMeetingPlatformLabel(activeMeetingLink)}
                </Text>
                <TouchableOpacity
                  disabled={isOffline || !hasValidMeetingLink}
                  onPress={() => {
                    if (hasValidMeetingLink) {
                      void openExternalUrlSafe(activeMeetingLink, 'Không mở được phòng họp');
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.infoValue,
                      hasValidMeetingLink && {
                        color: isDark ? '#38BDF8' : '#0284C7',
                        textDecorationLine: 'underline',
                      },
                    ]}
                  >
                    {appointment.locationOrLink || (appointment as any).meetingLink || (appointment as any).location}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Nút tiện ích Phòng học Online 1-chạm */}
          {!isOffline && statusStr !== 'CANCELLED' && statusStr !== 'COMPLETED' && (
            hasValidMeetingLink ? (
              <View style={styles.roomActionRow}>
                <TouchableOpacity
                  style={styles.joinRoomBtn}
                  onPress={() => void openExternalUrlSafe(activeMeetingLink, 'Không mở được phòng họp')}
                  accessibilityRole="button"
                >
                  <Ionicons name="videocam" size={17} color="#FFFFFF" />
                  <Text style={styles.joinRoomBtnText}>Vào phòng học</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.copyLinkBtn}
                  onPress={() => void handleCopyMeetingLink(activeMeetingLink)}
                  accessibilityRole="button"
                >
                  <Ionicons name="copy-outline" size={16} color={colors.primary} />
                  <Text style={styles.copyLinkBtnText}>Sao chép</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.autoMeetBtn, actionLoading && { opacity: 0.65 }]}
                onPress={() => void handleGenerateMeetRoom()}
                disabled={actionLoading}
                accessibilityRole="button"
              >
                <Ionicons name="sparkles-outline" size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
                <Text style={styles.autoMeetBtnText}>Tạo phòng HourLink Meet</Text>
              </TouchableOpacity>
            )
          )}

          {/* Nút xuất Lịch biểu (Google Calendar / .ics / Apple Calendar) */}
          {statusStr !== 'CANCELLED' && (
            <TouchableOpacity
              style={styles.calendarBtn}
              onPress={handleAddToCalendar}
              accessibilityRole="button"
            >
              <Ionicons name="calendar-outline" size={17} color={colors.primary} />
              <Text style={styles.calendarBtnText}>Thêm vào Lịch (Google / .ics)</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Lộ trình chuỗi buổi học (Follow-up Series) */}
        {hasSeriesInfo && (
          <View style={styles.sectionCard}>
            <View style={styles.seriesHeaderRow}>
              <Text style={[styles.sectionHeader, { marginBottom: 0 }]}>Lộ trình buổi học</Text>
              <View style={styles.sessionBadge}>
                <Text style={styles.sessionBadgeText}>{`Buổi ${appointment.sessionNumber || 1}`}</Text>
              </View>
            </View>

            {!!appointment.previousAppointmentId && (
              <TouchableOpacity
                style={styles.seriesLinkRow}
                onPress={() => router.push(`/appointment/${appointment.previousAppointmentId}` as any)}
                accessibilityRole="button"
              >
                <View style={styles.iconBox}>
                  <Ionicons name="return-up-back-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={styles.infoLabel}>Tiếp nối từ buổi trước</Text>
                  <Text style={styles.seriesLinkText} numberOfLines={1}>
                    {appointment.previousAppointmentTitle || 'Xem buổi học trước'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}

            {!!appointment.followUpAppointmentId && followUpStatusCfg && (
              <TouchableOpacity
                style={[styles.seriesLinkRow, !!appointment.previousAppointmentId && styles.seriesLinkRowBorder]}
                onPress={() => router.push(`/appointment/${appointment.followUpAppointmentId}` as any)}
                accessibilityRole="button"
              >
                <View style={styles.iconBox}>
                  <Ionicons name="arrow-forward-circle-outline" size={18} color={isDark ? '#D8B4FE' : '#7E22CE'} />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={styles.infoLabel}>Buổi học tiếp theo</Text>
                  <View style={styles.seriesFollowRow}>
                    <Text style={styles.seriesLinkText}>Xem buổi học tiếp theo</Text>
                    <View style={[styles.seriesMiniBadge, { backgroundColor: isDark ? `${followUpStatusCfg.color}26` : followUpStatusCfg.bg }]}>
                      <Text style={[styles.seriesMiniBadgeText, { color: isDark ? followUpStatusCfg.darkColor : followUpStatusCfg.color }]}>
                        {followUpStatusCfg.label}
                      </Text>
                    </View>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Participants */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeader}>Thành Viên Tham Gia</Text>

          <View style={styles.userBox}>
            <Avatar uri={appointment.providerAvatarUrl || (appointment as any).helper?.avatarUrl} name={appointment.providerName || (appointment as any).helper?.fullName} size={48} />
            <View style={styles.userInfo}>
              <Text style={styles.userRoleBadge}>NGƯỜI HỖ TRỢ (PROVIDER)</Text>
              <Text style={styles.userFullName}>
                {appointment.providerName || (appointment as any).helper?.fullName || 'Người hỗ trợ'}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.userBox}>
            <Avatar uri={appointment.receiverAvatarUrl || (appointment as any).receiver?.avatarUrl} name={appointment.receiverName || (appointment as any).receiver?.fullName} size={48} />
            <View style={styles.userInfo}>
              <Text style={[styles.userRoleBadge, { color: isDark ? '#C084FC' : '#9333EA' }]}>NGƯỜI NHẬN HỖ TRỢ (RECEIVER)</Text>
              <Text style={styles.userFullName}>
                {appointment.receiverName || (appointment as any).receiver?.fullName || 'Người nhận'}
              </Text>
            </View>
          </View>
        </View>

        {/* Bài tập & Chấm điểm của buổi học */}
        {['CONFIRMED', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED'].includes(statusStr) && (
          <AppointmentAssignmentsSection
            appointmentId={appointment.id}
            appointmentTitle={titleStr}
            skillName={appointment.skillName || (appointment as any).skill?.name || titleStr}
            categoryName={(appointment as any).skill?.category?.name || (appointment as any).categoryName}
            isMentor={currentUser?.id === (appointment.providerId || (appointment as any).provider?.id)}
          />
        )}

        {/* Trạng thái tranh chấp / Kết quả phân xử từ Quản trị viên */}
        {statusStr === 'DISPUTED' && (
          <View
            style={[
              styles.sectionCard,
              {
                borderColor: isDark ? 'rgba(251,146,60,0.45)' : '#FDBA74',
                backgroundColor: isDark ? 'rgba(234,88,12,0.14)' : '#FFF7ED',
              },
            ]}
          >
            <View style={styles.disputeHeaderRow}>
              <View style={styles.disputeTitleRow}>
                <Ionicons name="alert-circle" size={20} color={isDark ? '#FDBA74' : '#EA580C'} />
                <Text style={[styles.sectionHeader, { marginBottom: 0, color: isDark ? '#FDBA74' : '#C2410C' }]}>
                  Tranh chấp đang được xem xét
                </Text>
              </View>
              <View
                style={[
                  styles.disputeBadge,
                  { backgroundColor: isDark ? 'rgba(234,88,12,0.28)' : '#FFEDD5' },
                ]}
              >
                <Text style={[styles.disputeBadgeText, { color: isDark ? '#FED7AA' : '#9A3412' }]}>
                  Chờ Admin
                </Text>
              </View>
            </View>
            <Text style={[styles.disputeBodyText, { color: isDark ? '#FED7AA' : '#9A3412' }]}>
              {`${formatDisputeTc(tcAmount)} đang được tạm giữ an toàn chờ Quản trị viên phân xử.`}
            </Text>
            {!!appointment.dispute?.openedByName && (
              <Text style={[styles.disputeMetaText, { color: isDark ? '#FDBA74' : '#9A3412' }]}>
                <Text style={{ fontWeight: '700' }}>Người báo cáo: </Text>
                {appointment.dispute.openedByName}
              </Text>
            )}
            {!!appointment.dispute?.reason && (
              <Text style={[styles.disputeMetaText, { color: isDark ? '#FED7AA' : '#7C2D12' }]}>
                <Text style={{ fontWeight: '700' }}>Lý do: </Text>
                {appointment.dispute.reason}
              </Text>
            )}
          </View>
        )}

        {appointment.dispute?.status === 'RESOLVED' && (
          <View
            style={[
              styles.sectionCard,
              {
                borderColor: isDark ? 'rgba(52,211,153,0.45)' : '#6EE7B7',
                backgroundColor: isDark ? 'rgba(16,185,129,0.14)' : '#ECFDF5',
              },
            ]}
          >
            <View style={styles.disputeHeaderRow}>
              <View style={styles.disputeTitleRow}>
                <Ionicons name="shield-checkmark" size={20} color={isDark ? '#6EE7B7' : '#059669'} />
                <Text style={[styles.sectionHeader, { marginBottom: 0, color: isDark ? '#6EE7B7' : '#065F46' }]}>
                  Kết quả phân xử từ Quản trị viên
                </Text>
              </View>
              <View
                style={[
                  styles.disputeBadge,
                  { backgroundColor: isDark ? 'rgba(16,185,129,0.28)' : '#D1FAE5' },
                ]}
              >
                <Text style={[styles.disputeBadgeText, { color: isDark ? '#A7F3D0' : '#065F46' }]}>
                  {getDisputeResolutionLabel(appointment.dispute.resolutionType)}
                </Text>
              </View>
            </View>

            <View style={styles.disputeMetricRow}>
              <View
                style={[
                  styles.disputeMetricPill,
                  {
                    backgroundColor: isDark ? 'rgba(6,182,212,0.16)' : '#ECFEFF',
                    borderColor: isDark ? 'rgba(34,211,238,0.35)' : '#A5F3FC',
                  },
                ]}
              >
                <Text style={[styles.disputeMetricLabel, { color: isDark ? '#67E8F9' : '#0E7490' }]}>
                  Hoàn học viên
                </Text>
                <Text style={[styles.disputeMetricValue, { color: isDark ? '#A5F3FC' : '#155E75' }]}>
                  {`+${formatDisputeTc(appointment.dispute.refundAmount)}`}
                </Text>
              </View>
              <View
                style={[
                  styles.disputeMetricPill,
                  {
                    backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(52,211,153,0.4)' : '#A7F3D0',
                  },
                ]}
              >
                <Text style={[styles.disputeMetricLabel, { color: isDark ? '#6EE7B7' : '#047857' }]}>
                  Trả mentor
                </Text>
                <Text style={[styles.disputeMetricValue, { color: isDark ? '#A7F3D0' : '#065F46' }]}>
                  {`+${formatDisputeTc(appointment.dispute.providerPayoutAmount)}`}
                </Text>
              </View>
            </View>

            <Text style={[styles.disputeBodyText, { color: isDark ? '#D1FAE5' : '#065F46' }]}>
              {getDisputeOutcomeSummary(appointment.dispute, isProvider)}
            </Text>
            {!!appointment.dispute.resolutionNote && (
              <Text style={[styles.disputeMetaText, { color: isDark ? '#A7F3D0' : '#064E3B' }]}>
                <Text style={{ fontWeight: '700' }}>Ghi chú Admin: </Text>
                {appointment.dispute.resolutionNote}
              </Text>
            )}
            <Text style={[styles.disputeFooterMeta, { color: isDark ? '#6EE7B7' : '#047857' }]}>
              {`Xử lý bởi ${appointment.dispute.resolvedByName || 'Quản trị viên'}${
                appointment.dispute.resolvedAt
                  ? ` · ${new Date(appointment.dispute.resolvedAt).toLocaleString('vi-VN')}`
                  : ''
              }`}
            </Text>
          </View>
        )}

        {/* Additional details */}
        {(!!appointment.cancelReason || !!appointment.rescheduleProposedTime) && (
          <View style={[styles.sectionCard, { borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA', backgroundColor: isDark ? 'rgba(220,38,38,0.14)' : '#FEF2F2' }]}>
            <Text style={[styles.sectionHeader, { color: colors.danger }]}>Thông Tin Phản Hồi</Text>
            {!!appointment.cancelReason && (
              <Text style={{ color: isDark ? '#FCA5A5' : '#DC2626', fontSize: 13, marginTop: 4 }}>
                <Text style={{ fontWeight: '700' }}>Lý do hủy: </Text>
                {appointment.cancelReason}
              </Text>
            )}
            {!!appointment.rescheduleProposedTime && (
              <Text style={{ color: isDark ? '#FDBA74' : '#F97316', fontSize: 13, marginTop: 4 }}>
                <Text style={{ fontWeight: '700' }}>Thời gian đề xuất mới: </Text>
                {appointment.rescheduleProposedTime}
              </Text>
            )}
          </View>
        )}

        {/* Thông tin đánh giá của đối tác (họ đánh giá mình) */}
        {(() => {
          const partnerRating = allRatings.find(r => r.reviewerId !== currentUser?.id);
          if (!partnerRating) return null;
          return (
            <View style={[styles.sectionCard, { backgroundColor: isDark ? 'rgba(16,185,129,0.12)' : '#F0FDF4', borderColor: isDark ? 'rgba(52,211,153,0.35)' : '#BBF7D0', marginTop: 16 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar uri={partnerRating.reviewerAvatarUrl} name={partnerRating.reviewerName} size={28} />
                  <Text style={[styles.sectionHeader, { marginBottom: 0, color: isDark ? '#6EE7B7' : '#166534', marginLeft: 8 }]}>
                    {partnerRating.reviewerName} đánh giá bạn
                  </Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={partnerRating.overallStars >= star ? 'star' : 'star-outline'}
                      size={16}
                      color={partnerRating.overallStars >= star ? colors.warning : colors.border}
                    />
                  ))}
                </View>
              </View>

              {partnerRating.comment ? (
                <Text style={{ fontSize: 14, color: isDark ? '#A7F3D0' : '#166534', fontStyle: 'italic', marginBottom: 12 }}>
                  "{partnerRating.comment}"
                </Text>
              ) : (
                <Text style={{ fontSize: 14, color: colors.textMuted, fontStyle: 'italic', marginBottom: 12 }}>
                  Không có nhận xét.
                </Text>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {partnerRating.punctualityScore !== undefined && partnerRating.punctualityScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="time-outline" size={13} color={isDark ? '#6EE7B7' : '#15803D'} /><Text style={{ fontSize: 12, color: isDark ? '#6EE7B7' : '#15803D' }}>Đúng giờ: <Text style={{ fontWeight: '600' }}>{partnerRating.punctualityScore}</Text></Text></View>
                )}
                {partnerRating.attitudeScore !== undefined && partnerRating.attitudeScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="happy-outline" size={13} color={isDark ? '#6EE7B7' : '#15803D'} /><Text style={{ fontSize: 12, color: isDark ? '#6EE7B7' : '#15803D' }}>Thái độ: <Text style={{ fontWeight: '600' }}>{partnerRating.attitudeScore}</Text></Text></View>
                )}
                {partnerRating.communicationScore !== undefined && partnerRating.communicationScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="chatbubbles-outline" size={13} color={isDark ? '#6EE7B7' : '#15803D'} /><Text style={{ fontSize: 12, color: isDark ? '#6EE7B7' : '#15803D' }}>Giao tiếp: <Text style={{ fontWeight: '600' }}>{partnerRating.communicationScore}</Text></Text></View>
                )}
                {partnerRating.qualityScore !== undefined && partnerRating.qualityScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="school-outline" size={13} color={isDark ? '#6EE7B7' : '#15803D'} /><Text style={{ fontSize: 12, color: isDark ? '#6EE7B7' : '#15803D' }}>Chất lượng: <Text style={{ fontWeight: '600' }}>{partnerRating.qualityScore}</Text></Text></View>
                )}
              </View>
            </View>
          );
        })()}

        {/* Thông tin đánh giá của tôi (mình đánh giá họ) */}
        {(() => {
          const myRating = allRatings.find(r => r.reviewerId === currentUser?.id);
          if (!myRating) return null;
          return (
            <View style={[styles.sectionCard, { backgroundColor: colors.surfaceContainer, borderColor: colors.border, marginTop: 16 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar uri={myRating.reviewerAvatarUrl} name={myRating.reviewerName} size={28} />
                  <Text style={[styles.sectionHeader, { marginBottom: 0, color: colors.primary, marginLeft: 8 }]}>
                    Đánh giá của bạn
                  </Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Ionicons
                      key={star}
                      name={myRating.overallStars >= star ? 'star' : 'star-outline'}
                      size={16}
                      color={myRating.overallStars >= star ? colors.warning : colors.border}
                    />
                  ))}
                </View>
              </View>

              {myRating.comment ? (
                <Text style={{ fontSize: 14, color: colors.textSecondary, fontStyle: 'italic', marginBottom: 12 }}>
                  "{myRating.comment}"
                </Text>
              ) : (
                <Text style={{ fontSize: 14, color: colors.textMuted, fontStyle: 'italic', marginBottom: 12 }}>
                  Không có nhận xét.
                </Text>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {myRating.punctualityScore !== undefined && myRating.punctualityScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="time-outline" size={13} color={colors.textSecondary} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Đúng giờ: <Text style={{ fontWeight: '600' }}>{myRating.punctualityScore}</Text></Text></View>
                )}
                {myRating.attitudeScore !== undefined && myRating.attitudeScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="happy-outline" size={13} color={colors.textSecondary} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Thái độ: <Text style={{ fontWeight: '600' }}>{myRating.attitudeScore}</Text></Text></View>
                )}
                {myRating.communicationScore !== undefined && myRating.communicationScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="chatbubbles-outline" size={13} color={colors.textSecondary} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Giao tiếp: <Text style={{ fontWeight: '600' }}>{myRating.communicationScore}</Text></Text></View>
                )}
                {myRating.qualityScore !== undefined && myRating.qualityScore !== null && (
                  <View style={styles.ratingMetric}><Ionicons name="school-outline" size={13} color={colors.textSecondary} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Chất lượng: <Text style={{ fontWeight: '600' }}>{myRating.qualityScore}</Text></Text></View>
                )}
              </View>
            </View>
          );
        })()}
      </ScrollView>

      {/* Footer Actions */}
      {(isAwaitingResponse || canManageConfirmed || statusStr === 'IN_PROGRESS' || statusStr === 'COMPLETED') && (
        <View style={styles.footer}>
          {isAwaitingResponse && canAccept && (
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.success }]}
                onPress={() => handleRespond('CONFIRM')}
                disabled={actionLoading}
              >
                {actionLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnTextWhite}>Chấp nhận lịch</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: isDark ? 'rgba(220,38,38,0.16)' : '#FEE2E2', borderWidth: 1, borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA' }]}
                onPress={() => handleRespond('CANCEL')}
                disabled={actionLoading}
              >
                <Text style={{ color: colors.danger, fontWeight: '600' }}>Từ chối</Text>
              </TouchableOpacity>
            </View>
          )}

          {isAwaitingResponse && !canAccept && (
            <View style={styles.waitingBox}>
              <Ionicons name={isExpired ? 'alert-circle-outline' : 'hourglass-outline'} size={16} color="#B45309" />
              <Text style={styles.waitingText}>
                {isExpired ? 'Lịch đã quá giờ. Hãy đề xuất thời gian mới.' : 'Đang chờ người còn lại phản hồi đề xuất này'}
              </Text>
            </View>
          )}

          {isAwaitingResponse && (
            <View style={[styles.footerRow, { marginTop: 10 }]}>
              <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={openRescheduleModal} disabled={actionLoading}>
                <Ionicons name="calendar-outline" size={17} color="#2563EB" style={{ marginRight: 6 }} />
                <Text style={styles.secondaryBtnText}>Đổi lịch</Text>
              </TouchableOpacity>
              {!canAccept && (
                <TouchableOpacity style={[styles.actionBtn, styles.dangerBtn]} onPress={() => handleRespond('CANCEL')} disabled={actionLoading}>
                  <Text style={styles.dangerBtnText}>Hủy đề xuất</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {canManageConfirmed && (
            <>
              <View style={styles.footerRow}>
                {hasValidMeetingLink && (
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#2563EB' }]}
                    onPress={() => void openExternalUrlSafe(activeMeetingLink, 'Không mở được phòng họp')}
                  >
                    <Ionicons name="videocam" size={18} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={styles.btnTextWhite}>Vào phòng học</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#0D9488' }]}
                  onPress={handleVerify}
                >
                  <Ionicons name={isOffline ? 'qr-code' : 'keypad'} size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.btnTextWhite}>
                    {hasValidMeetingLink
                      ? `Bắt đầu (${isOffline ? 'QR' : 'OTP'})`
                      : `Bắt Đầu / Xác Thực ${isOffline ? 'QR Code' : 'OTP'}`}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.footerRow, { marginTop: 10 }]}>
                <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={openRescheduleModal} disabled={actionLoading}>
                  <Ionicons name="calendar-outline" size={17} color="#2563EB" style={{ marginRight: 6 }} />
                  <Text style={styles.secondaryBtnText}>Đổi lịch</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, styles.dangerBtn]} onPress={() => handleRespond('CANCEL')} disabled={actionLoading}>
                  <Text style={styles.dangerBtnText}>Hủy lịch</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {statusStr === 'IN_PROGRESS' && (
            <View style={styles.footerRow}>
              {hasValidMeetingLink && (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#2563EB' }]}
                  onPress={() => void openExternalUrlSafe(activeMeetingLink, 'Không mở được phòng họp')}
                >
                  <Ionicons name="videocam" size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.btnTextWhite}>Vào phòng học</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.primary }]} onPress={() => setShowModal(true)}>
                <Ionicons name="checkmark-done-circle" size={18} color="#FFF" style={{ marginRight: 6 }} />
                <Text style={styles.btnTextWhite}>Xác Nhận Hoàn Thành</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Nút Đánh giá & Đặt tiếp buổi học — hiện khi COMPLETED */}
          {statusStr === 'COMPLETED' && (() => {
            const otherUserId = isProvider ? appointment.receiverId : appointment.providerId;
            const otherUserName = isProvider ? appointment.receiverName : appointment.providerName;
            const otherUserAvatar = isProvider ? appointment.receiverAvatarUrl : appointment.providerAvatarUrl;
            return (
              <View style={styles.footerStack}>
                {!hasMyRating && (
                  <TouchableOpacity
                    style={[styles.footerFullBtn, { backgroundColor: '#7C3AED' }]}
                    onPress={() =>
                      router.push({
                        pathname: '/rating',
                        params: {
                          appointmentId: appointment.id,
                          revieweeId: otherUserId ?? '',
                          revieweeName: otherUserName ?? '',
                          revieweeAvatar: otherUserAvatar ?? '',
                          appointmentTitle: titleStr,
                        },
                      } as any)
                    }
                    accessibilityRole="button"
                  >
                    <Ionicons name="star" size={18} color="#FFF" style={{ marginRight: 8 }} />
                    <Text style={styles.btnTextWhite}>{`Đánh giá ${otherUserName ?? 'người dùng'}`}</Text>
                  </TouchableOpacity>
                )}

                {hasActiveOrDoneFollowUp ? (
                  <TouchableOpacity
                    style={[styles.footerFullBtn, styles.followUpViewBtn]}
                    onPress={() => router.push(`/appointment/${appointment.followUpAppointmentId}` as any)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="arrow-forward-circle-outline"
                      size={18}
                      color={isDark ? '#D8B4FE' : '#7E22CE'}
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.followUpViewBtnText}>Xem buổi học tiếp theo</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.footerFullBtn, { backgroundColor: colors.primary }]}
                    onPress={() => setShowFollowUpModal(true)}
                    accessibilityRole="button"
                  >
                    <Ionicons name="calendar-outline" size={18} color={colors.onPrimary} style={{ marginRight: 8 }} />
                    <Text style={[styles.btnTextWhite, { color: colors.onPrimary }]}>Đặt buổi học tiếp theo</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })()}
        </View>
      )}

      {/* Completion Modal */}
      <CancelAppointmentModal
        visible={showCancelModal}
        appointmentTitle={appointment.title}
        loading={actionLoading}
        onClose={() => setShowCancelModal(false)}
        onSubmit={submitCancellation}
      />

      <FollowUpBookingModal
        visible={showFollowUpModal}
        sourceAppointment={appointment}
        currentUserId={currentUser?.id}
        onClose={() => setShowFollowUpModal(false)}
        onSuccess={(created) => {
          setShowFollowUpModal(false);
          void fetchDetail();
          showAppAlert({
            type: 'success',
            title: 'Đã gửi đề xuất buổi học tiếp theo',
            message: `Đề xuất "${created.title}" đã được gửi cho đối tác xác nhận.`,
            confirmText: 'Xem lịch hẹn mới',
            cancelText: 'Ở lại',
            onConfirm: () => router.push(`/appointment/${created.id}` as any),
          });
        }}
      />

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <TouchableWithoutFeedback
          onPress={Platform.OS === 'web' ? undefined : Keyboard.dismiss}
          disabled={Platform.OS === 'web'}
          accessible={false}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Xác Nhận Hoàn Thành</Text>
              <Text style={styles.modalSub}>
                {hasIssue
                  ? 'Lịch hẹn sẽ chuyển sang tranh chấp và Time Credit chưa được chuyển.'
                  : 'Chỉ cần một người xác nhận. Lịch hẹn sẽ hoàn thành và Time Credit được chuyển ngay.'}
              </Text>

              <Text style={styles.inputLabel}>Thời lượng thực tế (phút):</Text>
              <TextInput
                style={styles.input}
                value={actualDuration}
                onChangeText={setActualDuration}
                keyboardType="numeric"
                placeholder="Ví dụ: 60"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.inputLabel}>Nội dung đã hoàn thành / trao đổi:</Text>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                value={contentCompleted}
                onChangeText={setContentCompleted}
                multiline
                placeholder="Mô tả tóm tắt những gì hai bên đã trao đổi..."
                placeholderTextColor={colors.textMuted}
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.textPrimary }}>Có tranh chấp / vấn đề phát sinh?</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>Bật nếu buổi hỗ trợ không đạt chất lượng hoặc vi phạm</Text>
                </View>
                <Switch value={hasIssue} onValueChange={setHasIssue} trackColor={{ false: colors.outlineVariant, true: '#FECACA' }} thumbColor={hasIssue ? '#DC2626' : '#F8FAFC'} />
              </View>

              {hasIssue && (
                <>
                  <Text style={[styles.inputLabel, { color: colors.danger }]}>Mô tả chi tiết vấn đề:</Text>
                  <TextInput
                    style={[styles.input, { height: 70, textAlignVertical: 'top', borderColor: isDark ? 'rgba(248,113,113,0.5)' : '#FECACA', backgroundColor: isDark ? 'rgba(220,38,38,0.12)' : '#FEF2F2' }]}
                    value={issueDescription}
                    onChangeText={setIssueDescription}
                    multiline
                    placeholder="Vui lòng ghi rõ lý do để admin hỗ trợ giải quyết tranh chấp..."
                    placeholderTextColor={colors.textMuted}
                  />
                </>
              )}

              <View style={styles.modalBtnRow}>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.surfaceContainerHigh }]} onPress={() => setShowModal(false)}>
                  <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, { backgroundColor: hasIssue ? '#DC2626' : colors.primary }]}
                  onPress={submitCompletion}
                  disabled={actionLoading}
                >
                  {actionLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.btnTextWhite}>{hasIssue ? 'Gửi Báo Cáo' : 'Hoàn Tất'}</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Reschedule Modal */}
      <Modal visible={showRescheduleModal} transparent animationType="slide" onRequestClose={() => setShowRescheduleModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Đề Xuất Đổi Lịch</Text>
            <Text style={styles.modalSub}>Chọn thời gian mới. Người còn lại cần chấp nhận trước khi lịch được xác nhận lại.</Text>

            <Text style={styles.inputLabel}>Ngày hẹn mới *</Text>
            <TouchableOpacity style={styles.pickerField} onPress={() => setReschedulePicker('date')}>
              <Ionicons name="calendar-outline" size={19} color="#2563EB" />
              <Text style={styles.pickerFieldText}>{rescheduleDate || 'Chọn ngày'}</Text>
              <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Bắt đầu *</Text>
                <TouchableOpacity style={styles.pickerField} onPress={() => setReschedulePicker('start')}>
                  <Ionicons name="time-outline" size={18} color="#2563EB" />
                  <Text style={styles.pickerFieldText}>{rescheduleStart || 'Chọn giờ'}</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Kết thúc *</Text>
                <TouchableOpacity style={styles.pickerField} onPress={() => setReschedulePicker('end')}>
                  <Ionicons name="time-outline" size={18} color="#2563EB" />
                  <Text style={styles.pickerFieldText}>{rescheduleEnd || 'Chọn giờ'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.surfaceContainerHigh }]} onPress={() => setShowRescheduleModal(false)}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: '#2563EB' }]} onPress={submitReschedule} disabled={actionLoading}>
                {actionLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnTextWhite}>Gửi đề xuất</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <DateTimePickerModal
          visible={reschedulePicker !== null}
          mode={reschedulePicker === 'date' ? 'date' : 'time'}
          initialValue={reschedulePicker === 'date'
            ? rescheduleDate
            : reschedulePicker === 'start' ? rescheduleStart : rescheduleEnd}
          title={reschedulePicker === 'date'
            ? 'Chọn ngày hẹn mới'
            : reschedulePicker === 'start' ? 'Chọn giờ bắt đầu' : 'Chọn giờ kết thúc'}
          onClose={() => setReschedulePicker(null)}
          onSelect={(value) => {
            if (reschedulePicker === 'date') setRescheduleDate(value);
            else if (reschedulePicker === 'start') setRescheduleStart(value);
            else setRescheduleEnd(value);
          }}
        />
      </Modal>

      {/* Provide Link Modal */}
      <Modal visible={showLinkModal} transparent animationType="fade" onRequestClose={() => setShowLinkModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cung Cấp Link Họp</Text>
            <Text style={styles.modalSub}>Vì đây là buổi hỗ trợ Online, bạn cần cung cấp link Google Meet, Zoom... để người nhận tham gia.</Text>

            <Text style={styles.inputLabel}>Link họp / Phòng học *</Text>
            <TextInput
              style={styles.input}
              value={meetingLink}
              onChangeText={setMeetingLink}
              placeholder="https://meet.google.com/..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={[styles.autoMeetBtn, { marginTop: 10 }]}
              onPress={() => setMeetingLink(generateHourLinkMeetUrl())}
            >
              <Ionicons name="sparkles-outline" size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
              <Text style={styles.autoMeetBtnText}>Tạo phòng HourLink Meet tự động</Text>
            </TouchableOpacity>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={[styles.modalBtn, { backgroundColor: colors.surfaceContainerHigh }]} onPress={() => setShowLinkModal(false)}>
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.success }]}
                onPress={() => {
                  if (!/^https?:\/\//i.test(meetingLink.trim())) {
                    Alert.alert('Lỗi', 'Link họp phải bắt đầu bằng http:// hoặc https://');
                    return;
                  }
                  handleRespond('CONFIRM', meetingLink.trim());
                }}
                disabled={actionLoading}
              >
                {actionLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.btnTextWhite}>Xác Nhận</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.lg },
  loadingText: { marginTop: 12, color: colors.textSecondary },
  errorTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginTop: 12, marginBottom: 16 },
  backBtn: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: colors.primary, borderRadius: Radius.md },
  backBtnText: { color: colors.onPrimary, fontWeight: '600' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBack: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  statusText: { fontSize: 12, fontWeight: '700' },

  scrollContent: { padding: Spacing.md, paddingBottom: 40, gap: 16 },

  sectionCard: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  mainTitle: { fontSize: 20, fontWeight: '700', color: colors.textPrimary, marginBottom: 8 },
  skillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    marginBottom: 12,
  },
  skillText: { fontSize: 13, color: isDark ? '#38BDF8' : '#0284C7', fontWeight: '600', marginLeft: 6 },
  descText: { fontSize: 14, color: colors.textSecondary, lineHeight: 22, marginBottom: 16 },

  tcBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#FEF3C7',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  tcTitle: { fontSize: 13, fontWeight: '600', color: isDark ? '#FDE68A' : '#92400E', marginLeft: 6 },
  tcValue: { fontSize: 16, fontWeight: '700', color: isDark ? '#FBBF24' : '#B45309' },

  sectionHeader: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginBottom: 14 },
  ratingMetric: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  iconBox: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: colors.surfaceContainer,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  infoTextCol: { flex: 1 },
  infoLabel: { fontSize: 12, color: colors.textMuted, marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },

  userBox: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  userInfo: { marginLeft: 12, flex: 1 },
  userRoleBadge: { fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: 2 },
  userFullName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },

  footer: {
    padding: Spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: Radius.md,
  },
  btnTextWhite: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  waitingBox: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 12, borderRadius: Radius.md,
    backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FFFBEB',
    borderWidth: 1, borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
  },
  waitingText: { color: isDark ? '#FBBF24' : '#B45309', fontSize: 13, fontWeight: '600' },
  secondaryBtn: {
    backgroundColor: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
    borderWidth: 1, borderColor: isDark ? 'rgba(96, 165, 250, 0.35)' : '#BFDBFE',
  },
  secondaryBtnText: { color: isDark ? '#60A5FA' : '#2563EB', fontWeight: '700', fontSize: 14 },
  dangerBtn: {
    backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
    borderWidth: 1, borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
  },
  dangerBtnText: { color: colors.danger, fontWeight: '700', fontSize: 14 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: Spacing.lg },
  modalCard: {
    backgroundColor: colors.surfaceCard, borderWidth: isDark ? 1 : 0, borderColor: colors.border,
    borderRadius: Radius.xl, padding: Spacing.lg, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, elevation: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginBottom: 6, textAlign: 'center' },
  modalSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginBottom: 16, lineHeight: 18 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: colors.textPrimary, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: Radius.md,
    backgroundColor: colors.surfaceContainer,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.textPrimary,
  },
  pickerField: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: colors.border, borderRadius: Radius.md,
    backgroundColor: colors.surfaceContainer,
    paddingHorizontal: 12, paddingVertical: 10,
  },
  pickerFieldText: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  roomActionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  joinRoomBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#2563EB', paddingVertical: 11, paddingHorizontal: 14, borderRadius: Radius.md,
  },
  joinRoomBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  copyLinkBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 11, paddingHorizontal: 14, borderRadius: Radius.md,
    borderWidth: 1, borderColor: colors.outline, backgroundColor: colors.surfaceContainer,
  },
  copyLinkBtnText: { color: colors.primary, fontSize: 13.5, fontWeight: '700' },
  autoMeetBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 11, paddingHorizontal: 14, borderRadius: Radius.md,
    borderWidth: 1, borderColor: isDark ? 'rgba(96, 165, 250, 0.45)' : '#93C5FD',
    backgroundColor: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
    marginTop: 8,
  },
  autoMeetBtnText: { color: isDark ? '#93C5FD' : '#2563EB', fontSize: 13.5, fontWeight: '700' },
  calendarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: Radius.md,
    borderWidth: 1, borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
    marginTop: 10,
  },
  calendarBtnText: { color: isDark ? '#6EE7B7' : '#047857', fontSize: 13, fontWeight: '700' },
  seriesHeaderRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12,
  },
  sessionBadge: {
    backgroundColor: isDark ? 'rgba(147, 51, 234, 0.24)' : '#F3E8FF',
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.full,
  },
  sessionBadgeText: { fontSize: 11.5, fontWeight: '700', color: isDark ? '#D8B4FE' : '#7E22CE' },
  seriesLinkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  seriesLinkRowBorder: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 12 },
  seriesLinkText: { fontSize: 13.5, fontWeight: '600', color: colors.textPrimary },
  seriesFollowRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  seriesMiniBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radius.full },
  seriesMiniBadgeText: { fontSize: 11, fontWeight: '700' },
  footerStack: { flexDirection: 'column', gap: 10 },
  footerFullBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 13, borderRadius: Radius.md,
  },
  followUpViewBtn: {
    backgroundColor: isDark ? 'rgba(147, 51, 234, 0.18)' : '#F3E8FF',
    borderWidth: 1, borderColor: isDark ? 'rgba(216, 180, 254, 0.4)' : '#D8B4FE',
  },
  followUpViewBtnText: { color: isDark ? '#D8B4FE' : '#7E22CE', fontWeight: '700', fontSize: 14 },
  disputeHeaderRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    flexWrap: 'wrap', gap: 8, marginBottom: 10,
  },
  disputeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  disputeBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.full },
  disputeBadgeText: { fontSize: 11.5, fontWeight: '700' },
  disputeBodyText: { fontSize: 13.5, lineHeight: 20, marginBottom: 8 },
  disputeMetaText: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  disputeFooterMeta: { fontSize: 12, marginTop: 10, fontWeight: '600' },
  disputeMetricRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  disputeMetricPill: {
    flex: 1, borderRadius: Radius.md, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12,
  },
  disputeMetricLabel: { fontSize: 11.5, fontWeight: '600' },
  disputeMetricValue: { fontSize: 16, fontWeight: '700', marginTop: 2 },
});
