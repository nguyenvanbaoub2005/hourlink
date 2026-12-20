import { create } from 'zustand';
import WalletApi from '@api/wallet';
import type { Wallet, WalletTransaction } from '@types';
import {
  getLocalWalletSummary,
  getLocalWalletTransactions,
  saveWalletSummaryToLocal,
  saveWalletTransactionsToLocal,
} from '../offline/database';
import { isNetworkError } from '../offline/queuePolicy';

interface WalletState {
  wallet: Wallet | null;
  transactions: WalletTransaction[];
  totalPages: number;
  currentPage: number;
  isLoading: boolean;
  isLoadingMore: boolean;
  isFromCache: boolean;
  lastSyncedAt: number | null;
  error: string | null;

  // Actions
  fetchWallet: () => Promise<void>;
  fetchTransactions: (page?: number) => Promise<void>;
  loadMoreTransactions: () => Promise<void>;
  refreshAll: () => Promise<void>;
  clearWallet: () => void;
}

let pendingWalletRequests = 0;

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  transactions: [],
  totalPages: 0,
  currentPage: 0,
  isLoading: false,
  isLoadingMore: false,
  isFromCache: false,
  lastSyncedAt: null,
  error: null,

  /** Lấy thông tin ví (số dư, heldAmount, totalEarned, totalUsed) — tự fallback cache khi ngoại tuyến */
  fetchWallet: async () => {
    pendingWalletRequests += 1;
    set({ isLoading: true, error: null });
    try {
      const res = await WalletApi.getMyWallet();
      const wallet = res.data?.data;
      if (wallet) {
        const savedAt = await saveWalletSummaryToLocal(wallet).catch(() => Date.now());
        set({
          wallet,
          isFromCache: false,
          lastSyncedAt: savedAt,
          error: null,
        });
      }
    } catch (err: any) {
      if (isNetworkError(err) || !err?.response) {
        const cached = await getLocalWalletSummary();
        if (cached.data) {
          set({
            wallet: cached.data,
            isFromCache: true,
            lastSyncedAt: cached.updatedAt,
            error: null,
          });
          return;
        }
      }
      if (!get().wallet) {
        set({ error: err?.response?.data?.message ?? 'Không tải được thông tin ví' });
      }
    } finally {
      pendingWalletRequests = Math.max(0, pendingWalletRequests - 1);
      if (pendingWalletRequests === 0) {
        set({ isLoading: false });
      }
    }
  },

  /** Lấy lịch sử giao dịch (reset về trang đầu) — tự fallback tối đa 50 giao dịch cache khi ngoại tuyến */
  fetchTransactions: async (page = 0) => {
    pendingWalletRequests += 1;
    set({ isLoading: true, error: null });
    try {
      const res = await WalletApi.getTransactions(page, 20);
      const paged = res.data?.data;
      if (paged) {
        const savedAt = await saveWalletTransactionsToLocal(paged.content, page === 0).catch(
          () => Date.now()
        );
        set((state) => ({
          transactions: paged.content,
          totalPages: paged.totalPages,
          currentPage: page,
          isFromCache: false,
          lastSyncedAt: Math.max(state.lastSyncedAt ?? 0, savedAt) || savedAt,
          error: null,
        }));
      }
    } catch (err: any) {
      if (isNetworkError(err) || !err?.response) {
        const cached = await getLocalWalletTransactions();
        if (cached.items.length > 0 || get().wallet !== null) {
          set((state) => ({
            transactions: cached.items,
            totalPages: 1,
            currentPage: 0,
            isFromCache: true,
            lastSyncedAt: state.lastSyncedAt ?? cached.updatedAt,
            error: null,
          }));
          return;
        }
      }
      if (!get().wallet && get().transactions.length === 0) {
        set({ error: err?.response?.data?.message ?? 'Không tải được lịch sử giao dịch' });
      }
    } finally {
      pendingWalletRequests = Math.max(0, pendingWalletRequests - 1);
      if (pendingWalletRequests === 0) {
        set({ isLoading: false });
      }
    }
  },

  /** Load thêm giao dịch (infinite scroll) */
  loadMoreTransactions: async () => {
    const { currentPage, totalPages, isLoadingMore, isFromCache } = get();
    if (isLoadingMore || isFromCache || currentPage + 1 >= totalPages) return;

    set({ isLoadingMore: true });
    try {
      const nextPage = currentPage + 1;
      const res = await WalletApi.getTransactions(nextPage, 20);
      const paged = res.data?.data;
      if (paged) {
        void saveWalletTransactionsToLocal(paged.content, false).catch(() => {});
        set((state) => ({
          transactions: [...state.transactions, ...paged.content],
          currentPage: nextPage,
          totalPages: paged.totalPages,
        }));
      }
    } catch {
      // Bỏ qua lỗi load more
    } finally {
      set({ isLoadingMore: false });
    }
  },

  /** Refresh cả ví lẫn lịch sử giao dịch cùng lúc */
  refreshAll: async () => {
    await Promise.all([get().fetchWallet(), get().fetchTransactions(0)]);
  },

  clearWallet: () =>
    set({
      wallet: null,
      transactions: [],
      totalPages: 0,
      currentPage: 0,
      isFromCache: false,
      lastSyncedAt: null,
      error: null,
    }),
}));
