import type { AssignmentStatus } from '../domain/entities/Assignment';

/**
 * Định dạng tỷ lệ phần trăm tiếng Việt gọn gàng (VD: 80 -> "80%", 66.7 -> "66.7%").
 */
export function formatPercentVi(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

/**
 * Định dạng thời gian phản hồi chấm bài trung bình của mentor (giờ / phút / ngày).
 */
export function formatHoursVi(hours?: number | null): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours < 0) {
    return '—';
  }
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins} phút`;
  }
  if (hours < 48) {
    const rounded = Math.round(hours * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} giờ`;
  }
  const days = Math.round((hours / 24) * 10) / 10;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} ngày`;
}

/**
 * Tính chiều cao cột biểu đồ (%) trên thang điểm 0..10 với ngưỡng tối thiểu dễ quan sát.
 */
export function computeBarHeightPercent(score?: number | null, minPercent = 8): number {
  if (score === null || score === undefined || !Number.isFinite(score)) return 0;
  const clamped = Math.max(0, Math.min(10, score));
  if (clamped === 0) return minPercent;
  return Math.max(minPercent, Math.round(clamped * 10));
}

export interface ScoreDeltaMeta {
  text: string;
  direction: 'up' | 'down' | 'flat' | 'none';
  color: string;
  bgLight: string;
  bgDark: string;
}

/**
 * Chuyển đổi chênh lệch điểm giữa 2 lần chấm gần nhất thành nhãn trực quan.
 */
export function computeDeltaMeta(delta?: number | null): ScoreDeltaMeta {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return {
      text: '',
      direction: 'none',
      color: '#64748B',
      bgLight: '#F1F5F9',
      bgDark: 'rgba(148,163,184,0.16)',
    };
  }
  const rounded = Math.round(delta * 100) / 100;
  if (rounded > 0) {
    return {
      text: `+${rounded} so với bài trước`,
      direction: 'up',
      color: '#059669',
      bgLight: '#D1FAE5',
      bgDark: 'rgba(16,185,129,0.2)',
    };
  }
  if (rounded < 0) {
    return {
      text: `${rounded} so với bài trước`,
      direction: 'down',
      color: '#DC2626',
      bgLight: '#FEE2E2',
      bgDark: 'rgba(239,68,68,0.2)',
    };
  }
  return {
    text: 'Giữ vững phong độ',
    direction: 'flat',
    color: '#2563EB',
    bgLight: '#DBEAFE',
    bgDark: 'rgba(59,130,246,0.2)',
  };
}

/**
 * Màu sắc cột biểu đồ điểm theo kết quả bài tập / thang điểm 10.
 */
export function getTrendBarColor(score: number, status?: AssignmentStatus): string {
  if (status === 'FAILED') return '#DC2626';
  if (status === 'NEEDS_REVISION') return '#D97706';
  if (score >= 9) return '#059669';
  if (score >= 8) return '#16A34A';
  if (score >= 6.5) return '#2563EB';
  if (score >= 5) return '#0284C7';
  return '#D97706';
}

/**
 * Tính tỷ lệ hoàn thành (%) của một kỹ năng (đảm bảo an toàn 0..100).
 */
export function getSkillProgressPercent(passedCount: number, totalCount: number): number {
  if (!Number.isFinite(passedCount) || !Number.isFinite(totalCount) || totalCount <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((passedCount / totalCount) * 100)));
}

/**
 * Định dạng ngày ngắn dd/MM cho trục hoành biểu đồ và danh sách portfolio.
 */
export function formatShortDateVi(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

/**
 * Rút gọn tiêu đề bài tập để không tràn cột/thẻ trên màn hình nhỏ.
 */
export function truncateLabel(text: string, maxLen = 18): string {
  const clean = (text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trim()}…`;
}
