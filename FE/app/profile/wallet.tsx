import React, { useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useWalletStore } from '@store/walletStore';
import { useNetwork } from '../../src/offline/NetworkContext';
import OfflineCacheNotice from '@components/OfflineCacheNotice';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme';
import { safeGoBack } from '@utils/navigation';
import type { WalletTransaction, WalletTxType } from '@types';

const TX_CONFIG: Record<WalletTxType, {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  bg: string;
  sign: '+' | '-' | '';
}> = {
  EARN:       { label: 'Nhận được',  icon: 'arrow-down-circle', color: '#10B981', bg: '#D1FAE5', sign: '+' },
  SPEND:      { label: 'Đã sử dụng', icon: 'arrow-up-circle',   color: '#EF4444', bg: '#FEE2E2', sign: '-' },
  HOLD:       { label: 'Tạm giữ',    icon: 'pause-circle',      color: '#F59E0B', bg: '#FEF3C7', sign: '' },
  RELEASE:    { label: 'Hoàn trả',   icon: 'refresh-circle',    color: '#6366F1', bg: '#EEF2FF', sign: '+' },
  REFUND:     { label: 'Hoàn tiền',  icon: 'return-up-back',    color: '#06B6D4', bg: '#CFFAFE', sign: '+' },
  BONUS:      { label: 'Thưởng',     icon: 'gift',              color: '#8B5CF6', bg: '#F3E8FF', sign: '+' },
  ADJUSTMENT: { label: 'Điều chỉnh', icon: 'construct',         color: '#64748B', bg: '#F1F5F9', sign: '+' },
};

const isPositive = (type: WalletTxType, amount: number) =>
  type === 'ADJUSTMENT'
    ? amount >= 0
    : ['EARN', 'RELEASE', 'REFUND', 'BONUS'].includes(type);

function TransactionItem({ item }: { item: WalletTransaction }) {
  const { colors, isDark } = useTheme();
  const cfg = TX_CONFIG[item.type] ?? TX_CONFIG.ADJUSTMENT;
  const positive = isPositive(item.type, item.amount);
  const amountText = `${positive ? '+' : item.type === 'HOLD' ? '' : '-'}${Math.abs(item.amount).toFixed(1)} TC`;
  const date = new Date(item.createdAt).toLocaleDateString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  const amountColor = positive
    ? (isDark ? '#34D399' : '#059669')
    : item.type === 'HOLD'
      ? (isDark ? '#FBBF24' : '#D97706')
      : (isDark ? '#F87171' : '#DC2626');

  return (
    <View style={[styles.txItem, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
      <View style={[styles.txIconWrap, { backgroundColor: isDark ? `${cfg.color}26` : cfg.bg }]}>
        <Ionicons name={cfg.icon} size={22} color={cfg.color} />
      </View>

      <View style={styles.txContent}>
        <Text style={[styles.txType, { color: colors.onSurface }]}>{cfg.label}</Text>
        {item.relatedAppointmentTitle ? (
          <Text style={[styles.txDesc, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
            {item.relatedAppointmentTitle}
          </Text>
        ) : item.description ? (
          <Text style={[styles.txDesc, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
            {item.description}
          </Text>
        ) : null}
        <Text style={[styles.txDate, { color: colors.textMuted }]}>{date}</Text>
      </View>

      <View style={styles.txRight}>
        <Text style={[styles.txAmount, { color: amountColor }]}>{amountText}</Text>
        <Text style={[styles.txBalance, { color: colors.textMuted }]}>Dư: {item.balanceAfter.toFixed(1)}</Text>
      </View>
    </View>
  );
}

export default function WalletScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const {
    wallet, transactions, isLoading, isLoadingMore,
    isFromCache, lastSyncedAt, error, refreshAll, loadMoreTransactions,
  } = useWalletStore();
  const { isOffline } = useNetwork();

  useFocusEffect(
    useCallback(() => {
      refreshAll();
    }, [])
  );

  const handleRefresh = () => refreshAll();

  const renderTopBar = () => (
    <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
      <TouchableOpacity
        onPress={() => safeGoBack(router, '/(tabs)/home')}
        style={styles.navIconBtn}
        hitSlop={8}
      >
        <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
      </TouchableOpacity>
      <Text style={[styles.topBarTitle, { color: colors.onSurface }]}>Ví Time Credit</Text>
      <TouchableOpacity onPress={handleRefresh} style={styles.navIconBtn} hitSlop={8}>
        <Ionicons name="refresh-outline" size={21} color={colors.onSurfaceVariant} />
      </TouchableOpacity>
    </View>
  );

  if (isLoading && !wallet) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        {renderTopBar()}
        <ActivityIndicator size="large" color={colors.primary} style={{ flex: 1 }} />
      </SafeAreaView>
    );
  }

  if (error && !wallet) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
        {renderTopBar()}
        <View style={styles.errorWrap}>
          <Ionicons
            name={isOffline ? 'cloud-offline-outline' : 'wallet-outline'}
            size={64}
            color={colors.textMuted}
          />
          <Text style={[styles.errorTitle, { color: colors.onSurface }]}>
            {isOffline ? 'Đang ngoại tuyến' : 'Không thể tải ví'}
          </Text>
          <Text style={[styles.errorSub, { color: colors.onSurfaceVariant }]}>
            {isOffline
              ? 'Chưa có dữ liệu ví lưu trong máy. Hãy kết nối mạng và mở Ví một lần để đồng bộ.'
              : error}
          </Text>
          <TouchableOpacity style={[styles.retryBtn, { backgroundColor: colors.primary }]} onPress={refreshAll}>
            <Text style={[styles.retryText, { color: colors.onPrimary }]}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const ListHeader = () => (
    <>
      {isFromCache && (
        <OfflineCacheNotice
          updatedAt={lastSyncedAt}
          subtitle="Hiển thị số dư và tối đa 50 giao dịch gần nhất đã lưu trên thiết bị."
          onRetry={handleRefresh}
          retrying={isLoading}
          style={{ marginHorizontal: Spacing.md, marginTop: Spacing.md }}
        />
      )}

      <LinearGradient
        colors={isDark ? ['#065F46', '#0D9488'] : ['#047857', '#10B981']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.cardHeader}>
          <Ionicons name="wallet" size={22} color="rgba(255,255,255,0.88)" />
          <Text style={styles.cardTitle}>Ví Time Credit</Text>
        </View>

        <View style={styles.balanceRow}>
          <Text style={styles.balanceNum}>{wallet?.balance?.toFixed(1) ?? '0.0'}</Text>
          <Text style={styles.balanceUnit}>TC</Text>
        </View>
        <Text style={styles.balanceLabel}>Số dư khả dụng</Text>

        {(wallet?.heldAmount ?? 0) > 0 && (
          <View style={styles.heldRow}>
            <Ionicons name="pause-circle-outline" size={14} color="rgba(255,255,255,0.85)" />
            <Text style={styles.heldText}>
              {wallet?.heldAmount?.toFixed(1)} TC đang tạm giữ
            </Text>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Ionicons name="arrow-down-circle-outline" size={16} color="rgba(255,255,255,0.88)" />
            <Text style={styles.statNum}>{wallet?.totalEarned?.toFixed(1) ?? '0.0'}</Text>
            <Text style={styles.statLabel}>Đã kiếm</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Ionicons name="arrow-up-circle-outline" size={16} color="rgba(255,255,255,0.88)" />
            <Text style={styles.statNum}>{wallet?.totalUsed?.toFixed(1) ?? '0.0'}</Text>
            <Text style={styles.statLabel}>Đã dùng</Text>
          </View>
        </View>
      </LinearGradient>

      <View
        style={[
          styles.infoBox,
          {
            backgroundColor: isDark ? 'rgba(45,212,191,0.12)' : '#E0F2F1',
            borderColor: isDark ? 'rgba(45,212,191,0.28)' : 'transparent',
          },
        ]}
      >
        <Ionicons name="information-circle-outline" size={16} color={colors.secondary} />
        <Text style={[styles.infoText, { color: isDark ? '#99F6E4' : '#0F766E' }]}>
          1 Time Credit = 1 giờ hỗ trợ. Dùng TC để nhận hỗ trợ, kiếm TC bằng cách giúp người khác.
        </Text>
      </View>

      {transactions.length > 0 && (
        <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Lịch sử giao dịch</Text>
      )}
    </>
  );

  const ListEmpty = () => (
    <View style={styles.emptyWrap}>
      <Ionicons name="receipt-outline" size={48} color={colors.textMuted} />
      <Text style={[styles.emptyText, { color: colors.onSurface }]}>Chưa có giao dịch nào</Text>
      <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
        Bắt đầu hỗ trợ hoặc nhận hỗ trợ để có giao dịch đầu tiên!
      </Text>
    </View>
  );

  const ListFooter = () =>
    isLoadingMore ? (
      <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 16 }} />
    ) : null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {renderTopBar()}
      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <TransactionItem item={item} />}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={!isLoading ? ListEmpty : undefined}
        ListFooterComponent={ListFooter}
        contentContainerStyle={styles.listContent}
        onEndReached={loadMoreTransactions}
        onEndReachedThreshold={0.2}
        refreshControl={
          <RefreshControl
            refreshing={isLoading && !!wallet}
            onRefresh={handleRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  navIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  listContent: { paddingBottom: 32 },

  card: {
    margin: Spacing.md,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    shadowColor: '#047857',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.md,
  },
  cardTitle: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  balanceNum: {
    color: '#FFFFFF',
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: -1,
  },
  balanceUnit: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 20,
    fontWeight: '600',
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    marginTop: 2,
    marginBottom: Spacing.sm,
  },
  heldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginBottom: Spacing.md,
  },
  heldText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '500',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: Spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginHorizontal: Spacing.sm,
  },
  statNum: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '500',
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    padding: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  infoText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },

  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
  },
  txIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  txContent: {
    flex: 1,
    gap: 2,
  },
  txType: {
    fontSize: 14,
    fontWeight: '600',
  },
  txDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  txDate: {
    fontSize: 11,
    marginTop: 2,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  txAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  txBalance: {
    fontSize: 11,
  },

  emptyWrap: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: Spacing.sm,
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },

  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.lg,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: Spacing.sm,
  },
  errorSub: {
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    marginTop: Spacing.md,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
