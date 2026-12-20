import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import AvailabilityApi from '@api/availability';
import DateTimePickerModal from '@components/DateTimePickerModal';
import { showAppAlert } from '@components/AppAlertModal';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import { safeGoBack } from '@utils/navigation';
import {
  AVAILABILITY_PRESETS,
  WEEKDAYS,
  formatTimeHHMM,
  groupSlotsByDay,
  sortAvailabilitySlots,
  validateAvailabilityList,
  validateAvailabilitySlot,
} from '@utils/availability';
import type { AvailabilitySlot } from '@types';

export default function AvailabilityScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [addDay, setAddDay] = useState<number | null>(null);
  const [draftStart, setDraftStart] = useState('19:00');
  const [draftEnd, setDraftEnd] = useState('21:00');
  const [draftError, setDraftError] = useState('');
  const [timePicker, setTimePicker] = useState<'start' | 'end' | null>(null);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    try {
      const res = await AvailabilityApi.getMyAvailability();
      const loaded = (res.data?.data ?? []).map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: formatTimeHHMM(s.startTime),
        endTime: formatTimeHHMM(s.endTime),
      }));
      setSlots(sortAvailabilitySlots(loaded));
      setDirty(false);
    } catch (err: any) {
      showAppAlert({
        type: 'error',
        title: 'Không tải được lịch rảnh',
        message: err?.response?.data?.message || 'Vui lòng kiểm tra kết nối mạng và thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAvailability();
    }, [loadAvailability])
  );

  const grouped = useMemo(() => groupSlotsByDay(slots), [slots]);

  const openAddSlot = (dayOfWeek: number) => {
    setAddDay(dayOfWeek);
    setDraftStart('19:00');
    setDraftEnd('21:00');
    setDraftError('');
    setTimePicker(null);
  };

  const closeAddModal = () => {
    setAddDay(null);
    setTimePicker(null);
    setDraftError('');
  };

  const confirmAddSlot = () => {
    if (addDay === null) return;
    const candidate: AvailabilitySlot = {
      dayOfWeek: addDay,
      startTime: formatTimeHHMM(draftStart),
      endTime: formatTimeHHMM(draftEnd),
    };
    const slotErr = validateAvailabilitySlot(candidate);
    if (slotErr) {
      setDraftError(slotErr);
      return;
    }
    const next = sortAvailabilitySlots([...slots, candidate]);
    const listErr = validateAvailabilityList(next);
    if (listErr) {
      setDraftError(listErr);
      return;
    }
    setSlots(next);
    setDirty(true);
    closeAddModal();
  };

  const removeSlot = (dayOfWeek: number, startTime: string, endTime: string) => {
    setSlots((prev) =>
      prev.filter(
        (s) =>
          !(
            s.dayOfWeek === dayOfWeek &&
            formatTimeHHMM(s.startTime) === startTime &&
            formatTimeHHMM(s.endTime) === endTime
          )
      )
    );
    setDirty(true);
  };

  const applyPreset = (presetSlots: Array<{ dayOfWeek: number; startTime: string; endTime: string }>) => {
    const merged = [...slots];
    for (const p of presetSlots) {
      const exists = merged.some(
        (s) =>
          s.dayOfWeek === p.dayOfWeek &&
          formatTimeHHMM(s.startTime) === p.startTime &&
          formatTimeHHMM(s.endTime) === p.endTime
      );
      if (!exists) merged.push(p);
    }
    const listErr = validateAvailabilityList(merged);
    if (listErr) {
      showAppAlert({
        type: 'warning',
        title: 'Khung giờ bị chồng chéo',
        message: listErr,
      });
      return;
    }
    setSlots(sortAvailabilitySlots(merged));
    setDirty(true);
  };

  const clearAll = () => {
    if (slots.length === 0) return;
    setSlots([]);
    setDirty(true);
  };

  const handleSave = async () => {
    const listErr = validateAvailabilityList(slots);
    if (listErr) {
      showAppAlert({
        type: 'warning',
        title: 'Lịch rảnh chưa hợp lệ',
        message: listErr,
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        slots: slots.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startTime: `${formatTimeHHMM(s.startTime)}:00`,
          endTime: `${formatTimeHHMM(s.endTime)}:00`,
        })),
      };
      const res = await AvailabilityApi.updateMyAvailability(payload);
      const saved = (res.data?.data ?? []).map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: formatTimeHHMM(s.startTime),
        endTime: formatTimeHHMM(s.endTime),
      }));
      setSlots(sortAvailabilitySlots(saved));
      setDirty(false);
      showAppAlert({
        type: 'success',
        title: 'Đã lưu lịch rảnh',
        message:
          saved.length > 0
            ? `Đã cập nhật ${saved.length} khung giờ rảnh hàng tuần của bạn.`
            : 'Đã xóa toàn bộ khung giờ rảnh hàng tuần.',
      });
    } catch (err: any) {
      showAppAlert({
        type: 'error',
        title: 'Lưu thất bại',
        message: err?.response?.data?.message || 'Không thể lưu lịch rảnh. Vui lòng thử lại.',
      });
    } finally {
      setSaving(false);
    }
  };

  const addDayLabel = addDay !== null
    ? WEEKDAYS.find((w) => w.dayOfWeek === addDay)?.label ?? ''
    : '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => safeGoBack(router, '/(tabs)/profile')}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Lịch rảnh theo tuần</Text>
        <View style={styles.headerBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Đang tải lịch rảnh...</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Intro */}
            <View style={styles.infoBanner}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
              <Text style={styles.infoText}>
                Đối tác sẽ thấy các khung giờ bạn rảnh khi đặt lịch hoặc đặt tiếp buổi học. Hệ thống tự động trừ những buổi đã xác nhận để tránh trùng giờ.
              </Text>
            </View>

            {/* Quick Presets */}
            <Text style={styles.sectionTitle}>Thêm nhanh theo mẫu</Text>
            <View style={styles.presetWrap}>
              {AVAILABILITY_PRESETS.map((preset) => (
                <TouchableOpacity
                  key={preset.id}
                  style={styles.presetChip}
                  onPress={() => applyPreset(preset.slots)}
                  accessibilityRole="button"
                >
                  <Ionicons name="add-circle-outline" size={14} color={colors.primary} />
                  <Text style={styles.presetChipText}>{preset.label}</Text>
                </TouchableOpacity>
              ))}
              {slots.length > 0 && (
                <TouchableOpacity
                  style={styles.clearChip}
                  onPress={clearAll}
                  accessibilityRole="button"
                >
                  <Ionicons name="trash-outline" size={14} color={colors.danger} />
                  <Text style={styles.clearChipText}>Xóa tất cả</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* 7 Weekday Cards */}
            <Text style={styles.sectionTitle}>Khung giờ từng ngày</Text>
            {WEEKDAYS.map((day) => {
              const daySlots = grouped[day.dayOfWeek] || [];
              return (
                <View key={day.dayOfWeek} style={styles.dayCard}>
                  <View style={styles.dayHeader}>
                    <View style={styles.dayLabelRow}>
                      <View style={[styles.dayBadge, daySlots.length > 0 && styles.dayBadgeActive]}>
                        <Text style={[styles.dayBadgeText, daySlots.length > 0 && styles.dayBadgeTextActive]}>
                          {day.shortLabel}
                        </Text>
                      </View>
                      <Text style={styles.dayTitle}>{day.label}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.addBtn}
                      onPress={() => openAddSlot(day.dayOfWeek)}
                      accessibilityRole="button"
                    >
                      <Ionicons name="add" size={16} color={colors.primary} />
                      <Text style={styles.addBtnText}>Thêm khung giờ</Text>
                    </TouchableOpacity>
                  </View>

                  {daySlots.length === 0 ? (
                    <Text style={styles.emptyDayText}>Chưa đặt khung giờ rảnh</Text>
                  ) : (
                    <View style={styles.slotWrap}>
                      {daySlots.map((slot, idx) => (
                        <View
                          key={`${day.dayOfWeek}-${slot.startTime}-${slot.endTime}-${idx}`}
                          style={styles.slotPill}
                        >
                          <Ionicons name="time-outline" size={13} color={colors.primary} />
                          <Text style={styles.slotPillText}>{`${slot.startTime} – ${slot.endTime}`}</Text>
                          <TouchableOpacity
                            onPress={() => removeSlot(day.dayOfWeek, slot.startTime, slot.endTime)}
                            style={styles.removeSlotBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Xóa khung ${slot.startTime} đến ${slot.endTime}`}
                          >
                            <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          {/* Sticky Footer Save */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.saveBtn, (!dirty || saving) && styles.saveBtnDisabled]}
              onPress={() => void handleSave()}
              disabled={saving}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <View style={styles.saveBtnInner}>
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.onPrimary} />
                  <Text style={styles.saveBtnText}>
                    {dirty ? `Lưu lịch rảnh (${slots.length} khung)` : 'Đã lưu lịch rảnh'}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Add Slot Modal */}
      <Modal
        visible={addDay !== null}
        transparent
        animationType="fade"
        onRequestClose={closeAddModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{`Thêm khung giờ · ${addDayLabel}`}</Text>
            <Text style={styles.modalSub}>Mỗi khung giờ tối thiểu 30 phút và không chồng chéo khung khác cùng ngày.</Text>

            <View style={styles.timeRow}>
              <View style={styles.flex1}>
                <Text style={styles.inputLabel}>Bắt đầu</Text>
                <TouchableOpacity
                  style={styles.pickerField}
                  onPress={() => setTimePicker('start')}
                  accessibilityRole="button"
                >
                  <Ionicons name="time-outline" size={18} color={colors.primary} />
                  <Text style={styles.pickerFieldText}>{draftStart}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.inputLabel}>Kết thúc</Text>
                <TouchableOpacity
                  style={styles.pickerField}
                  onPress={() => setTimePicker('end')}
                  accessibilityRole="button"
                >
                  <Ionicons name="time-outline" size={18} color={colors.primary} />
                  <Text style={styles.pickerFieldText}>{draftEnd}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {!!draftError && (
              <View style={styles.draftErrorBox}>
                <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
                <Text style={styles.draftErrorText}>{draftError}</Text>
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={closeAddModal} accessibilityRole="button">
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmAddSlot} accessibilityRole="button">
                <Text style={styles.modalConfirmText}>Thêm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <DateTimePickerModal
          visible={timePicker !== null}
          mode="time"
          initialValue={timePicker === 'start' ? draftStart : draftEnd}
          title={timePicker === 'start' ? 'Chọn giờ bắt đầu' : 'Chọn giờ kết thúc'}
          onClose={() => setTimePicker(null)}
          onSelect={(value) => {
            if (timePicker === 'start') setDraftStart(value);
            else setDraftEnd(value);
            setDraftError('');
          }}
        />
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bgScreen },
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
    headerBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    loadingText: { fontSize: 14, color: colors.textSecondary },
    scrollContent: { padding: Spacing.md, paddingBottom: 36, gap: 12 },
    infoBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      padding: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
    },
    infoText: { flex: 1, fontSize: 13, lineHeight: 19, color: isDark ? '#A7F3D0' : '#065F46' },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, marginTop: 4 },
    presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    presetChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.full,
      backgroundColor: colors.surfaceCard,
      borderWidth: 1,
      borderColor: colors.border,
    },
    presetChipText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
    clearChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.full,
      backgroundColor: isDark ? 'rgba(220, 38, 38, 0.14)' : '#FEF2F2',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(248, 113, 113, 0.4)' : '#FECACA',
    },
    clearChipText: { fontSize: 12, fontWeight: '600', color: colors.danger },
    dayCard: {
      backgroundColor: colors.surfaceCard,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.lg,
      padding: 14,
      gap: 10,
    },
    dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    dayLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dayBadge: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.surfaceContainer,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayBadgeActive: { backgroundColor: colors.primary },
    dayBadgeText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
    dayBadgeTextActive: { color: colors.onPrimary },
    dayTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.full,
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ECFDF5',
    },
    addBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
    emptyDayText: { fontSize: 12.5, color: colors.textMuted, fontStyle: 'italic' },
    slotWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    slotPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingLeft: 10,
      paddingRight: 6,
      paddingVertical: 6,
      borderRadius: Radius.full,
      backgroundColor: colors.surfaceContainer,
      borderWidth: 1,
      borderColor: colors.border,
    },
    slotPillText: { fontSize: 12.5, fontWeight: '600', color: colors.textPrimary },
    removeSlotBtn: { padding: 2 },
    footer: {
      paddingHorizontal: Spacing.md,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'ios' ? 24 : 14,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: Radius.md,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnDisabled: { opacity: 0.72 },
    saveBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    saveBtnText: { fontSize: 15, fontWeight: '700', color: colors.onPrimary },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      justifyContent: 'center',
      padding: Spacing.lg,
    },
    modalCard: {
      backgroundColor: colors.surfaceCard,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
    },
    modalTitle: { fontSize: 17, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
    modalSub: { fontSize: 12.5, color: colors.textSecondary, textAlign: 'center', marginTop: 6, marginBottom: 14 },
    timeRow: { flexDirection: 'row', gap: 10 },
    flex1: { flex: 1 },
    inputLabel: { fontSize: 12.5, fontWeight: '600', color: colors.textPrimary, marginBottom: 6 },
    pickerField: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceContainer,
    },
    pickerFieldText: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    draftErrorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 12,
      padding: 9,
      borderRadius: Radius.md,
      backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(248, 113, 113, 0.4)' : '#FECACA',
    },
    draftErrorText: { flex: 1, fontSize: 12, color: colors.danger },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
    modalCancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Radius.md,
      backgroundColor: isDark ? colors.surfaceContainerHigh : '#F1F5F9',
      alignItems: 'center',
    },
    modalCancelText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    modalConfirmBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: Radius.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
    },
    modalConfirmText: { fontSize: 14, fontWeight: '700', color: colors.onPrimary },
  });
