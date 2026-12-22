export type LeaderboardType = 'MENTOR' | 'LEARNER' | 'VOLUNTEER';

export function formatStreakHeadline(weeks: number, activeThisWeek: boolean): string {
  const safeWeeks = Math.max(0, Math.floor(Number.isFinite(weeks) ? weeks : 0));
  if (safeWeeks === 0) {
    return 'Bắt đầu chuỗi tuần mới';
  }
  return activeThisWeek
    ? `${safeWeeks} tuần liên tiếp`
    : `${safeWeeks} tuần · Giữ chuỗi tuần này`;
}

export function formatRewardTc(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0 TC';
  const rounded = Math.round(amount * 100) / 100;
  return `+${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toString()} TC`;
}

export function getQuestVisual(code: string): {
  icon: 'calendar-outline' | 'document-text-outline' | 'leaf-outline' | 'checkmark-circle-outline';
  color: string;
  lightBg: string;
  darkBg: string;
} {
  switch (code) {
    case 'COMPLETE_SESSION':
      return {
        icon: 'calendar-outline',
        color: '#0284C7',
        lightBg: '#E0F2FE',
        darkBg: 'rgba(2, 132, 199, 0.22)',
      };
    case 'SUBMIT_ASSIGNMENT_ON_TIME':
      return {
        icon: 'document-text-outline',
        color: '#2563EB',
        lightBg: '#DBEAFE',
        darkBg: 'rgba(37, 99, 235, 0.22)',
      };
    case 'JOIN_COMMUNITY_ACTIVITY':
      return {
        icon: 'leaf-outline',
        color: '#059669',
        lightBg: '#D1FAE5',
        darkBg: 'rgba(5, 150, 105, 0.22)',
      };
    default:
      return {
        icon: 'checkmark-circle-outline',
        color: '#0D9488',
        lightBg: '#CCFBF1',
        darkBg: 'rgba(13, 148, 136, 0.22)',
      };
  }
}

export function getLeaderboardTabMeta(type: LeaderboardType): {
  label: string;
  icon: 'school-outline' | 'book-outline' | 'leaf-outline';
} {
  switch (type) {
    case 'MENTOR':
      return { label: 'Mentor', icon: 'school-outline' };
    case 'LEARNER':
      return { label: 'Học viên', icon: 'book-outline' };
    case 'VOLUNTEER':
      return { label: 'Tình nguyện', icon: 'leaf-outline' };
  }
}

export function getRankBadgeStyle(rank: number): {
  bg: string;
  text: string;
  border: string;
} {
  if (rank === 1) {
    return { bg: '#FEF3C7', text: '#B45309', border: '#F59E0B' };
  }
  if (rank === 2) {
    return { bg: '#E2E8F0', text: '#334155', border: '#94A3B8' };
  }
  if (rank === 3) {
    return { bg: '#FFEDD5', text: '#9A3412', border: '#FB923C' };
  }
  return { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' };
}
