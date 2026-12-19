/**
 * Bản Web cho Offline DB — sử dụng localStorage thật của trình duyệt
 * thay cho expo-sqlite (yêu cầu WASM + COOP/COEP headers không có mặc định trên Expo Web).
 * Trên iOS/Android, Metro tự dùng `database.ts` (SQLite native).
 */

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

export async function clearAllLocalCache(): Promise<void> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
