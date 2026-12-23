import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Spacing, Radius } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import ReportApi from '@api/report';
import ChatApi from '@api/chat';
import { safeGoBack } from '@utils/navigation';
import type { MessageReport, Report, TrackedReport } from '@types';

export default function MyReportsScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const [reports, setReports] = useState<TrackedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchReports = async () => {
    try {
      const [reportRes, messageRes] = await Promise.all([
        ReportApi.getMyReports(),
        ChatApi.getMyMessageReports(),
      ]);
      const regular: TrackedReport[] = (reportRes.data || []).map((item: Report) => ({
        ...item,
        source: 'REPORT',
        evidence: item.evidenceUrls,
      }));
      const messages: TrackedReport[] = ((messageRes.data?.data || []) as MessageReport[]).map((item) => ({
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
      }));
      setReports([...regular, ...messages].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ));
    } catch (e) {
      console.log('Error fetching reports', e);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchReports();
    setRefreshing(false);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING': return { bg: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7', text: isDark ? '#FBBF24' : '#D97706', label: 'Đang chờ' };
      case 'REVIEWING': return { bg: isDark ? 'rgba(59,130,246,0.18)' : '#DBEAFE', text: isDark ? '#60A5FA' : '#2563EB', label: 'Đang xử lý' };
      case 'REVIEWED': return { bg: isDark ? 'rgba(59,130,246,0.18)' : '#DBEAFE', text: isDark ? '#60A5FA' : '#2563EB', label: 'Đã xem xét' };
      case 'RESOLVED': return { bg: isDark ? 'rgba(16,185,129,0.18)' : '#D1FAE5', text: isDark ? '#34D399' : '#059669', label: 'Đã giải quyết' };
      case 'ACTIONED': return { bg: isDark ? 'rgba(16,185,129,0.18)' : '#D1FAE5', text: isDark ? '#34D399' : '#059669', label: 'Đã xử lý' };
      case 'DISMISSED': return { bg: isDark ? colors.surfaceContainer : '#F1F5F9', text: colors.textMuted, label: 'Bị từ chối' };
      default: return { bg: isDark ? colors.surfaceContainer : '#F1F5F9', text: colors.textMuted, label: status };
    }
  };

  const getReasonLabel = (reason: string) => {
    switch (reason) {
      case 'SPAM': return 'Spam';
      case 'HARASSMENT': return 'Quấy rối';
      case 'MISINFORMATION': return 'Thông tin sai lệch';
      case 'FRAUD': return 'Lừa đảo';
      case 'SCAM': return 'Lừa đảo';
      case 'OFFENSIVE': return 'Nội dung xúc phạm';
      case 'OUTSIDE_PAYMENT': return 'Thanh toán ngoài hệ thống';
      case 'ASK_CREDENTIALS': return 'Yêu cầu thông tin bảo mật';
      case 'ILLEGAL_CONTENT': return 'Nội dung bất hợp pháp';
      default: return 'Khác';
    }
  };

  const renderItem = ({ item }: { item: TrackedReport }) => {
    const statusObj = getStatusColor(item.status);
    const date = new Date(item.createdAt).toLocaleDateString('vi-VN');

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.75}
        onPress={() => router.push({
          pathname: '/report/[id]',
          params: { id: item.id, source: item.source },
        } as any)}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.reasonText}>{getReasonLabel(item.reason)}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusObj.bg }]}>
            <Text style={[styles.statusText, { color: statusObj.text }]}>{statusObj.label}</Text>
          </View>
        </View>
        
        <Text style={styles.descText} numberOfLines={2}>
          {item.description || 'Không có mô tả'}
        </Text>
        
        {item.adminNote && (
          <View style={styles.adminNoteWrap}>
            <Text style={styles.adminNoteLabel}>Phản hồi từ Admin:</Text>
            <Text style={styles.adminNoteText}>{item.adminNote}</Text>
          </View>
        )}

        <Text style={styles.dateText}>Ngày gửi: {date}</Text>
        <Text style={styles.detailHint}>Xem chi tiết ›</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/profile')} style={styles.backBtn}>
          <Text style={styles.backText}>Quay lại</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Báo Cáo Của Tôi</Text>
        <View style={styles.backBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>Bạn chưa gửi báo cáo nào.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', 
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, 
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border 
  },
  backBtn: { width: 60 },
  backText: { color: colors.primary, fontSize: 16 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  
  listContent: { padding: Spacing.md },
  
  card: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  reasonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.textPrimary
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600'
  },
  descText: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
    lineHeight: 20
  },
  adminNoteWrap: {
    backgroundColor: isDark ? colors.surfaceContainer : '#F3F4F6',
    padding: 10,
    borderRadius: Radius.md,
    marginTop: 4,
    marginBottom: 8
  },
  adminNoteLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 2
  },
  adminNoteText: {
    fontSize: 13,
    color: colors.textSecondary
  },
  dateText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'right'
  },
  detailHint: { marginTop: 8, color: colors.primary, fontSize: 13, fontWeight: '600' },
  
  emptyWrap: {
    padding: 40,
    alignItems: 'center'
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15
  }
});
