import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { getLocalAssignmentsByAppointment } from '../../offline/database';
import type { AppointmentAssignmentsSummaryEntity } from '@domain/entities/Assignment';
import {
  ASSIGNMENT_STATUS_META,
  ASSIGNMENT_TYPE_LABEL,
  formatDeadlineVi,
  formatScore,
  getGradeMeta,
  roundTwo,
} from '@utils/assignmentGrading';

interface Props {
  appointmentId: string;
  appointmentTitle: string;
  skillName?: string;
  categoryName?: string;
  isMentor: boolean;
}

export default function AppointmentAssignmentsSection({
  appointmentId,
  appointmentTitle,
  skillName,
  categoryName,
  isMentor,
}: Props) {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const [summary, setSummary] = useState<AppointmentAssignmentsSummaryEntity | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      const data = await container.assignmentRepository.getByAppointment(appointmentId);
      setSummary(data);
    } catch {
      const cached = await getLocalAssignmentsByAppointment(appointmentId);
      if (cached.items.length > 0) {
        const requiredItems = cached.items.filter((item) => item.required);
        const requiredPassed = requiredItems.filter((item) => item.status === 'PASSED').length;
        const gradedRequired = requiredItems.filter((item) => item.latestScore != null);
        const pendingGradeCount = cached.items.filter((item) => item.status === 'SUBMITTED').length;
        const avg =
          gradedRequired.length > 0
            ? roundTwo(
                gradedRequired.reduce((acc, item) => acc + (item.latestScore ?? 0), 0) /
                  gradedRequired.length
              )
            : null;
        setSummary({
          appointmentId,
          totalCount: cached.items.length,
          requiredTotal: requiredItems.length,
          requiredPassed,
          gradedRequiredCount: gradedRequired.length,
          pendingGradeCount,
          averageScore: avg,
          averageGradeLabel: avg != null ? getGradeMeta(avg).label : null,
          viewerIsMentor: isMentor,
          canAssignNew: false,
          cannotAssignReason: 'Đang ngoại tuyến — chỉ xem danh sách bài tập đã lưu',
          assignments: cached.items,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [appointmentId, isMentor]);

  useFocusEffect(
    useCallback(() => {
      void loadSummary();
    }, [loadSummary])
  );

  const openCreate = () => {
    router.push({
      pathname: '/assignment/create',
      params: {
        appointmentId,
        appointmentTitle,
        skillName: skillName || appointmentTitle,
        categoryName: categoryName || '',
      },
    } as any);
  };

  const openDetail = (id: string) => {
    router.push({ pathname: '/assignment/[id]', params: { id } } as any);
  };

  if (loading && !summary) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  const list = summary?.assignments ?? [];
  const requiredTotal = summary?.requiredTotal ?? 0;
  const requiredPassed = summary?.requiredPassed ?? 0;
  const progressPct = requiredTotal > 0 ? Math.round((requiredPassed / requiredTotal) * 100) : 0;

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={[styles.iconWrap, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#D1FAE5' }]}>
          <Ionicons name="document-text" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.onSurface }]}>
            Bài tập của buổi học ({list.length})
          </Text>
          <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
            {requiredTotal > 0
              ? `${requiredPassed}/${requiredTotal} bài bắt buộc đã đạt` +
                (summary?.averageScore != null ? ` · TB ${formatScore(summary.averageScore)}/10 (${summary.averageGradeLabel})` : '')
              : list.length > 0
                ? 'Bài tập luyện thêm cho buổi học'
                : isMentor
                  ? 'Giao bài tập để theo dõi mức độ nắm bài của học viên'
                  : 'Người hướng dẫn chưa giao bài tập cho buổi này'}
          </Text>
        </View>
      </View>

      {/* Thanh tiến độ bài bắt buộc */}
      {requiredTotal > 0 && (
        <View style={styles.progressWrap}>
          <View style={[styles.progressTrack, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]}>
            <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: colors.primary }]} />
          </View>
          <Text style={[styles.progressText, { color: colors.primary }]}>{progressPct}%</Text>
        </View>
      )}

      {/* Danh sách bài tập */}
      {list.length > 0 && (
        <View style={styles.listWrap}>
          {list.map((item) => {
            const st = ASSIGNMENT_STATUS_META[item.status] ?? ASSIGNMENT_STATUS_META.ASSIGNED;
            const dl = item.dueAt ? formatDeadlineVi(item.dueAt) : null;
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.itemRow, { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC', borderColor: colors.outlineVariant }]}
                activeOpacity={0.75}
                onPress={() => openDetail(item.id)}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.metaRow}>
                    <View style={[styles.typeBadge, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]}>
                      <Text style={[styles.typeText, { color: colors.onSurfaceVariant }]}>
                        Bài {item.orderIndex} · {ASSIGNMENT_TYPE_LABEL[item.assignmentType]}
                      </Text>
                    </View>
                    {!item.required && (
                      <Text style={[styles.optTag, { color: colors.textMuted }]}>Luyện thêm</Text>
                    )}
                    <View style={[styles.statusBadge, { backgroundColor: isDark ? st.darkBg : st.bg }]}>
                      <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>

                  <Text style={[styles.itemTitle, { color: colors.onSurface }]} numberOfLines={2}>
                    {item.title}
                  </Text>

                  <View style={styles.bottomInfoRow}>
                    {dl && (
                      <Text
                        style={[
                          styles.infoText,
                          { color: item.overdue ? '#DC2626' : dl.isSoon ? '#D97706' : colors.onSurfaceVariant },
                        ]}
                        numberOfLines={1}
                      >
                        ⏰ {dl.text}
                      </Text>
                    )}
                    {item.latestScore != null && (
                      <Text style={[styles.scoreBadgeText, { color: st.color }]}>
                        {formatScore(item.latestScore)}/10 ({item.latestGradeLabel})
                      </Text>
                    )}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Nút Giao bài mới cho Mentor hoặc lý do bị khóa (VD: quá 14 ngày) */}
      {isMentor && summary && (
        summary.canAssignNew ? (
          <TouchableOpacity
            style={[styles.assignBtn, { backgroundColor: colors.primary }]}
            activeOpacity={0.85}
            onPress={openCreate}
          >
            <Ionicons name="add-circle-outline" size={18} color="#FFF" />
            <Text style={styles.assignBtnText}>Giao bài tập mới</Text>
          </TouchableOpacity>
        ) : !!summary.cannotAssignReason ? (
          <View style={[styles.lockBanner, { backgroundColor: isDark ? 'rgba(148,163,184,0.12)' : '#F1F5F9' }]}>
            <Ionicons name="lock-closed-outline" size={15} color={colors.onSurfaceVariant} />
            <Text style={[styles.lockText, { color: colors.onSurfaceVariant }]}>
              {summary.cannotAssignReason}
            </Text>
          </View>
        ) : null
      )}

      {/* Ghi chú thời hạn 14 ngày nếu buổi hẹn đã COMPLETED và vẫn còn hạn giao */}
      {isMentor && summary?.canAssignNew && !!summary.assignWindowEndsAt && (
        <Text style={[styles.windowHint, { color: colors.textMuted }]}>
          Có thể giao thêm bài mới đến {new Date(summary.assignWindowEndsAt).toLocaleDateString('vi-VN')} (trong 14 ngày sau buổi học).
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    marginBottom: 14,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15.5, fontWeight: '700' },
  subtitle: { fontSize: 12.5, marginTop: 2 },
  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  progressTrack: { flex: 1, height: 7, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  progressText: { fontSize: 12, fontWeight: '800', width: 36, textAlign: 'right' },
  listWrap: { gap: 9, marginTop: 12 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  typeBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  typeText: { fontSize: 11, fontWeight: '600' },
  optTag: { fontSize: 11, fontStyle: 'italic' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700' },
  itemTitle: { fontSize: 14, fontWeight: '700', lineHeight: 19 },
  bottomInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 5, flexWrap: 'wrap' },
  infoText: { fontSize: 11.5, flexShrink: 1 },
  scoreBadgeText: { fontSize: 12.5, fontWeight: '800' },
  assignBtn: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  assignBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  lockBanner: {
    marginTop: 12,
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lockText: { flex: 1, fontSize: 12, lineHeight: 17 },
  windowHint: { fontSize: 11, marginTop: 6, textAlign: 'center' },
});
