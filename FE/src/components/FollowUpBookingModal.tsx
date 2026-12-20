import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import AppointmentApi from '@api/appointment';
import WalletApi from '@api/wallet';
import Avatar from '@components/Avatar';
import DateTimePickerModal from '@components/DateTimePickerModal';
import PartnerAvailabilityPanel from '@components/PartnerAvailabilityPanel';
import { showAppAlert } from '@components/AppAlertModal';
import { generateHourLinkMeetUrl } from '@utils/meetingRoom';
import {
  addDaysToLocalDate,
  buildFollowUpInitialState,
  computeDurationHours,
  computeEndTimeFromDuration,
  validateFollowUpForm,
} from '@utils/followUpBooking';
import type { AppointmentItem } from '@types';

const QUICK_CREDITS = [0.5, 1, 1.5, 2, 3];

export interface FollowUpBookingModalProps {
  visible: boolean;
  sourceAppointment: AppointmentItem | null;
  currentUserId?: string;
  onClose: () => void;
  onSuccess: (created: AppointmentItem) => void;
}

export default function FollowUpBookingModal({
  visible,
  sourceAppointment,
  currentUserId,
  onClose,
  onSuccess,
}: FollowUpBookingModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [nextSessionNumber, setNextSessionNumber] = useState(2);
  const [title, setTitle] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [meetingType, setMeetingType] = useState<'ONLINE' | 'OFFLINE'>('ONLINE');
  const [locationOrLink, setLocationOrLink] = useState('');
  const [timeCreditText, setTimeCreditText] = useState('1');
  const [notes, setNotes] = useState('');
  const [activePicker, setActivePicker] = useState<'date' | 'start' | 'end' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);

  const isReceiver = Boolean(
    sourceAppointment && currentUserId && currentUserId === sourceAppointment.receiverId
  );

  useEffect(() => {
    if (!visible || !sourceAppointment) return;

    const initial = buildFollowUpInitialState(sourceAppointment);
    setNextSessionNumber(initial.nextSessionNumber);
    setTitle(initial.title);
    setAppointmentDate(initial.appointmentDate);
    setStartTime(initial.startTime);
    setEndTime(initial.endTime);
    setMeetingType(initial.meetingType);
    setLocationOrLink(initial.locationOrLink);
    setTimeCreditText(String(initial.timeCreditAmount));
    setNotes(initial.notes);
    setActivePicker(null);
    setErrorMessage('');
    setWalletBalance(null);

    if (currentUserId && currentUserId === sourceAppointment.receiverId) {
      let active = true;
      setWalletLoading(true);
      WalletApi.getMyWallet()
        .then((res) => {
          const bal = res.data?.data?.balance;
          if (active && typeof bal === 'number' && Number.isFinite(bal)) {
            setWalletBalance(bal);
          }
        })
        .catch(() => {
          // Ngoại tuyến hoặc lỗi tạm thời: không chặn người dùng gửi đề xuất
        })
        .finally(() => {
          if (active) setWalletLoading(false);
        });
      return () => {
        active = false;
      };
    }
  }, [visible, sourceAppointment, currentUserId]);

  if (!sourceAppointment) return null;

  const isUserProvider = Boolean(currentUserId && currentUserId === sourceAppointment.providerId);
  const partnerName = isUserProvider
    ? sourceAppointment.receiverName
    : sourceAppointment.providerName;
  const partnerAvatar = isUserProvider
    ? sourceAppointment.receiverAvatarUrl
    : sourceAppointment.providerAvatarUrl;
  const partnerRoleLabel = isUserProvider ? 'Người nhận hỗ trợ' : 'Người hỗ trợ';

  const numericTc = parseFloat(timeCreditText.replace(',', '.'));
  const hasInsufficientBalance =
    isReceiver &&
    walletBalance !== null &&
    Number.isFinite(numericTc) &&
    walletBalance < numericTc;

  const todayNow = new Date();
  const quickDateOptions = [
    { label: 'Ngày mai', value: addDaysToLocalDate(todayNow, 1) },
    { label: '+3 ngày', value: addDaysToLocalDate(todayNow, 3) },
    { label: '+7 ngày', value: addDaysToLocalDate(todayNow, 7) },
  ];

  const handleClose = () => {
    if (submitting) return;
    setActivePicker(null);
    onClose();
  };

  const handleStartTimeSelected = (value: string) => {
    const currentDuration = computeDurationHours(startTime, endTime);
    setStartTime(value);
    setEndTime(computeEndTimeFromDuration(value, currentDuration));
    if (errorMessage) setErrorMessage('');
  };

  const handleQuickCredit = (credit: number) => {
    setTimeCreditText(String(credit));
    setEndTime(computeEndTimeFromDuration(startTime, credit));
    if (errorMessage) setErrorMessage('');
  };

  const handleFormatChange = (nextFormat: 'ONLINE' | 'OFFLINE') => {
    if (nextFormat === meetingType) return;
    setMeetingType(nextFormat);
    if (nextFormat === 'ONLINE' && !/^https?:\/\//i.test(locationOrLink.trim())) {
      setLocationOrLink('');
    }
    if (nextFormat === 'OFFLINE' && /^https?:\/\//i.test(locationOrLink.trim())) {
      setLocationOrLink('');
    }
    if (errorMessage) setErrorMessage('');
  };

  const handleSubmit = async () => {
    const validationError = validateFollowUpForm({
      title,
      appointmentDate,
      startTime,
      endTime,
      meetingType,
      locationOrLink,
      timeCreditAmount: timeCreditText,
    });
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const parsedTc = parseFloat(timeCreditText.replace(',', '.'));
    setErrorMessage('');
    setSubmitting(true);
    try {
      const response = await AppointmentApi.createFollowUp(sourceAppointment.id, {
        title: title.trim(),
        description: sourceAppointment.description,
        appointmentDate: appointmentDate.trim(),
        startTime: `${startTime.trim().slice(0, 5)}:00`,
        endTime: `${endTime.trim().slice(0, 5)}:00`,
        meetingType,
        locationOrLink: locationOrLink.trim() || undefined,
        timeCreditAmount: parsedTc,
        notes: notes.trim() || undefined,
      });

      const created = response.data?.data;
      if (!created) {
        throw new Error('Máy chủ không trả về thông tin lịch hẹn mới.');
      }
      onSuccess(created);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể gửi đề xuất buổi học tiếp theo. Vui lòng thử lại.';
      setErrorMessage(msg);
      showAppAlert({
        type: 'error',
        title: 'Không thể đặt buổi tiếp theo',
        message: msg,
        confirmText: 'Đã hiểu',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle}>Đặt buổi học tiếp theo</Text>
              <View style={styles.sessionPill}>
                <Text style={styles.sessionPillText}>{`Buổi ${nextSessionNumber}`}</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Partner & Skill Summary */}
            <View style={styles.summaryCard}>
              <Avatar uri={partnerAvatar} name={partnerName} size={44} />
              <View style={styles.summaryInfo}>
                <Text style={styles.summaryRole}>{partnerRoleLabel}</Text>
                <Text style={styles.summaryName} numberOfLines={1}>
                  {partnerName || 'Đối tác học tập'}
                </Text>
                {!!sourceAppointment.skillName && (
                  <View style={styles.skillPill}>
                    <Ionicons
                      name="ribbon-outline"
                      size={12}
                      color={isDark ? '#38BDF8' : '#0284C7'}
                    />
                    <Text style={styles.skillPillText} numberOfLines={1}>
                      {sourceAppointment.skillName}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Title */}
            <Text style={styles.label}>Tiêu đề buổi học *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={(value) => {
                setTitle(value);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder="Ví dụ: Hỗ trợ N3 (Buổi 2)"
              placeholderTextColor={colors.textMuted}
              maxLength={255}
            />

            {/* Quick Date Chips */}
            <Text style={styles.label}>Chọn nhanh ngày hẹn</Text>
            <View style={styles.chipRow}>
              {quickDateOptions.map((opt) => {
                const active = appointmentDate === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setAppointmentDate(opt.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Date Picker Field */}
            <Text style={styles.label}>Ngày hẹn *</Text>
            <TouchableOpacity
              style={styles.pickerField}
              onPress={() => setActivePicker('date')}
              accessibilityRole="button"
            >
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              <Text style={styles.pickerFieldText}>
                {appointmentDate || 'Chọn ngày'}
              </Text>
              <Ionicons name="chevron-down" size={17} color={colors.textMuted} />
            </TouchableOpacity>

            {/* Start / End Time */}
            <View style={styles.rowGap}>
              <View style={styles.flex1}>
                <Text style={styles.label}>Bắt đầu *</Text>
                <TouchableOpacity
                  style={styles.pickerField}
                  onPress={() => setActivePicker('start')}
                  accessibilityRole="button"
                >
                  <Ionicons name="time-outline" size={18} color={colors.primary} />
                  <Text style={styles.pickerFieldText}>{startTime}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.label}>Kết thúc *</Text>
                <TouchableOpacity
                  style={styles.pickerField}
                  onPress={() => setActivePicker('end')}
                  accessibilityRole="button"
                >
                  <Ionicons name="time-outline" size={18} color={colors.primary} />
                  <Text style={styles.pickerFieldText}>{endTime}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <PartnerAvailabilityPanel
              partnerId={isUserProvider ? sourceAppointment.receiverId : sourceAppointment.providerId}
              partnerName={partnerName}
              selectedDate={appointmentDate}
              selectedStartTime={startTime}
              selectedEndTime={endTime}
              preferredDurationHours={computeDurationHours(startTime, endTime)}
              onSelectSlot={(pickedStart, pickedEnd, pickedHours) => {
                setStartTime(pickedStart);
                setEndTime(pickedEnd);
                setTimeCreditText(String(pickedHours));
                if (errorMessage) setErrorMessage('');
              }}
            />

            {/* Meeting Format */}
            <Text style={styles.label}>Hình thức học</Text>
            <View style={styles.rowGap}>
              <TouchableOpacity
                style={[styles.formatBtn, meetingType === 'ONLINE' && styles.formatBtnActive]}
                onPress={() => handleFormatChange('ONLINE')}
                accessibilityRole="button"
              >
                <Ionicons
                  name="videocam-outline"
                  size={17}
                  color={meetingType === 'ONLINE' ? colors.onPrimary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.formatBtnText,
                    meetingType === 'ONLINE' && styles.formatBtnTextActive,
                  ]}
                >
                  Trực tuyến (Online)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.formatBtn, meetingType === 'OFFLINE' && styles.formatBtnActive]}
                onPress={() => handleFormatChange('OFFLINE')}
                accessibilityRole="button"
              >
                <Ionicons
                  name="location-outline"
                  size={17}
                  color={meetingType === 'OFFLINE' ? colors.onPrimary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.formatBtnText,
                    meetingType === 'OFFLINE' && styles.formatBtnTextActive,
                  ]}
                >
                  Trực tiếp (Offline)
                </Text>
              </TouchableOpacity>
            </View>

            {/* Location or Meeting Link */}
            <Text style={styles.label}>
              {meetingType === 'ONLINE'
                ? 'Link phòng học (tuỳ chọn)'
                : 'Địa điểm gặp mặt *'}
            </Text>
            <TextInput
              style={styles.input}
              value={locationOrLink}
              onChangeText={(value) => {
                setLocationOrLink(value);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder={
                meetingType === 'ONLINE'
                  ? 'Để trống sẽ tự tạo phòng HourLink Meet mới'
                  : 'Nhập địa chỉ hoặc nơi gặp mặt...'
              }
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {meetingType === 'ONLINE' && (
              <TouchableOpacity
                style={styles.autoMeetBtn}
                onPress={() => {
                  setLocationOrLink(generateHourLinkMeetUrl());
                  if (errorMessage) setErrorMessage('');
                }}
                accessibilityRole="button"
              >
                <Ionicons
                  name="sparkles-outline"
                  size={16}
                  color={isDark ? '#93C5FD' : '#2563EB'}
                />
                <Text style={styles.autoMeetBtnText}>Tạo phòng HourLink Meet mới</Text>
              </TouchableOpacity>
            )}

            {/* Time Credit */}
            <Text style={styles.label}>Time Credit (TC) *</Text>
            <View style={styles.chipRow}>
              {QUICK_CREDITS.map((credit) => {
                const active = Number.isFinite(numericTc) && Math.abs(numericTc - credit) < 0.001;
                return (
                  <TouchableOpacity
                    key={String(credit)}
                    style={[styles.creditChip, active && styles.chipActive]}
                    onPress={() => handleQuickCredit(credit)}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {`${credit} TC`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              value={timeCreditText}
              onChangeText={(value) => {
                setTimeCreditText(value);
                if (errorMessage) setErrorMessage('');
              }}
              keyboardType={Platform.OS === 'ios' ? 'decimal-pad' : 'numeric'}
              placeholder="0.5 – 24"
              placeholderTextColor={colors.textMuted}
            />

            {/* Notes */}
            <Text style={styles.label}>Ghi chú cho buổi này (tuỳ chọn)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Ví dụ: Tiếp tục phần nghe hiểu bài 4 và chữa bài tập..."
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              maxLength={500}
            />

            {/* Escrow Notice Banner */}
            <View
              style={[
                styles.escrowBanner,
                hasInsufficientBalance && styles.escrowBannerWarn,
              ]}
            >
              <Ionicons
                name={hasInsufficientBalance ? 'warning-outline' : 'shield-checkmark-outline'}
                size={18}
                color={
                  hasInsufficientBalance
                    ? isDark ? '#FBBF24' : '#B45309'
                    : isDark ? '#34D399' : '#047857'
                }
              />
              <View style={styles.escrowTextWrap}>
                {isReceiver ? (
                  <>
                    <Text
                      style={[
                        styles.escrowTitle,
                        hasInsufficientBalance && styles.escrowTitleWarn,
                      ]}
                    >
                      {walletLoading
                        ? 'Đang kiểm tra số dư ví...'
                        : walletBalance !== null
                          ? `Số dư khả dụng: ${walletBalance.toFixed(1)} TC`
                          : 'Tạm giữ Time Credit an toàn (Escrow)'}
                    </Text>
                    <Text
                      style={[
                        styles.escrowSub,
                        hasInsufficientBalance && styles.escrowSubWarn,
                      ]}
                    >
                      {hasInsufficientBalance
                        ? 'Số dư hiện tại thấp hơn mức Time Credit của buổi này. Bạn vẫn có thể gửi đề xuất, nhưng hãy bổ sung TC trước khi đối tác xác nhận.'
                        : 'Time Credit chỉ được tạm giữ sau khi đối tác xác nhận đề xuất này.'}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={styles.escrowTitle}>An toàn với Time Credit Escrow</Text>
                    <Text style={styles.escrowSub}>
                      Time Credit của học viên sẽ được tạm giữ tự động khi học viên đồng ý buổi học này.
                    </Text>
                  </>
                )}
              </View>
            </View>

            {/* Inline Error */}
            {!!errorMessage && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}
          </ScrollView>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={submitting}
              accessibilityRole="button"
            >
              <Text style={styles.cancelBtnText}>Hủy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.disabledBtn]}
              onPress={() => void handleSubmit()}
              disabled={submitting}
              accessibilityRole="button"
            >
              {submitting ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <View style={styles.submitInner}>
                  <Ionicons name="paper-plane-outline" size={16} color={colors.onPrimary} />
                  <Text style={styles.submitBtnText}>{`Gửi đề xuất Buổi ${nextSessionNumber}`}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <DateTimePickerModal
        visible={activePicker !== null}
        mode={activePicker === 'date' ? 'date' : 'time'}
        initialValue={
          activePicker === 'date'
            ? appointmentDate
            : activePicker === 'start'
              ? startTime
              : endTime
        }
        title={
          activePicker === 'date'
            ? 'Chọn ngày buổi học tiếp theo'
            : activePicker === 'start'
              ? 'Chọn giờ bắt đầu'
              : 'Chọn giờ kết thúc'
        }
        onClose={() => setActivePicker(null)}
        onSelect={(value) => {
          if (activePicker === 'date') {
            setAppointmentDate(value);
            if (errorMessage) setErrorMessage('');
          } else if (activePicker === 'start') {
            handleStartTimeSelected(value);
          } else {
            setEndTime(value);
            if (errorMessage) setErrorMessage('');
          }
        }}
      />
    </Modal>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surfaceCard,
      borderTopLeftRadius: Radius.xl,
      borderTopRightRadius: Radius.xl,
      borderTopWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      maxHeight: '90%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.2,
      shadowRadius: 12,
      elevation: 16,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitleWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    sessionPill: {
      backgroundColor: isDark ? 'rgba(147, 51, 234, 0.24)' : '#F3E8FF',
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: Radius.full,
    },
    sessionPillText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: isDark ? '#D8B4FE' : '#7E22CE',
    },
    closeBtn: {
      padding: 4,
    },
    scroll: {
      flexShrink: 1,
    },
    scrollContent: {
      padding: Spacing.md,
      paddingBottom: 24,
    },
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceContainer,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 12,
      marginBottom: 8,
    },
    summaryInfo: {
      flex: 1,
    },
    summaryRole: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      textTransform: 'uppercase',
    },
    summaryName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginTop: 1,
    },
    skillPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      marginTop: 6,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: Radius.sm,
      backgroundColor: isDark ? 'rgba(2, 132, 199, 0.2)' : '#E0F2FE',
    },
    skillPillText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: isDark ? '#7DD3FC' : '#0284C7',
    },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textPrimary,
      marginTop: 12,
      marginBottom: 6,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      backgroundColor: colors.surfaceContainer,
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    textArea: {
      minHeight: 72,
      textAlignVertical: 'top',
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.full,
      backgroundColor: colors.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.border,
    },
    creditChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: Radius.md,
      backgroundColor: colors.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.onPrimary,
    },
    rowGap: {
      flexDirection: 'row',
      gap: 10,
    },
    flex1: {
      flex: 1,
    },
    pickerField: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      backgroundColor: colors.surfaceContainer,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    pickerFieldText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },
    formatBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceContainer,
    },
    formatBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    formatBtnText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    formatBtnTextActive: {
      color: colors.onPrimary,
    },
    autoMeetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: 8,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(96, 165, 250, 0.45)' : '#93C5FD',
      backgroundColor: isDark ? 'rgba(37, 99, 235, 0.16)' : '#EFF6FF',
    },
    autoMeetBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: isDark ? '#93C5FD' : '#2563EB',
    },
    escrowBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginTop: 14,
      padding: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
    },
    escrowBannerWarn: {
      borderColor: isDark ? 'rgba(251, 191, 36, 0.4)' : '#FCD34D',
      backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FFFBEB',
    },
    escrowTextWrap: {
      flex: 1,
    },
    escrowTitle: {
      fontSize: 12.5,
      fontWeight: '700',
      color: isDark ? '#6EE7B7' : '#047857',
    },
    escrowTitleWarn: {
      color: isDark ? '#FBBF24' : '#B45309',
    },
    escrowSub: {
      fontSize: 12,
      lineHeight: 17,
      marginTop: 2,
      color: isDark ? '#A7F3D0' : '#065F46',
    },
    escrowSubWarn: {
      color: isDark ? '#FDE68A' : '#92400E',
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 12,
      padding: 10,
      borderRadius: Radius.md,
      backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(248, 113, 113, 0.4)' : '#FECACA',
    },
    errorText: {
      flex: 1,
      fontSize: 12.5,
      fontWeight: '500',
      color: colors.danger,
    },
    footer: {
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: Spacing.md,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'ios' ? 24 : 14,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    cancelBtn: {
      paddingHorizontal: 18,
      paddingVertical: 13,
      borderRadius: Radius.md,
      backgroundColor: isDark ? colors.surfaceContainerHigh : '#F1F5F9',
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    submitBtn: {
      flex: 1,
      paddingVertical: 13,
      paddingHorizontal: 14,
      borderRadius: Radius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    submitInner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    submitBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    disabledBtn: {
      opacity: 0.65,
    },
  });
