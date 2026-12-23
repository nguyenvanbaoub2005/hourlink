import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AvailabilityApi from '@api/availability';
import { Radius } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import {
  formatTimeHHMM,
  isRangeWithinBooked,
  pickSuggestedSlotTime,
} from '@utils/availability';
import type { DayAvailability } from '@types';

interface PartnerAvailabilityPanelProps {
  partnerId?: string;
  partnerName?: string;
  selectedDate: string;
  selectedStartTime: string;
  selectedEndTime: string;
  preferredDurationHours?: number;
  onSelectSlot?: (startTime: string, endTime: string, durationHours: number) => void;
}

export default function PartnerAvailabilityPanel({
  partnerId,
  partnerName,
  selectedDate,
  selectedStartTime,
  selectedEndTime,
  preferredDurationHours = 1,
  onSelectSlot,
}: PartnerAvailabilityPanelProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [data, setData] = useState<DayAvailability | null>(null);
  const [loading, setLoading] = useState(false);

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test((selectedDate || '').trim());

  useEffect(() => {
    if (!partnerId || !validDate) {
      setData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    AvailabilityApi.getUserDayAvailability(partnerId, selectedDate.trim())
      .then((res) => {
        if (!cancelled) {
          setData(res.data?.data ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [partnerId, selectedDate, validDate]);

  if (!partnerId || !validDate) return null;
  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.mutedText}>Đang kiểm tra lịch trống...</Text>
        </View>
      </View>
    );
  }
  if (!data) return null;

  const conflict = isRangeWithinBooked(selectedStartTime, selectedEndTime, data.bookedSlots || []);
  const displayName = partnerName || 'Đối tác';

  if (!data.hasConfiguredSchedule && (!data.bookedSlots || data.bookedSlots.length === 0)) {
    return null;
  }

  return (
    <View style={[styles.container, conflict && styles.containerConflict]}>
      <View style={styles.headerRow}>
        <Ionicons
          name={conflict ? 'warning-outline' : 'calendar-outline'}
          size={15}
          color={conflict ? (isDark ? '#F87171' : '#DC2626') : colors.primary}
        />
        <Text style={[styles.headerText, conflict && styles.headerTextConflict]}>
          {`Lịch của ${displayName} (${selectedDate})`}
        </Text>
      </View>

      {conflict && (
        <View style={styles.conflictBox}>
          <Text style={styles.conflictText}>
            {`${displayName} đã có lịch hẹn từ ${conflict.startTime}–${conflict.endTime}. Vui lòng chọn khung giờ khác để tránh trùng lịch.`}
          </Text>
        </View>
      )}

      {data.hasConfiguredSchedule && (
        data.availableSlots && data.availableSlots.length > 0 ? (
          <View style={styles.group}>
            <Text style={styles.subLabel}>Khung giờ còn trống (bấm để chọn):</Text>
            <View style={styles.chipWrap}>
              {data.availableSlots.map((slot, idx) => {
                const startLabel = formatTimeHHMM(slot.startTime);
                const endLabel = formatTimeHHMM(slot.endTime);
                return (
                  <TouchableOpacity
                    key={`${startLabel}-${endLabel}-${idx}`}
                    style={styles.freeChip}
                    onPress={() => {
                      if (!onSelectSlot) return;
                      const picked = pickSuggestedSlotTime(slot, preferredDurationHours);
                      onSelectSlot(picked.startTime, picked.endTime, picked.durationHours);
                    }}
                    accessibilityRole="button"
                  >
                    <Ionicons name="checkmark-circle-outline" size={13} color={isDark ? '#34D399' : '#059669'} />
                    <Text style={styles.freeChipText}>{`${startLabel}–${endLabel}`}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <Text style={styles.emptyNote}>
            {`${displayName} không còn khung giờ trống nào trong ngày này theo lịch rảnh đã cài.`}
          </Text>
        )
      )}

      {data.bookedSlots && data.bookedSlots.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.subLabel}>Đã có lịch:</Text>
          <View style={styles.chipWrap}>
            {data.bookedSlots.map((slot, idx) => {
              const startLabel = formatTimeHHMM(slot.startTime);
              const endLabel = formatTimeHHMM(slot.endTime);
              return (
                <View key={`booked-${startLabel}-${endLabel}-${idx}`} style={styles.bookedChip}>
                  <Ionicons name="lock-closed-outline" size={12} color={isDark ? '#FBBF24' : '#B45309'} />
                  <Text style={styles.bookedChipText}>{`${startLabel}–${endLabel}`}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) =>
  StyleSheet.create({
    container: {
      marginTop: 10,
      marginBottom: 4,
      padding: 11,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceContainer,
      gap: 8,
    },
    containerConflict: {
      borderColor: isDark ? 'rgba(248, 113, 113, 0.5)' : '#FCA5A5',
      backgroundColor: isDark ? 'rgba(220, 38, 38, 0.12)' : '#FEF2F2',
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    mutedText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    headerText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.textPrimary,
      flex: 1,
    },
    headerTextConflict: {
      color: isDark ? '#FCA5A5' : '#DC2626',
    },
    conflictBox: {
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderRadius: Radius.sm,
      backgroundColor: isDark ? 'rgba(220, 38, 38, 0.18)' : '#FEE2E2',
    },
    conflictText: {
      fontSize: 12,
      lineHeight: 17,
      fontWeight: '600',
      color: isDark ? '#FECACA' : '#B91C1C',
    },
    group: {
      gap: 6,
    },
    subLabel: {
      fontSize: 11.5,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    freeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: Radius.full,
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
    },
    freeChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: isDark ? '#6EE7B7' : '#047857',
    },
    bookedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: Radius.full,
      backgroundColor: isDark ? 'rgba(245, 158, 11, 0.16)' : '#FFFBEB',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : '#FDE68A',
    },
    bookedChipText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: isDark ? '#FDE68A' : '#B45309',
    },
    emptyNote: {
      fontSize: 12,
      color: colors.textMuted,
      fontStyle: 'italic',
    },
  });
