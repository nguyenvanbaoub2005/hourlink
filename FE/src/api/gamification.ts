import api from './axiosInstance';
import type { ApiResponse } from '@types';

export type LeaderboardType = 'MENTOR' | 'LEARNER' | 'VOLUNTEER';
export type LeaderboardPeriod = 'WEEK' | 'MONTH' | 'ALL';

export interface WeeklyQuestItem {
  code: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardTc: number;
  completed: boolean;
  claimed: boolean;
  actionRoute: string;
}

export interface GamificationSummary {
  periodKey: string;
  weekStartDate: string;
  weekEndDate: string;
  currentStreakWeeks: number;
  longestStreakWeeks: number;
  activeThisWeek: boolean;
  activeWeeksCount: number;
  completedQuestsCount: number;
  earnedQuestTcThisWeek: number;
  maxQuestTcThisWeek: number;
  quests: WeeklyQuestItem[];
}

export interface ClaimQuestResponse {
  questCode: string;
  periodKey: string;
  rewardTc: number;
  newlyClaimed: boolean;
  newWalletBalance: number;
  summary: GamificationSummary;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  region?: string | null;
  reputationScore: number;
  primaryCount: number;
  secondaryMetric: number;
  metricLabel: string;
  secondaryLabel: string;
  currentUser: boolean;
}

export interface LeaderboardResponse {
  type: LeaderboardType;
  period: LeaderboardPeriod;
  periodLabel: string;
  entries: LeaderboardEntry[];
  currentUserEntry?: LeaderboardEntry | null;
}

export const GamificationApi = {
  getSummary: () =>
    api.get<ApiResponse<GamificationSummary>>('/gamification/summary'),

  claimQuest: (questCode: string) =>
    api.post<ApiResponse<ClaimQuestResponse>>(`/gamification/quests/${encodeURIComponent(questCode)}/claim`),

  getLeaderboard: (type: LeaderboardType, period: LeaderboardPeriod) =>
    api.get<ApiResponse<LeaderboardResponse>>('/gamification/leaderboard', {
      params: { type, period },
    }),
};

export default GamificationApi;
