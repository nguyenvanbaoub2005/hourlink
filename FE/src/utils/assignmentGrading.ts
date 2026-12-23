import type { AssignmentStatus, AssignmentType } from '@domain/entities/Assignment';

/**
 * Chuẩn hóa chuỗi điểm nhập từ bàn phím điện thoại (chấp nhận cả dấu `,` tiếng Việt và `.`).
 * Trả về `null` nếu rỗng, không phải số hợp lệ, hoặc có nhiều hơn 2 chữ số thập phân.
 */
export function parseDecimalInput(raw: string): number | null {
  if (!raw || !raw.trim()) return null;
  const normalized = raw.trim().replace(/,/g, '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  return roundTwo(num);
}

/**
 * Làm tròn HALF_UP đến tối đa 2 chữ số thập phân (khớp BigDecimal BE).
 */
export function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Hiển thị điểm gọn gàng (VD: 8 -> "8", 8.5 -> "8.5", 7.75 -> "7.75").
 */
export function formatScore(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = roundTwo(value);
  return String(rounded);
}

/**
 * Quy đổi điểm gốc trên thang `maxScore` bất kỳ về thang 10 chuẩn.
 */
export function normalizeToTen(rawScore: number, maxScore: number): number {
  if (!Number.isFinite(rawScore) || !Number.isFinite(maxScore) || maxScore <= 0) {
    return 0;
  }
  const normalized = roundTwo((rawScore * 10) / maxScore);
  return Math.max(0, Math.min(10, normalized));
}

/**
 * Cộng tổng các mục barem với độ chính xác 2 chữ số thập phân (tránh sai số float).
 */
export function sumBaremScores(values: number[]): number {
  const cents = values.reduce((acc, v) => acc + Math.round((Number.isFinite(v) ? v : 0) * 100), 0);
  return cents / 100;
}

/**
 * Chia đều 10.00 điểm cho `count` mục (2..6), đảm bảo tổng chính xác tuyệt đối = 10.00
 * và tối đa 2 chữ số thập phân.
 */
export function balanceBaremToTen(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [10];
  // Ưu tiên bội 0.5 nếu chia đẹp (VD: 2 -> [5,5], 3 -> [4,3,3], 4 -> [2.5,2.5,2.5,2.5], 5 -> [2,2,2,2,2])
  const presets: Record<number, number[]> = {
    2: [5, 5],
    3: [4, 3, 3],
    4: [2.5, 2.5, 2.5, 2.5],
    5: [2, 2, 2, 2, 2],
    6: [2, 2, 1.5, 1.5, 1.5, 1.5],
  };
  if (presets[count]) return [...presets[count]];

  const totalCents = 1000;
  const base = Math.floor(totalCents / count);
  let remainder = totalCents - base * count;
  return Array.from({ length: count }, () => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder--;
    return (base + extra) / 100;
  });
}

export interface GradeMeta {
  label: string;
  passed: boolean;
  color: string;
  bg: string;
  darkBg: string;
}

/**
 * Xếp loại chuẩn thang 10 Việt Nam kết hợp ngưỡng đạt tùy chỉnh của từng bài tập.
 */
export function getGradeMeta(
  normalizedScore: number,
  passingScore = 5,
  isFailedNoAttempts = false
): GradeMeta {
  if (normalizedScore < passingScore) {
    return isFailedNoAttempts
      ? { label: 'Chưa đạt', passed: false, color: '#DC2626', bg: '#FEE2E2', darkBg: 'rgba(220,38,38,0.2)' }
      : { label: 'Cần làm lại', passed: false, color: '#D97706', bg: '#FEF3C7', darkBg: 'rgba(217,119,6,0.2)' };
  }
  if (normalizedScore >= 9) {
    return { label: 'Xuất sắc', passed: true, color: '#059669', bg: '#D1FAE5', darkBg: 'rgba(5,150,105,0.22)' };
  }
  if (normalizedScore >= 8) {
    return { label: 'Giỏi', passed: true, color: '#16A34A', bg: '#DCFCE7', darkBg: 'rgba(22,163,74,0.22)' };
  }
  if (normalizedScore >= 6.5) {
    return { label: 'Khá', passed: true, color: '#2563EB', bg: '#DBEAFE', darkBg: 'rgba(37,99,235,0.22)' };
  }
  return { label: 'Đạt', passed: true, color: '#0284C7', bg: '#E0F2FE', darkBg: 'rgba(2,132,199,0.22)' };
}

export const ASSIGNMENT_STATUS_META: Record<
  AssignmentStatus,
  { label: string; color: string; bg: string; darkBg: string; icon: string }
> = {
  ASSIGNED: {
    label: 'Chưa nộp',
    color: '#2563EB',
    bg: '#DBEAFE',
    darkBg: 'rgba(37,99,235,0.22)',
    icon: 'document-text-outline',
  },
  SUBMITTED: {
    label: 'Chờ chấm',
    color: '#7C3AED',
    bg: '#EDE9FE',
    darkBg: 'rgba(124,58,237,0.22)',
    icon: 'hourglass-outline',
  },
  NEEDS_REVISION: {
    label: 'Cần làm lại',
    color: '#D97706',
    bg: '#FEF3C7',
    darkBg: 'rgba(217,119,6,0.22)',
    icon: 'refresh-circle-outline',
  },
  PASSED: {
    label: 'Đã đạt',
    color: '#059669',
    bg: '#D1FAE5',
    darkBg: 'rgba(5,150,105,0.22)',
    icon: 'checkmark-circle-outline',
  },
  FAILED: {
    label: 'Chưa đạt',
    color: '#DC2626',
    bg: '#FEE2E2',
    darkBg: 'rgba(220,38,38,0.22)',
    icon: 'close-circle-outline',
  },
};

export const ASSIGNMENT_TYPE_LABEL: Record<AssignmentType, string> = {
  PREPARATION: 'Chuẩn bị',
  PRACTICE: 'Thực hành',
  ASSESSMENT: 'Kiểm tra',
};

export function formatDeadlineVi(iso?: string | null): { text: string; isOverdue: boolean; isSoon: boolean } {
  if (!iso) return { text: 'Không giới hạn hạn nộp', isOverdue: false, isSoon: false };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { text: iso, isOverdue: false, isSoon: false };

  const diffMs = date.getTime() - Date.now();
  const formatted = date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (diffMs < 0) {
    const overdueHours = Math.floor(Math.abs(diffMs) / 3600000);
    const suffix = overdueHours >= 24
      ? `Quá hạn ${Math.floor(overdueHours / 24)} ngày`
      : overdueHours >= 1
        ? `Quá hạn ${overdueHours} giờ`
        : 'Vừa quá hạn';
    return { text: `${formatted} (${suffix})`, isOverdue: true, isSoon: false };
  }

  const remainHours = Math.floor(diffMs / 3600000);
  if (remainHours < 24) {
    const suffix = remainHours >= 1 ? `còn ${remainHours} giờ` : 'sắp hết hạn';
    return { text: `${formatted} (${suffix})`, isOverdue: false, isSoon: true };
  }
  return { text: formatted, isOverdue: false, isSoon: false };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Tệp đính kèm & Xem trước trong app ─────────────────────────────────────

export const MAX_ASSIGNMENT_FILES = 10;
export const MAX_IMAGE_DOC_BYTES = 10 * 1024 * 1024; // 10MB (khớp Cloudinary Free image/raw)
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50MB cho Video & Âm thanh

export type AttachmentKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'PDF' | 'OFFICE' | 'ARCHIVE' | 'DOCUMENT';

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'm4v']);
const AUDIO_EXTS = new Set(['mp3', 'm4a', 'wav', 'aac']);
const OFFICE_EXTS = new Set(['doc', 'docx', 'ppt', 'pptx']);

export function getFileExtension(nameOrUrl?: string | null): string {
  if (!nameOrUrl) return '';
  const withoutQuery = nameOrUrl.split('?')[0].split('#')[0];
  const lastSegment = withoutQuery.split('/').pop() || withoutQuery;
  const dot = lastSegment.lastIndexOf('.');
  if (dot < 0 || dot === lastSegment.length - 1) return '';
  return lastSegment.slice(dot + 1).toLowerCase();
}

export function resolveAttachmentKind(att: {
  fileType?: string;
  name?: string;
  url?: string;
}): AttachmentKind {
  const ft = (att.fileType || '').toUpperCase();
  const ext = getFileExtension(att.name) || getFileExtension(att.url);

  if (ft === 'IMAGE' || IMAGE_EXTS.has(ext)) return 'IMAGE';
  if (ft === 'AUDIO' || AUDIO_EXTS.has(ext)) return 'AUDIO';
  if (ft === 'VIDEO' || VIDEO_EXTS.has(ext)) return 'VIDEO';
  if (ext === 'pdf') return 'PDF';
  if (OFFICE_EXTS.has(ext)) return 'OFFICE';
  if (ext === 'zip') return 'ARCHIVE';
  return 'DOCUMENT';
}

/**
 * Xây dựng URL xem tài liệu trong app:
 * - iOS WKWebView hiển thị trực tiếp PDF/DOC/DOCX/PPT/PPTX mượt không cần trung gian.
 * - Web hiển thị trực tiếp PDF trong iframe trình duyệt, còn Office bọc qua Google Docs Viewer.
 * - Android WebView không tự render PDF/Office trực tiếp nên bọc qua Google Docs Viewer.
 */
export function buildInAppDocumentPreviewUrl(
  url: string,
  platformOS: string,
  fileName?: string
): string {
  if (platformOS === 'ios') {
    return url;
  }
  if (platformOS === 'web') {
    const ext = getFileExtension(fileName) || getFileExtension(url);
    if (ext === 'pdf') {
      return url;
    }
  }
  return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`;
}

/**
 * Kiểm tra định dạng và dung lượng tệp trước khi upload để phản hồi tức thì cho người dùng.
 * Trả về chuỗi lỗi tiếng Việt nếu vi phạm, hoặc `null` nếu hợp lệ.
 */
export function validateAttachmentBeforeUpload(params: {
  name?: string;
  mimeType?: string;
  size?: number;
}): string | null {
  const name = params.name || 'tệp';
  const mime = (params.mimeType || '').split(';')[0].trim().toLowerCase();
  const ext = getFileExtension(params.name);

  const isAudio =
    mime.startsWith('audio/') ||
    AUDIO_EXTS.has(ext);
  const isVideo =
    !isAudio && (mime.startsWith('video/') || VIDEO_EXTS.has(ext));
  const isImage =
    mime.startsWith('image/') || IMAGE_EXTS.has(ext);
  const isAllowedDoc =
    ext === 'pdf' ||
    OFFICE_EXTS.has(ext) ||
    ext === 'zip' ||
    mime === 'application/pdf' ||
    mime === 'application/msword' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mime === 'application/vnd.ms-powerpoint' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    mime === 'application/zip' ||
    mime === 'application/x-zip-compressed';

  if (!isImage && !isVideo && !isAudio && !isAllowedDoc) {
    return `Định dạng tệp "${name}" chưa được hỗ trợ. Chấp nhận ảnh, PDF, Word, PPT, ZIP, video (MP4/MOV) và âm thanh (MP3/M4A/WAV).`;
  }

  if (params.size && params.size > 0) {
    if (isVideo || isAudio) {
      if (params.size > MAX_MEDIA_BYTES) {
        return `Tệp "${name}" (${formatFileSize(params.size)}) vượt quá giới hạn 50MB. Với video dài hơn, vui lòng dán link YouTube hoặc Google Drive.`;
      }
    } else if (params.size > MAX_IMAGE_DOC_BYTES) {
      return `Tệp "${name}" (${formatFileSize(params.size)}) vượt quá giới hạn 10MB cho ảnh/tài liệu.`;
    }
  }
  return null;
}

// ─── Lọc & đếm bài tập theo tab trạng thái (khớp BE resolveTabStatuses) ─────

export type AssignmentRoleTab = 'LEARNER' | 'MENTOR';

export function matchesAssignmentTab(
  status: AssignmentStatus,
  role: AssignmentRoleTab,
  tab: string
): boolean {
  const normalized = (tab || 'ALL').trim().toUpperCase();
  if (!normalized || normalized === 'ALL') return true;

  if (role === 'MENTOR') {
    if (normalized === 'TO_GRADE') return status === 'SUBMITTED';
    if (normalized === 'ACTIVE') return status === 'ASSIGNED' || status === 'NEEDS_REVISION';
    if (normalized === 'DONE') return status === 'PASSED' || status === 'FAILED';
  } else {
    if (normalized === 'TODO') return status === 'ASSIGNED' || status === 'NEEDS_REVISION';
    if (normalized === 'WAITING') return status === 'SUBMITTED';
    if (normalized === 'DONE') return status === 'PASSED' || status === 'FAILED';
  }
  return status === normalized;
}

export function countAssignmentsByTab(
  items: ReadonlyArray<{ status: AssignmentStatus }>,
  role: AssignmentRoleTab
): Record<string, number> {
  const tabIds =
    role === 'MENTOR'
      ? ['TO_GRADE', 'ACTIVE', 'DONE', 'ALL']
      : ['TODO', 'WAITING', 'DONE', 'ALL'];

  const counts: Record<string, number> = {};
  for (const id of tabIds) {
    counts[id] = 0;
  }
  for (const item of items) {
    for (const id of tabIds) {
      if (matchesAssignmentTab(item.status, role, id)) {
        counts[id] += 1;
      }
    }
  }
  return counts;
}
