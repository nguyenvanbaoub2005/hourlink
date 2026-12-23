import api from './axiosInstance';
import type { PaginatedResponse } from './users';

export type AssignmentStatus =
  | 'ASSIGNED'
  | 'SUBMITTED'
  | 'NEEDS_REVISION'
  | 'PASSED'
  | 'FAILED';

export type AssignmentType = 'PREPARATION' | 'PRACTICE' | 'ASSESSMENT';

export type GradingMode = 'TOTAL_SCORE' | 'CRITERIA_SUM';

export interface AdminAssignmentAttachment {
  url: string;
  publicId?: string;
  name: string;
  fileType?: string;
  fileSize?: number;
}

export interface AdminAssignment {
  id: string;
  appointmentId: string | null;
  appointmentTitle: string | null;
  appointmentStatus: string | null;
  skillName: string;
  categoryName: string | null;
  mentorId: string | null;
  mentorName: string;
  mentorEmail: string;
  learnerId: string | null;
  learnerName: string;
  learnerEmail: string;
  title: string;
  assignmentType: AssignmentType;
  required: boolean;
  gradingMode: GradingMode;
  maxScore: number;
  passingScore: number;
  attemptCount: number;
  maxAttempts: number | null;
  status: AssignmentStatus;
  latestRawScore: number | null;
  latestScore: number | null;
  latestGradeLabel: string | null;
  dueAt: string | null;
  overdue: boolean;
  latestSubmittedAt: string | null;
  latestGradedAt: string | null;
  createdAt: string;
}

export interface AdminAssignmentCriterion {
  id: string;
  orderIndex: number;
  name: string;
  description: string | null;
  maxScore: number;
}

export interface AdminAssignmentCriterionScore {
  id: string;
  criterionName: string;
  criterionMaxScore: number;
  score: number;
  comment: string | null;
}

export interface AdminAssignmentSubmission {
  id: string;
  attemptNo: number;
  content: string | null;
  submissionLink: string | null;
  attachments: AdminAssignmentAttachment[];
  submittedAt: string;
  late: boolean;
  rawScore: number | null;
  score: number | null;
  gradeLabel: string | null;
  resultStatus: AssignmentStatus | null;
  strengths: string | null;
  improvements: string | null;
  mentorFeedback: string | null;
  gradedAt: string | null;
  criterionScores: AdminAssignmentCriterionScore[];
}

export interface AdminAssignmentDetail {
  summary: AdminAssignment;
  description: string;
  allowLateSubmission: boolean;
  promptAttachments: AdminAssignmentAttachment[];
  criteria: AdminAssignmentCriterion[];
  submissions: AdminAssignmentSubmission[];
}

export interface GradeDistributionItem {
  key: string;
  label: string;
  count: number;
  percent: number;
  color: string;
}

export interface PendingAlertItem {
  id: string;
  title: string;
  skillName: string;
  mentorName: string;
  mentorEmail: string;
  learnerName: string;
  submittedAt: string;
  waitingDays: number;
}

export interface AdminAssignmentOverview {
  totalAssignments: number;
  requiredAssignments: number;
  gradedCount: number;
  passedCount: number;
  needsRevisionCount: number;
  failedCount: number;
  waitingGradeCount: number;
  notSubmittedCount: number;
  overdueCount: number;
  pendingGradeOver7DaysCount: number;
  averageScore: number | null;
  passRatePercent: number | null;
  failOrRevisionRatePercent: number | null;
  overdueRatePercent: number | null;
  onTimeRatePercent: number | null;
  avgGradingHours: number | null;
  gradeDistribution: GradeDistributionItem[];
  pendingOver7Days: PendingAlertItem[];
  generatedAt: string;
}

export interface AdminAssignmentFilters {
  page: number;
  size: number;
  search?: string;
  status?: AssignmentStatus | '';
  type?: AssignmentType | '';
  overdueOnly?: boolean;
  pendingOver7DaysOnly?: boolean;
}

export const assignmentsApi = {
  getOverview: async () => {
    const response = await api.get<AdminAssignmentOverview>('/admin/assignments/overview');
    return response.data;
  },

  getAssignments: async (filters: AdminAssignmentFilters) => {
    const response = await api.get<PaginatedResponse<AdminAssignment>>('/admin/assignments', {
      params: {
        page: filters.page,
        size: filters.size,
        search: filters.search?.trim() || undefined,
        status: filters.status || undefined,
        type: filters.type || undefined,
        overdueOnly: filters.overdueOnly ? true : undefined,
        pendingOver7DaysOnly: filters.pendingOver7DaysOnly ? true : undefined,
      },
    });
    return response.data;
  },

  getDetail: async (id: string) => {
    const response = await api.get<AdminAssignmentDetail>(`/admin/assignments/${id}`);
    return response.data;
  },
};
