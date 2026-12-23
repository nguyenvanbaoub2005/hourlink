import type {
  AssignmentDashboardSummaryEntity,
  AssignmentStatus,
} from '@domain/entities/Assignment';
import type { WalletTransaction } from '@types';
import { isNetworkError } from '../offline/queuePolicy';

export type AssignmentCacheRole = 'LEARNER' | 'MENTOR';

export interface CachedListResult<T> {
  items: T[];
  updatedAt: number | null;
}

export interface CachedItemResult<T> {
  data: T | null;
  updatedAt: number | null;
}

export const MAX_CACHED_WALLET_TRANSACTIONS = 50;
export const MAX_CACHED_ASSIGNMENTS_PER_ROLE = 100;
export const MAX_CACHED_ASSIGNMENT_DETAILS = 40;
export const MAX_CACHED_SKILLS = 200;
export const MAX_CACHED_AI_RECOMMENDATIONS = 30;

/**
 * Tạo khóa lưu duy nhất cho từng bài tập theo vai trò (`LEARNER` / `MENTOR`)
 * để khi chuyển tab ngoại tuyến không bị lẫn danh sách.
 */
export function makeAssignmentCacheKey(
  role: AssignmentCacheRole,
  assignmentId: string
): string {
  return `${role}:${assignmentId}`;
}

/**
 * Chuyển chuỗi ISO hoặc số epoch về milliseconds (trả về 0 nếu không hợp lệ).
 */
export function parseTimestampMs(value?: string | number | null): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Gộp và khử trùng lặp lịch sử giao dịch ví theo `id` (ưu tiên bản ghi mới đến),
 * sắp xếp mới nhất trước và giới hạn tối đa `limit` giao dịch (mặc định 50).
 */
export function mergeWalletTransactionsForCache(
  existing: ReadonlyArray<WalletTransaction>,
  incoming: ReadonlyArray<WalletTransaction>,
  limit = MAX_CACHED_WALLET_TRANSACTIONS
): WalletTransaction[] {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (safeLimit === 0) return [];

  const map = new Map<string, WalletTransaction>();
  for (const tx of existing) {
    if (tx?.id) map.set(String(tx.id), tx);
  }
  for (const tx of incoming) {
    if (tx?.id) map.set(String(tx.id), tx);
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const diff = parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
      if (diff !== 0) return diff;
      return String(b.id).localeCompare(String(a.id));
    })
    .slice(0, safeLimit);
}

/**
 * Tính lại số đếm badge trên màn Bài tập từ danh sách đã lưu ngoại tuyến.
 */
export function deriveOfflineDashboardSummary(
  learnerItems: ReadonlyArray<{ status: AssignmentStatus }>,
  mentorItems: ReadonlyArray<{ status: AssignmentStatus }>
): AssignmentDashboardSummaryEntity {
  let learnerTodoCount = 0;
  let learnerWaitingCount = 0;
  for (const item of learnerItems) {
    if (item.status === 'ASSIGNED' || item.status === 'NEEDS_REVISION') {
      learnerTodoCount += 1;
    } else if (item.status === 'SUBMITTED') {
      learnerWaitingCount += 1;
    }
  }

  let mentorToGradeCount = 0;
  let mentorActiveCount = 0;
  for (const item of mentorItems) {
    if (item.status === 'SUBMITTED') {
      mentorToGradeCount += 1;
    } else if (item.status === 'ASSIGNED' || item.status === 'NEEDS_REVISION') {
      mentorActiveCount += 1;
    }
  }

  return {
    learnerTodoCount,
    learnerWaitingCount,
    mentorToGradeCount,
    mentorActiveCount,
    totalActionNeeded: learnerTodoCount + mentorToGradeCount,
  };
}

/**
 * Định dạng mốc thời gian cập nhật cache theo giờ địa phương trên thiết bị.
 */
export function formatCacheUpdatedAtVi(
  updatedAt?: number | null,
  now: Date = new Date()
): string {
  if (!updatedAt || !Number.isFinite(updatedAt) || updatedAt <= 0) {
    return 'Đã lưu trên thiết bị';
  }
  const dt = new Date(updatedAt);
  if (Number.isNaN(dt.getTime())) {
    return 'Đã lưu trên thiết bị';
  }

  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const mo = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();

  const isSameDay =
    dt.getFullYear() === now.getFullYear() &&
    dt.getMonth() === now.getMonth() &&
    dt.getDate() === now.getDate();

  if (isSameDay) {
    return `Cập nhật lúc ${hh}:${mm}`;
  }
  if (dt.getFullYear() === now.getFullYear()) {
    return `Cập nhật ${dd}/${mo} · ${hh}:${mm}`;
  }
  return `Cập nhật ${dd}/${mo}/${yyyy} · ${hh}:${mm}`;
}

/**
 * Xác định khi nào nên chuyển sang dữ liệu cache ngoại tuyến thay vì báo lỗi.
 * Lỗi 4xx/5xx từ máy chủ khi đang có mạng vẫn giữ nguyên hành vi báo lỗi.
 */
export function shouldFallbackToOfflineCache(
  error: unknown,
  isOffline: boolean
): boolean {
  if (isOffline) return true;
  return isNetworkError(error);
}

const UPCOMING_APPOINTMENT_STATUSES = new Set([
  'PENDING',
  'CONFIRMED',
  'UPCOMING',
  'RESCHEDULED',
  'IN_PROGRESS',
]);

function parseAppointmentSortKey(item: {
  appointmentDate?: string;
  startTime?: string;
}): number {
  const datePart = (item.appointmentDate || '').trim();
  const timePart = (item.startTime || '').trim().slice(0, 8);
  if (!datePart) return 0;
  const isoCandidate = timePart ? `${datePart}T${timePart.length === 5 ? `${timePart}:00` : timePart}` : `${datePart}T00:00:00`;
  const parsed = Date.parse(isoCandidate);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Chọn tối đa `limit` lịch hẹn sắp tới/đang mở từ cache SQLite cho Trang chủ:
 * - Loại bỏ lịch sử (COMPLETED, CANCELLED, DISPUTED) để không bị hiển thị nhầm lịch cũ
 * - Khử trùng lặp theo `id`
 * - Sắp xếp tăng dần theo ngày/giờ (sớm nhất trước)
 */
export function selectUpcomingAppointmentsForHome<
  T extends { id?: string; status?: string; appointmentDate?: string; startTime?: string }
>(items: ReadonlyArray<T>, limit = 1): T[] {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (safeLimit === 0 || !Array.isArray(items) || items.length === 0) return [];

  const map = new Map<string, T>();
  for (const item of items) {
    if (!item?.id) continue;
    const status = String(item.status || '').toUpperCase();
    if (!UPCOMING_APPOINTMENT_STATUSES.has(status)) continue;
    map.set(String(item.id), item);
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const ka = parseAppointmentSortKey(a);
      const kb = parseAppointmentSortKey(b);
      if (ka === 0 && kb === 0) return 0;
      if (ka === 0) return 1;
      if (kb === 0) return -1;
      return ka - kb;
    })
    .slice(0, safeLimit);
}

/**
 * Lọc danh sách yêu cầu hỗ trợ đang hoạt động từ cache (loại DELETED, khử trùng lặp).
 */
export function filterActiveHelpRequestsForHome<
  T extends { id?: string; status?: string }
>(items: ReadonlyArray<T>): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const map = new Map<string, T>();
  for (const item of items) {
    if (!item?.id) continue;
    if (String(item.status || '').toUpperCase() === 'DELETED') continue;
    map.set(String(item.id), item);
  }
  return Array.from(map.values());
}
