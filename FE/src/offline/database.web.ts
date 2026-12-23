/**
 * Bản Web cho Offline DB — sử dụng localStorage thật của trình duyệt
 * thay cho expo-sqlite (yêu cầu WASM + COOP/COEP headers không có mặc định trên Expo Web).
 * Trên iOS/Android, Metro tự dùng `database.ts` (SQLite native).
 */

import type { AssignmentDetailEntity, AssignmentEntity } from '@domain/entities/Assignment';
import type { AiRecommendationEntity } from '@domain/entities/AiRecommendation';
import type { Wallet, WalletTransaction } from '@types';
import {
  MAX_CACHED_AI_RECOMMENDATIONS,
  MAX_CACHED_ASSIGNMENTS_PER_ROLE,
  MAX_CACHED_ASSIGNMENT_DETAILS,
  MAX_CACHED_SKILLS,
  MAX_CACHED_WALLET_TRANSACTIONS,
  mergeWalletTransactionsForCache,
  type AssignmentCacheRole,
  type CachedItemResult,
  type CachedListResult,
} from '../utils/offlineCache';

export interface OfflineAction {
  id: string;
  actionType: string;
  endpoint: string;
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  payload: string;
  createdAt: number;
  retryCount: number;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
}

const KEYS = {
  helpRequests: 'hourlink_offline_help_requests',
  appointments: 'hourlink_offline_appointments',
  notifications: 'hourlink_offline_notifications',
  syncQueue: 'hourlink_offline_sync_queue',
  assignmentsLearner: 'hourlink_offline_assignments_learner',
  assignmentsMentor: 'hourlink_offline_assignments_mentor',
  assignmentDetails: 'hourlink_offline_assignment_details',
  walletSummary: 'hourlink_offline_wallet_summary',
  walletTransactions: 'hourlink_offline_wallet_transactions',
  skills: 'hourlink_offline_skills',
  categories: 'hourlink_offline_categories',
  aiRecommendations: 'hourlink_offline_ai_recommendations',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Bỏ qua khi bộ nhớ trình duyệt đầy hoặc bị chặn ở chế độ ẩn danh
  }
}

export function getDatabase(): null {
  return null;
}

export async function initOfflineDatabase(): Promise<void> {
  // localStorage sẵn sàng ngay, không cần tạo bảng SQLite trên Web
}

function mergeById(existing: any[], incoming: any[], idExtractor: (item: any) => string): any[] {
  const map = new Map<string, any>();
  for (const item of existing) {
    map.set(idExtractor(item), item);
  }
  for (const item of incoming) {
    map.set(idExtractor(item), item);
  }
  return Array.from(map.values()).slice(-50);
}

export async function saveHelpRequestsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const current = readJson<any[]>(KEYS.helpRequests, []);
  const merged = mergeById(current, items, (it) => String(it.id || it.helpRequestId || Math.random()));
  writeJson(KEYS.helpRequests, merged);
}

export async function getLocalHelpRequests(): Promise<any[]> {
  return readJson<any[]>(KEYS.helpRequests, []);
}

export async function saveAppointmentsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const current = readJson<any[]>(KEYS.appointments, []);
  const merged = mergeById(current, items, (it) => String(it.id || it.appointmentId || Math.random()));
  writeJson(KEYS.appointments, merged);
}

export async function getLocalAppointments(): Promise<any[]> {
  return readJson<any[]>(KEYS.appointments, []);
}

export async function saveNotificationsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const current = readJson<any[]>(KEYS.notifications, []);
  const merged = mergeById(current, items, (it) => String(it.id || Math.random()));
  writeJson(KEYS.notifications, merged);
}

export async function getLocalNotifications(): Promise<any[]> {
  return readJson<any[]>(KEYS.notifications, []);
}

export async function enqueueOfflineAction(
  actionType: string,
  endpoint: string,
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH',
  payload: any
): Promise<string> {
  const id = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const queue = readJson<OfflineAction[]>(KEYS.syncQueue, []);
  queue.push({
    id,
    actionType,
    endpoint,
    method,
    payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
    createdAt: Date.now(),
    retryCount: 0,
    status: 'PENDING',
  });
  writeJson(KEYS.syncQueue, queue);
  return id;
}

export async function getPendingOfflineActions(): Promise<OfflineAction[]> {
  return readJson<OfflineAction[]>(KEYS.syncQueue, [])
    .filter((a) => a.status === 'PENDING')
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeOfflineAction(id: string): Promise<void> {
  const queue = readJson<OfflineAction[]>(KEYS.syncQueue, []).filter((a) => a.id !== id);
  writeJson(KEYS.syncQueue, queue);
}

export async function updateOfflineActionStatus(
  id: string,
  status: 'PENDING' | 'SYNCING' | 'FAILED',
  retryCount: number
): Promise<void> {
  const queue = readJson<OfflineAction[]>(KEYS.syncQueue, []).map((a) =>
    a.id === id ? { ...a, status, retryCount } : a
  );
  writeJson(KEYS.syncQueue, queue);
}

export async function resetStaleSyncingActions(): Promise<void> {
  const queue = readJson<OfflineAction[]>(KEYS.syncQueue, []).map((a) =>
    a.status === 'SYNCING' ? { ...a, status: 'PENDING' as const } : a
  );
  writeJson(KEYS.syncQueue, queue);
}

type StoredDetailMap = Record<
  string,
  { data: AssignmentDetailEntity; updatedAt: number }
>;

function getRoleKey(role: AssignmentCacheRole): string {
  return role === 'MENTOR' ? KEYS.assignmentsMentor : KEYS.assignmentsLearner;
}

export async function saveAssignmentsToLocal(
  role: AssignmentCacheRole,
  items: AssignmentEntity[]
): Promise<number> {
  const now = Date.now();
  const slice = Array.isArray(items) ? items.slice(0, MAX_CACHED_ASSIGNMENTS_PER_ROLE) : [];
  writeJson(getRoleKey(role), { items: slice, updatedAt: now });
  return now;
}

export async function getLocalAssignments(
  role: AssignmentCacheRole
): Promise<CachedListResult<AssignmentEntity>> {
  const stored = readJson<CachedListResult<AssignmentEntity>>(getRoleKey(role), {
    items: [],
    updatedAt: null,
  });
  return {
    items: Array.isArray(stored?.items) ? stored.items : [],
    updatedAt: typeof stored?.updatedAt === 'number' ? stored.updatedAt : null,
  };
}

export async function getLocalAssignmentsByAppointment(
  appointmentId: string
): Promise<CachedListResult<AssignmentEntity>> {
  if (!appointmentId) return { items: [], updatedAt: null };
  const [learner, mentor] = await Promise.all([
    getLocalAssignments('LEARNER'),
    getLocalAssignments('MENTOR'),
  ]);

  const candidates = [
    ...learner.items.map((item) => ({ item, updatedAt: learner.updatedAt ?? 0 })),
    ...mentor.items.map((item) => ({ item, updatedAt: mentor.updatedAt ?? 0 })),
  ].sort((a, b) => b.updatedAt - a.updatedAt);

  const map = new Map<string, AssignmentEntity>();
  let updatedAt: number | null = null;
  for (const entry of candidates) {
    if (entry.item?.appointmentId !== appointmentId) continue;
    if (!map.has(entry.item.id)) {
      map.set(entry.item.id, entry.item);
      if (updatedAt === null || entry.updatedAt > updatedAt) {
        updatedAt = entry.updatedAt || null;
      }
    }
  }
  const items = Array.from(map.values()).sort(
    (a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)
  );
  return { items, updatedAt };
}

export async function saveAssignmentDetailToLocal(
  detail: AssignmentDetailEntity
): Promise<number> {
  const now = Date.now();
  const id = detail?.assignment?.id;
  if (!id) return now;

  const map = readJson<StoredDetailMap>(KEYS.assignmentDetails, {});
  map[String(id)] = { data: detail, updatedAt: now };

  const entries = Object.entries(map)
    .sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0))
    .slice(0, MAX_CACHED_ASSIGNMENT_DETAILS);

  const pruned: StoredDetailMap = {};
  for (const [k, v] of entries) {
    pruned[k] = v;
  }
  writeJson(KEYS.assignmentDetails, pruned);
  return now;
}

export async function getLocalAssignmentDetail(
  id: string
): Promise<CachedItemResult<AssignmentDetailEntity>> {
  if (!id) return { data: null, updatedAt: null };
  const map = readJson<StoredDetailMap>(KEYS.assignmentDetails, {});
  const entry = map[String(id)];
  if (!entry?.data) return { data: null, updatedAt: null };
  return {
    data: entry.data,
    updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : null,
  };
}

export async function removeLocalAssignmentDetail(id: string): Promise<void> {
  if (!id) return;
  const map = readJson<StoredDetailMap>(KEYS.assignmentDetails, {});
  if (map[String(id)]) {
    delete map[String(id)];
    writeJson(KEYS.assignmentDetails, map);
  }
  for (const role of ['LEARNER', 'MENTOR'] as AssignmentCacheRole[]) {
    const key = getRoleKey(role);
    const stored = readJson<CachedListResult<AssignmentEntity>>(key, {
      items: [],
      updatedAt: null,
    });
    if (Array.isArray(stored?.items) && stored.items.some((item) => item.id === id)) {
      writeJson(key, {
        items: stored.items.filter((item) => item.id !== id),
        updatedAt: stored.updatedAt,
      });
    }
  }
}

export async function saveWalletSummaryToLocal(wallet: Wallet): Promise<number> {
  const now = Date.now();
  writeJson(KEYS.walletSummary, { data: wallet, updatedAt: now });
  return now;
}

export async function getLocalWalletSummary(): Promise<CachedItemResult<Wallet>> {
  const stored = readJson<CachedItemResult<Wallet>>(KEYS.walletSummary, {
    data: null,
    updatedAt: null,
  });
  return {
    data: stored?.data ?? null,
    updatedAt: typeof stored?.updatedAt === 'number' ? stored.updatedAt : null,
  };
}

export async function saveWalletTransactionsToLocal(
  items: WalletTransaction[],
  replace = false
): Promise<number> {
  const now = Date.now();
  const current = replace
    ? { items: [] as WalletTransaction[], updatedAt: null }
    : await getLocalWalletTransactions(MAX_CACHED_WALLET_TRANSACTIONS);
  const merged = mergeWalletTransactionsForCache(
    current.items,
    Array.isArray(items) ? items : [],
    MAX_CACHED_WALLET_TRANSACTIONS
  );
  writeJson(KEYS.walletTransactions, { items: merged, updatedAt: now });
  return now;
}

export async function getLocalWalletTransactions(
  limit = MAX_CACHED_WALLET_TRANSACTIONS
): Promise<CachedListResult<WalletTransaction>> {
  const safeLimit = Math.max(0, Math.floor(limit));
  const stored = readJson<CachedListResult<WalletTransaction>>(KEYS.walletTransactions, {
    items: [],
    updatedAt: null,
  });
  const items = Array.isArray(stored?.items) ? stored.items.slice(0, safeLimit) : [];
  return {
    items,
    updatedAt: typeof stored?.updatedAt === 'number' ? stored.updatedAt : null,
  };
}

type StoredAiRecommendationMap = Record<
  string,
  { items: AiRecommendationEntity[]; updatedAt: number }
>;

export async function saveSkillsToLocal(
  items: any[],
  replace = false
): Promise<number> {
  const now = Date.now();
  try {
    const incoming = Array.isArray(items) ? items.filter((it) => it && it.id) : [];
    let merged: any[];
    if (replace) {
      merged = incoming.slice(0, MAX_CACHED_SKILLS);
    } else {
      const current = await getLocalSkills();
      const map = new Map<string, any>();
      for (const item of current.items) {
        if (item?.id) map.set(String(item.id), item);
      }
      for (const item of incoming) {
        map.set(String(item.id), item);
      }
      merged = Array.from(map.values()).slice(-MAX_CACHED_SKILLS);
    }
    writeJson(KEYS.skills, { items: merged, updatedAt: now });
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached skills:', error);
  }
  return now;
}

export async function getLocalSkills(): Promise<CachedListResult<any>> {
  try {
    const stored = readJson<CachedListResult<any>>(KEYS.skills, {
      items: [],
      updatedAt: null,
    });
    return {
      items: Array.isArray(stored?.items) ? stored.items : [],
      updatedAt: typeof stored?.updatedAt === 'number' ? stored.updatedAt : null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached skills:', error);
    return { items: [], updatedAt: null };
  }
}

export async function saveCategoriesToLocal(items: any[]): Promise<number> {
  const now = Date.now();
  try {
    const valid = Array.isArray(items)
      ? items.filter((it) => it && it.id && it.name)
      : [];
    writeJson(KEYS.categories, { items: valid, updatedAt: now });
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached categories:', error);
  }
  return now;
}

export async function getLocalCategories(): Promise<CachedListResult<any>> {
  try {
    const stored = readJson<CachedListResult<any>>(KEYS.categories, {
      items: [],
      updatedAt: null,
    });
    return {
      items: Array.isArray(stored?.items) ? stored.items : [],
      updatedAt: typeof stored?.updatedAt === 'number' ? stored.updatedAt : null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached categories:', error);
    return { items: [], updatedAt: null };
  }
}

export async function saveAiRecommendationsToLocal(
  helpRequestId: string,
  items: AiRecommendationEntity[]
): Promise<number> {
  const now = Date.now();
  if (!helpRequestId) return now;
  try {
    const map = readJson<StoredAiRecommendationMap>(KEYS.aiRecommendations, {});
    map[String(helpRequestId)] = {
      items: Array.isArray(items) ? items : [],
      updatedAt: now,
    };
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0))
      .slice(0, MAX_CACHED_AI_RECOMMENDATIONS);
    const pruned: StoredAiRecommendationMap = {};
    for (const [k, v] of entries) {
      pruned[k] = v;
    }
    writeJson(KEYS.aiRecommendations, pruned);
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached ai recommendations:', error);
  }
  return now;
}

export async function getLocalAiRecommendations(
  helpRequestId: string
): Promise<CachedListResult<AiRecommendationEntity>> {
  if (!helpRequestId) return { items: [], updatedAt: null };
  try {
    const map = readJson<StoredAiRecommendationMap>(KEYS.aiRecommendations, {});
    const entry = map[String(helpRequestId)];
    if (!entry) return { items: [], updatedAt: null };
    return {
      items: Array.isArray(entry.items) ? entry.items : [],
      updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached ai recommendations:', error);
    return { items: [], updatedAt: null };
  }
}

export async function clearAllLocalCache(): Promise<void> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
