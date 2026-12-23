import * as SQLite from 'expo-sqlite';
import type { AssignmentDetailEntity, AssignmentEntity } from '@domain/entities/Assignment';
import type { AiRecommendationEntity } from '@domain/entities/AiRecommendation';
import type { Wallet, WalletTransaction } from '@types';
import {
  MAX_CACHED_AI_RECOMMENDATIONS,
  MAX_CACHED_ASSIGNMENTS_PER_ROLE,
  MAX_CACHED_ASSIGNMENT_DETAILS,
  MAX_CACHED_SKILLS,
  MAX_CACHED_WALLET_TRANSACTIONS,
  makeAssignmentCacheKey,
  mergeWalletTransactionsForCache,
  parseTimestampMs,
  type AssignmentCacheRole,
  type CachedItemResult,
  type CachedListResult,
} from '../utils/offlineCache';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let schemaInitPromise: Promise<void> | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('hourlink.db');
  }
  return dbInstance;
}

async function ensureOfflineSchema(): Promise<void> {
  if (!schemaInitPromise) {
    schemaInitPromise = initOfflineDatabase().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
}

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

/**
 * Khởi tạo Schema SQLite cục bộ cho nền tảng Offline-First
 */
export async function initOfflineDatabase(): Promise<void> {
  const db = getDatabase();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    -- Bảng lưu trữ ngoại tuyến Yêu cầu trợ giúp (Help Requests)
    CREATE TABLE IF NOT EXISTS cached_help_requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT,
      location TEXT,
      duration REAL,
      time_credit REAL,
      requester_name TEXT,
      category_name TEXT,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến Lịch hẹn (Appointments)
    CREATE TABLE IF NOT EXISTS cached_appointments (
      id TEXT PRIMARY KEY,
      title TEXT,
      status TEXT,
      scheduled_at TEXT,
      location TEXT,
      provider_name TEXT,
      receiver_name TEXT,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến Thông báo
    CREATE TABLE IF NOT EXISTS cached_notifications (
      id TEXT PRIMARY KEY,
      title TEXT,
      body TEXT,
      type TEXT,
      is_read INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      raw_json TEXT NOT NULL
    );

    -- Hàng đợi đồng bộ thao tác khi mất mạng (Offline Sync Queue)
    CREATE TABLE IF NOT EXISTS offline_sync_queue (
      id TEXT PRIMARY KEY,
      action_type TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      payload TEXT,
      created_at INTEGER NOT NULL,
      retry_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'PENDING'
    );

    -- Bảng lưu trữ ngoại tuyến danh sách Bài tập (tách theo vai trò LEARNER / MENTOR)
    CREATE TABLE IF NOT EXISTS cached_assignments (
      cache_key TEXT PRIMARY KEY,
      role_scope TEXT NOT NULL,
      assignment_id TEXT NOT NULL,
      appointment_id TEXT,
      status TEXT,
      title TEXT,
      due_at TEXT,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến chi tiết Bài tập (đề bài, barem, lần nộp & điểm)
    CREATE TABLE IF NOT EXISTS cached_assignment_details (
      id TEXT PRIMARY KEY,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến tổng quan Ví Time Credit
    CREATE TABLE IF NOT EXISTS cached_wallet_summary (
      id TEXT PRIMARY KEY,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến tối đa 50 giao dịch Ví gần nhất
    CREATE TABLE IF NOT EXISTS cached_wallet_transactions (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến danh sách Kỹ năng & Mentor (Khám phá / AI Matching offline)
    CREATE TABLE IF NOT EXISTS cached_skills (
      id TEXT PRIMARY KEY,
      category_id TEXT,
      user_id TEXT,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến Danh mục kỹ năng
    CREATE TABLE IF NOT EXISTS cached_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Bảng lưu trữ ngoại tuyến kết quả AI gợi ý người hỗ trợ theo yêu cầu
    CREATE TABLE IF NOT EXISTS cached_ai_recommendations (
      help_request_id TEXT PRIMARY KEY,
      raw_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
}

// ==========================================
// 1. HELP REQUESTS LOCAL STORAGE
// ==========================================

export async function saveHelpRequestsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const db = getDatabase();
  const now = Date.now();

  for (const item of items) {
    const id = String(item.id || item.helpRequestId || Math.random());
    const title = item.title || 'Yêu cầu không tên';
    const description = item.description || '';
    const status = item.status || 'OPEN';
    const location = item.location || '';
    const duration = Number(item.duration || 0);
    const timeCredit = Number(item.timeCredit || 0);
    const requesterName = item.requesterName || item.user?.fullName || '';
    const categoryName = item.categoryName || item.category?.name || '';
    const rawJson = JSON.stringify(item);

    await db.runAsync(
      `INSERT OR REPLACE INTO cached_help_requests 
       (id, title, description, status, location, duration, time_credit, requester_name, category_name, raw_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, title, description, status, location, duration, timeCredit, requesterName, categoryName, rawJson, now]
    );
  }
}

export async function getLocalHelpRequests(): Promise<any[]> {
  try {
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string }>(
      'SELECT raw_json FROM cached_help_requests ORDER BY updated_at DESC LIMIT 50'
    );
    return rows.map((r) => JSON.parse(r.raw_json));
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached help requests:', error);
    return [];
  }
}

// ==========================================
// 2. APPOINTMENTS LOCAL STORAGE
// ==========================================

export async function saveAppointmentsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const db = getDatabase();
  const now = Date.now();

  for (const item of items) {
    const id = String(item.id || item.appointmentId || Math.random());
    const title = item.title || item.invitationTitle || 'Lịch hẹn';
    const status = item.status || 'PENDING';
    const scheduledAt = item.scheduledTime || item.scheduledAt || '';
    const location = item.location || '';
    const providerName = item.providerName || item.provider?.fullName || '';
    const receiverName = item.receiverName || item.receiver?.fullName || '';
    const rawJson = JSON.stringify(item);

    await db.runAsync(
      `INSERT OR REPLACE INTO cached_appointments
       (id, title, status, scheduled_at, location, provider_name, receiver_name, raw_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, title, status, scheduledAt, location, providerName, receiverName, rawJson, now]
    );
  }
}

export async function getLocalAppointments(): Promise<any[]> {
  try {
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string }>(
      'SELECT raw_json FROM cached_appointments ORDER BY updated_at DESC LIMIT 50'
    );
    return rows.map((r) => JSON.parse(r.raw_json));
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached appointments:', error);
    return [];
  }
}

// ==========================================
// 3. NOTIFICATIONS LOCAL STORAGE
// ==========================================

export async function saveNotificationsToLocal(items: any[]): Promise<void> {
  if (!items || !Array.isArray(items) || items.length === 0) return;
  const db = getDatabase();

  for (const item of items) {
    const id = String(item.id || Math.random());
    const title = item.title || '';
    const body = item.body || item.message || '';
    const type = item.type || 'SYSTEM';
    const isRead = item.read || item.isRead ? 1 : 0;
    const createdAt = item.createdAt ? new Date(item.createdAt).getTime() : Date.now();
    const rawJson = JSON.stringify(item);

    await db.runAsync(
      `INSERT OR REPLACE INTO cached_notifications
       (id, title, body, type, is_read, created_at, raw_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, title, body, type, isRead, createdAt, rawJson]
    );
  }
}

export async function getLocalNotifications(): Promise<any[]> {
  try {
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string }>(
      'SELECT raw_json FROM cached_notifications ORDER BY created_at DESC LIMIT 50'
    );
    return rows.map((r) => JSON.parse(r.raw_json));
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached notifications:', error);
    return [];
  }
}

// ==========================================
// 4. OFFLINE MUTATION SYNC QUEUE
// ==========================================

export async function enqueueOfflineAction(
  actionType: string,
  endpoint: string,
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH',
  payload: any
): Promise<string> {
  const db = getDatabase();
  const id = `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = Date.now();
  const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);

  await db.runAsync(
    `INSERT INTO offline_sync_queue (id, action_type, endpoint, method, payload, created_at, retry_count, status)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'PENDING')`,
    [id, actionType, endpoint, method, payloadStr, now]
  );
  return id;
}

export async function getPendingOfflineActions(): Promise<OfflineAction[]> {
  try {
    const db = getDatabase();
    const rows = await db.getAllAsync<any>(
      `SELECT id, action_type as actionType, endpoint, method, payload, created_at as createdAt, retry_count as retryCount, status
       FROM offline_sync_queue
       WHERE status = 'PENDING'
       ORDER BY created_at ASC`
    );
    return rows;
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy queue thao tác offline:', error);
    return [];
  }
}

export async function removeOfflineAction(id: string): Promise<void> {
  const db = getDatabase();
  await db.runAsync('DELETE FROM offline_sync_queue WHERE id = ?', [id]);
}

export async function updateOfflineActionStatus(
  id: string,
  status: 'PENDING' | 'SYNCING' | 'FAILED',
  retryCount: number
): Promise<void> {
  const db = getDatabase();
  await db.runAsync(
    'UPDATE offline_sync_queue SET status = ?, retry_count = ? WHERE id = ?',
    [status, retryCount, id]
  );
}

/**
 * Thao tác kẹt ở trạng thái SYNCING (app bị tắt giữa lúc đồng bộ) sẽ không bao giờ được gửi lại
 * nếu không đưa về PENDING. Chỉ gọi khi KHÔNG có vòng đồng bộ nào đang chạy.
 */
export async function resetStaleSyncingActions(): Promise<void> {
  const db = getDatabase();
  await db.runAsync("UPDATE offline_sync_queue SET status = 'PENDING' WHERE status = 'SYNCING'");
}

// ==========================================
// 5. ASSIGNMENTS LOCAL STORAGE
// ==========================================

export async function saveAssignmentsToLocal(
  role: AssignmentCacheRole,
  items: AssignmentEntity[]
): Promise<number> {
  const now = Date.now();
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    await db.runAsync('DELETE FROM cached_assignments WHERE role_scope = ?', [role]);

    const slice = Array.isArray(items) ? items.slice(0, MAX_CACHED_ASSIGNMENTS_PER_ROLE) : [];
    for (const item of slice) {
      if (!item?.id) continue;
      const cacheKey = makeAssignmentCacheKey(role, item.id);
      await db.runAsync(
        `INSERT OR REPLACE INTO cached_assignments
         (cache_key, role_scope, assignment_id, appointment_id, status, title, due_at, raw_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cacheKey,
          role,
          String(item.id),
          String(item.appointmentId ?? ''),
          String(item.status ?? ''),
          String(item.title ?? ''),
          String(item.dueAt ?? ''),
          JSON.stringify(item),
          now,
        ]
      );
    }
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached assignments:', error);
  }
  return now;
}

export async function getLocalAssignments(
  role: AssignmentCacheRole
): Promise<CachedListResult<AssignmentEntity>> {
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_assignments WHERE role_scope = ? ORDER BY rowid ASC LIMIT ?',
      [role, MAX_CACHED_ASSIGNMENTS_PER_ROLE]
    );
    const items: AssignmentEntity[] = [];
    let updatedAt: number | null = null;
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.raw_json) as AssignmentEntity);
        if (updatedAt === null || row.updated_at > updatedAt) {
          updatedAt = row.updated_at;
        }
      } catch {
        // Bỏ qua bản ghi JSON lỗi
      }
    }
    return { items, updatedAt };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached assignments:', error);
    return { items: [], updatedAt: null };
  }
}

export async function getLocalAssignmentsByAppointment(
  appointmentId: string
): Promise<CachedListResult<AssignmentEntity>> {
  if (!appointmentId) return { items: [], updatedAt: null };
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{
      assignment_id: string;
      raw_json: string;
      updated_at: number;
    }>(
      'SELECT assignment_id, raw_json, updated_at FROM cached_assignments WHERE appointment_id = ? ORDER BY updated_at DESC',
      [appointmentId]
    );
    const map = new Map<string, AssignmentEntity>();
    let updatedAt: number | null = null;
    for (const row of rows) {
      if (map.has(row.assignment_id)) continue;
      try {
        map.set(row.assignment_id, JSON.parse(row.raw_json) as AssignmentEntity);
        if (updatedAt === null || row.updated_at > updatedAt) {
          updatedAt = row.updated_at;
        }
      } catch {
        // Bỏ qua bản ghi JSON lỗi
      }
    }
    const items = Array.from(map.values()).sort(
      (a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)
    );
    return { items, updatedAt };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached assignments theo lịch hẹn:', error);
    return { items: [], updatedAt: null };
  }
}

export async function saveAssignmentDetailToLocal(
  detail: AssignmentDetailEntity
): Promise<number> {
  const now = Date.now();
  const id = detail?.assignment?.id;
  if (!id) return now;
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO cached_assignment_details (id, raw_json, updated_at)
       VALUES (?, ?, ?)`,
      [String(id), JSON.stringify(detail), now]
    );
    await db.runAsync(
      `DELETE FROM cached_assignment_details
       WHERE id NOT IN (
         SELECT id FROM cached_assignment_details ORDER BY updated_at DESC LIMIT ?
       )`,
      [MAX_CACHED_ASSIGNMENT_DETAILS]
    );
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached assignment detail:', error);
  }
  return now;
}

export async function getLocalAssignmentDetail(
  id: string
): Promise<CachedItemResult<AssignmentDetailEntity>> {
  if (!id) return { data: null, updatedAt: null };
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_assignment_details WHERE id = ? LIMIT 1',
      [id]
    );
    if (!rows.length) return { data: null, updatedAt: null };
    return {
      data: JSON.parse(rows[0].raw_json) as AssignmentDetailEntity,
      updatedAt: rows[0].updated_at ?? null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached assignment detail:', error);
    return { data: null, updatedAt: null };
  }
}

export async function removeLocalAssignmentDetail(id: string): Promise<void> {
  if (!id) return;
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    await db.runAsync('DELETE FROM cached_assignment_details WHERE id = ?', [id]);
    await db.runAsync('DELETE FROM cached_assignments WHERE assignment_id = ?', [id]);
  } catch (error) {
    console.warn('[OfflineDB] Lỗi xóa cached assignment:', error);
  }
}

// ==========================================
// 6. WALLET & TRANSACTIONS LOCAL STORAGE
// ==========================================

export async function saveWalletSummaryToLocal(wallet: Wallet): Promise<number> {
  const now = Date.now();
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO cached_wallet_summary (id, raw_json, updated_at)
       VALUES ('me', ?, ?)`,
      [JSON.stringify(wallet), now]
    );
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached wallet summary:', error);
  }
  return now;
}

export async function getLocalWalletSummary(): Promise<CachedItemResult<Wallet>> {
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      "SELECT raw_json, updated_at FROM cached_wallet_summary WHERE id = 'me' LIMIT 1"
    );
    if (!rows.length) return { data: null, updatedAt: null };
    return {
      data: JSON.parse(rows[0].raw_json) as Wallet,
      updatedAt: rows[0].updated_at ?? null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached wallet summary:', error);
    return { data: null, updatedAt: null };
  }
}

export async function saveWalletTransactionsToLocal(
  items: WalletTransaction[],
  replace = false
): Promise<number> {
  const now = Date.now();
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const existing = replace ? [] : (await getLocalWalletTransactions(MAX_CACHED_WALLET_TRANSACTIONS)).items;
    const merged = mergeWalletTransactionsForCache(
      existing,
      Array.isArray(items) ? items : [],
      MAX_CACHED_WALLET_TRANSACTIONS
    );

    await db.runAsync('DELETE FROM cached_wallet_transactions');
    for (const tx of merged) {
      await db.runAsync(
        `INSERT OR REPLACE INTO cached_wallet_transactions (id, created_at, raw_json, updated_at)
         VALUES (?, ?, ?, ?)`,
        [String(tx.id), parseTimestampMs(tx.createdAt), JSON.stringify(tx), now]
      );
    }
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached wallet transactions:', error);
  }
  return now;
}

export async function getLocalWalletTransactions(
  limit = MAX_CACHED_WALLET_TRANSACTIONS
): Promise<CachedListResult<WalletTransaction>> {
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const safeLimit = Math.max(0, Math.floor(limit));
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_wallet_transactions ORDER BY created_at DESC LIMIT ?',
      [safeLimit]
    );
    const items: WalletTransaction[] = [];
    let updatedAt: number | null = null;
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.raw_json) as WalletTransaction);
        if (updatedAt === null || row.updated_at > updatedAt) {
          updatedAt = row.updated_at;
        }
      } catch {
        // Bỏ qua bản ghi JSON lỗi
      }
    }
    return { items, updatedAt };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached wallet transactions:', error);
    return { items: [], updatedAt: null };
  }
}

// ==========================================
// 7. SKILLS, CATEGORIES & AI RECOMMENDATIONS LOCAL STORAGE
// ==========================================

export async function saveSkillsToLocal(
  items: any[],
  replace = false
): Promise<number> {
  const now = Date.now();
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const list = Array.isArray(items) ? items : [];
    if (replace) {
      await db.runAsync('DELETE FROM cached_skills');
    }
    const bounded = list.slice(0, MAX_CACHED_SKILLS);
    for (const item of bounded) {
      if (!item || !item.id) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO cached_skills (id, category_id, user_id, raw_json, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          String(item.id),
          item.categoryId ? String(item.categoryId) : '',
          item.userId ? String(item.userId) : '',
          JSON.stringify(item),
          now,
        ]
      );
    }
    if (!replace) {
      await db.runAsync(
        `DELETE FROM cached_skills WHERE id NOT IN (
           SELECT id FROM cached_skills ORDER BY updated_at DESC LIMIT ?
         )`,
        [MAX_CACHED_SKILLS]
      );
    }
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached skills:', error);
  }
  return now;
}

export async function getLocalSkills(): Promise<CachedListResult<any>> {
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_skills ORDER BY updated_at DESC LIMIT ?',
      [MAX_CACHED_SKILLS]
    );
    const items: any[] = [];
    let updatedAt: number | null = null;
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.raw_json));
        if (updatedAt === null || row.updated_at > updatedAt) {
          updatedAt = row.updated_at;
        }
      } catch {
        // Bỏ qua bản ghi JSON lỗi
      }
    }
    return { items, updatedAt };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached skills:', error);
    return { items: [], updatedAt: null };
  }
}

export async function saveCategoriesToLocal(items: any[]): Promise<number> {
  const now = Date.now();
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const list = Array.isArray(items) ? items : [];
    await db.runAsync('DELETE FROM cached_categories');
    for (const item of list) {
      if (!item || !item.id || !item.name) continue;
      await db.runAsync(
        `INSERT OR REPLACE INTO cached_categories (id, name, raw_json, updated_at)
         VALUES (?, ?, ?, ?)`,
        [String(item.id), String(item.name), JSON.stringify(item), now]
      );
    }
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lưu cached categories:', error);
  }
  return now;
}

export async function getLocalCategories(): Promise<CachedListResult<any>> {
  try {
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_categories ORDER BY rowid ASC'
    );
    const items: any[] = [];
    let updatedAt: number | null = null;
    for (const row of rows) {
      try {
        items.push(JSON.parse(row.raw_json));
        if (updatedAt === null || row.updated_at > updatedAt) {
          updatedAt = row.updated_at;
        }
      } catch {
        // Bỏ qua bản ghi JSON lỗi
      }
    }
    return { items, updatedAt };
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
    await ensureOfflineSchema();
    const db = getDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO cached_ai_recommendations (help_request_id, raw_json, updated_at)
       VALUES (?, ?, ?)`,
      [String(helpRequestId), JSON.stringify(Array.isArray(items) ? items : []), now]
    );
    await db.runAsync(
      `DELETE FROM cached_ai_recommendations WHERE help_request_id NOT IN (
         SELECT help_request_id FROM cached_ai_recommendations ORDER BY updated_at DESC LIMIT ?
       )`,
      [MAX_CACHED_AI_RECOMMENDATIONS]
    );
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
    await ensureOfflineSchema();
    const db = getDatabase();
    const rows = await db.getAllAsync<{ raw_json: string; updated_at: number }>(
      'SELECT raw_json, updated_at FROM cached_ai_recommendations WHERE help_request_id = ? LIMIT 1',
      [String(helpRequestId)]
    );
    if (!rows.length) return { items: [], updatedAt: null };
    const parsed = JSON.parse(rows[0].raw_json);
    return {
      items: Array.isArray(parsed) ? (parsed as AiRecommendationEntity[]) : [],
      updatedAt: rows[0].updated_at ?? null,
    };
  } catch (error) {
    console.warn('[OfflineDB] Lỗi lấy cached ai recommendations:', error);
    return { items: [], updatedAt: null };
  }
}

export async function clearAllLocalCache(): Promise<void> {
  await ensureOfflineSchema();
  const db = getDatabase();
  await db.execAsync(`
    DELETE FROM cached_help_requests;
    DELETE FROM cached_appointments;
    DELETE FROM cached_notifications;
    DELETE FROM cached_assignments;
    DELETE FROM cached_assignment_details;
    DELETE FROM cached_wallet_summary;
    DELETE FROM cached_wallet_transactions;
    DELETE FROM cached_skills;
    DELETE FROM cached_categories;
    DELETE FROM cached_ai_recommendations;
    DELETE FROM offline_sync_queue;
  `);
}
