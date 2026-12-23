/// <reference types="jest" />
import {
  formatRewardTc,
  formatStreakHeadline,
  getLeaderboardTabMeta,
  getQuestVisual,
  getRankBadgeStyle,
} from '../gamification';

describe('gamification helpers', () => {
  it('formatStreakHeadline handles zero, active, and grace-period streaks', () => {
    expect(formatStreakHeadline(0, false)).toBe('Bắt đầu chuỗi tuần mới');
    expect(formatStreakHeadline(3, true)).toBe('3 tuần liên tiếp');
    expect(formatStreakHeadline(2, false)).toBe('2 tuần · Giữ chuỗi tuần này');
  });

  it('formatRewardTc formats fractional and whole TC rewards', () => {
    expect(formatRewardTc(0.5)).toBe('+0.5 TC');
    expect(formatRewardTc(1)).toBe('+1 TC');
    expect(formatRewardTc(0)).toBe('0 TC');
  });

  it('getQuestVisual returns distinct icons and safe fallback', () => {
    expect(getQuestVisual('COMPLETE_SESSION').icon).toBe('calendar-outline');
    expect(getQuestVisual('SUBMIT_ASSIGNMENT_ON_TIME').icon).toBe('document-text-outline');
    expect(getQuestVisual('JOIN_COMMUNITY_ACTIVITY').icon).toBe('leaf-outline');
    expect(getQuestVisual('OTHER').icon).toBe('checkmark-circle-outline');
  });

  it('getLeaderboardTabMeta and getRankBadgeStyle cover all tabs and podium ranks', () => {
    expect(getLeaderboardTabMeta('MENTOR').label).toBe('Mentor');
    expect(getLeaderboardTabMeta('LEARNER').label).toBe('Học viên');
    expect(getLeaderboardTabMeta('VOLUNTEER').label).toBe('Tình nguyện');

    expect(getRankBadgeStyle(1).border).toBe('#F59E0B');
    expect(getRankBadgeStyle(2).border).toBe('#94A3B8');
    expect(getRankBadgeStyle(3).border).toBe('#FB923C');
    expect(getRankBadgeStyle(4).border).toBe('#CBD5E1');
  });
});
