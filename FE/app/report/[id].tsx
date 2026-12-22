import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import ReportApi from '@api/report';
import ChatApi from '@api/chat';
import { safeGoBack } from '@utils/navigation';
import type { MessageReport, Report, TrackedReport } from '@types';

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Đang chờ xử lý',
  REVIEWING: 'Đang xử lý',
  REVIEWED: 'Đã xem xét',
  RESOLVED: 'Đã giải quyết',
  ACTIONED: 'Đã xử lý vi phạm',
  DISMISSED: 'Không phát hiện vi phạm',
};

export default function ReportDetailScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const { id, source } = useLocalSearchParams<{ id: string; source?: 'REPORT' | 'MESSAGE' }>();
  const [report, setReport] = useState<TrackedReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        if (source === 'MESSAGE') {
          const response = await ChatApi.getMyMessageReport(id);
          const item = response.data.data as MessageReport;
          setReport({
            id: item.id,
            source: 'MESSAGE',
            targetId: item.messageId,
            targetType: 'MESSAGE',
            targetLabel: item.reportedUserName,
            reason: item.reason,
            description: item.description,
            evidence: item.evidence,
            status: item.status,
            createdAt: item.createdAt,
          });
        } else {
          const response = await ReportApi.getMyReport(id);
          const item = response.data as Report;
          setReport({ ...item, source: 'REPORT', evidence: item.evidenceUrls });
        }
      } catch (error: any) {
        Alert.alert('Lỗi', error?.response?.data?.message || 'Không thể tải chi tiết báo cáo.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, source]);

  if (loading) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></SafeAreaView>;
  }

  if (!report) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.muted}>Không tìm thấy báo cáo.</Text>
        <TouchableOpacity onPress={() => safeGoBack(router, '/report/my-reports')}><Text style={styles.link}>Quay lại</Text></TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/report/my-reports')}><Ionicons name="arrow-back" size={24} color={colors.textPrimary} /></TouchableOpacity>
        <Text style={styles.headerTitle}>Chi Tiết Báo Cáo</Text>
        <View style={{ width: 24 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statusCard}>
          <Text style={styles.statusCaption}>Trạng thái xử lý</Text>
          <Text style={styles.statusValue}>{STATUS_LABELS[report.status] || report.status}</Text>
        </View>
        <View style={styles.card}>
          <Row label="Loại đối tượng" value={report.targetType === 'USER' ? 'Người dùng' : report.targetType === 'MESSAGE' ? 'Tin nhắn' : 'Nội dung'} styles={styles} />
          {report.targetLabel && <Row label="Người bị báo cáo" value={report.targetLabel} styles={styles} />}
          <Row label="Lý do" value={report.reason} styles={styles} />
          <Row label="Ngày gửi" value={new Date(report.createdAt).toLocaleString('vi-VN')} styles={styles} />
          <Row label="Mô tả" value={report.description || 'Không có mô tả'} styles={styles} />
          {report.evidence && <Row label="Bằng chứng" value={report.evidence} styles={styles} />}
        </View>
        {report.adminNote && (
          <View style={styles.noteCard}>
            <Text style={styles.noteTitle}>Phản hồi từ quản trị viên</Text>
            <Text style={styles.noteText}>{report.adminNote}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof createStyles> }) {
  return <View style={styles.row}><Text style={styles.label}>{label}</Text><Text style={styles.value}>{value}</Text></View>;
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgScreen, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  content: { padding: Spacing.md, gap: Spacing.md },
  statusCard: { padding: Spacing.md, borderRadius: Radius.lg, backgroundColor: isDark ? 'rgba(59,130,246,0.16)' : '#EFF6FF', borderWidth: 1, borderColor: isDark ? 'rgba(96,165,250,0.35)' : '#BFDBFE' },
  statusCaption: { fontSize: 13, color: colors.textSecondary },
  statusValue: { marginTop: 4, fontSize: 19, fontWeight: 'bold', color: colors.primary },
  card: { backgroundColor: colors.surfaceCard, borderRadius: Radius.lg, padding: Spacing.md, borderWidth: 1, borderColor: colors.border },
  row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  label: { fontSize: 12, color: colors.textMuted, marginBottom: 4 },
  value: { fontSize: 15, color: colors.textPrimary, lineHeight: 22 },
  noteCard: { padding: Spacing.md, borderRadius: Radius.lg, backgroundColor: isDark ? 'rgba(16,185,129,0.14)' : '#F0FDF4', borderWidth: 1, borderColor: isDark ? 'rgba(52,211,153,0.35)' : '#BBF7D0' },
  noteTitle: { fontWeight: 'bold', color: isDark ? '#6EE7B7' : '#166534', marginBottom: 6 },
  noteText: { color: isDark ? '#A7F3D0' : '#166534', lineHeight: 21 },
  muted: { color: colors.textMuted },
  link: { color: colors.primary, fontWeight: '600' },
});
