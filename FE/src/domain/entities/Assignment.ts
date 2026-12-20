export type AssignmentStatus =
  | 'ASSIGNED'
  | 'SUBMITTED'
  | 'NEEDS_REVISION'
  | 'PASSED'
  | 'FAILED';

export type AssignmentType = 'PREPARATION' | 'PRACTICE' | 'ASSESSMENT';

export type GradingMode = 'TOTAL_SCORE' | 'CRITERIA_SUM';

export interface AssignmentAttachment {
  url: string;
  publicId?: string;
  name: string;
  fileType?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | string;
  fileSize?: number;
}

export interface AssignmentCriterionEntity {
  id: string;
  orderIndex: number;
  name: string;
  description?: string;
  maxScore: number;
}

export interface SubmissionCriterionScoreEntity {
  id: string;
  criterionId?: string;
  criterionName: string;
  criterionMaxScore: number;
  score: number;
  comment?: string;
}

export interface AssignmentSubmissionEntity {
  id: string;
  attemptNo: number;
  content?: string;
  submissionLink?: string;
  attachments: AssignmentAttachment[];
  submittedAt: string;
  late: boolean;
  rawScore?: number;
  score?: number;
  gradeLabel?: string;
  resultStatus?: AssignmentStatus;
  strengths?: string;
  improvements?: string;
  mentorFeedback?: string;
  gradedAt?: string;
  criterionScores: SubmissionCriterionScoreEntity[];
}

export interface AssignmentEntity {
  id: string;
  appointmentId: string;
  appointmentTitle: string;
  skillName?: string;
  categoryName?: string;
  appointmentStatus?: string;

  mentorId: string;
  mentorName: string;
  mentorAvatarUrl?: string;

  learnerId: string;
  learnerName: string;
  learnerAvatarUrl?: string;

  orderIndex: number;
  title: string;
  description: string;
  assignmentType: AssignmentType;
  required: boolean;
  gradingMode: GradingMode;
  maxScore: number;
  passingScore: number;
  maxAttempts?: number | null;
  attemptCount: number;
  dueAt?: string | null;
  allowLateSubmission: boolean;
  overdue: boolean;
  promptAttachments: AssignmentAttachment[];

  status: AssignmentStatus;
  latestRawScore?: number | null;
  latestScore?: number | null;
  latestGradeLabel?: string | null;
  latestSubmittedAt?: string | null;
  latestGradedAt?: string | null;
  createdAt?: string;
}

export interface AssignmentDetailEntity {
  assignment: AssignmentEntity;
  criteria: AssignmentCriterionEntity[];
  submissions: AssignmentSubmissionEntity[];
  viewerIsMentor: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canSubmit: boolean;
  cannotSubmitReason?: string | null;
  canGrade: boolean;
  canRegrade: boolean;
  regradeUntil?: string | null;
  canExtendDeadline: boolean;
  canGrantAttempt: boolean;
}

export interface AppointmentAssignmentsSummaryEntity {
  appointmentId: string;
  totalCount: number;
  requiredTotal: number;
  requiredPassed: number;
  gradedRequiredCount: number;
  pendingGradeCount: number;
  averageScore?: number | null;
  averageGradeLabel?: string | null;
  viewerIsMentor: boolean;
  canAssignNew: boolean;
  cannotAssignReason?: string | null;
  assignWindowEndsAt?: string | null;
  assignments: AssignmentEntity[];
}

export interface AssignmentDashboardSummaryEntity {
  learnerTodoCount: number;
  learnerWaitingCount: number;
  mentorToGradeCount: number;
  mentorActiveCount: number;
  totalActionNeeded: number;
}

export interface BaremTemplateEntity {
  categoryKey: string;
  categoryName: string;
  suggestedTitle: string;
  suggestedDescription: string;
  totalMaxScore: number;
  criteria: {
    name: string;
    description?: string;
    maxScore: number;
  }[];
}

export type AiAssignmentDifficulty = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
export type AiCopilotSource = 'GEMINI' | 'RULE_BASED' | string;

export interface AiGeneratedAssignmentEntity {
  title: string;
  description: string;
  assignmentType: AssignmentType;
  gradingMode: GradingMode;
  maxScore: number;
  passingScore: number;
  criteria: {
    name: string;
    description?: string;
    maxScore: number;
  }[];
  source: AiCopilotSource;
  model: string;
}

export interface AiSuggestedCriterionScoreEntity {
  criterionId: string;
  criterionName: string;
  criterionMaxScore: number;
  suggestedScore: number;
  comment?: string;
}

export interface AiGradeSuggestionEntity {
  suggestedRawScore: number;
  suggestedNormalizedScore: number;
  criterionSuggestions: AiSuggestedCriterionScoreEntity[];
  strengths?: string;
  improvements?: string;
  mentorFeedback: string;
  summaryNote?: string;
  source: AiCopilotSource;
  model: string;
}

export interface GradeBucketEntity {
  key: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'PASS' | 'NEEDS_WORK' | string;
  label: string;
  count: number;
  percent: number;
  color: string;
}

export interface ScoreTrendPointEntity {
  assignmentId: string;
  title: string;
  skillName: string;
  score: number;
  gradeLabel?: string | null;
  status: AssignmentStatus;
  gradedAt?: string | null;
}

export interface SkillBreakdownItemEntity {
  skillName: string;
  categoryName?: string | null;
  totalCount: number;
  gradedCount: number;
  passedCount: number;
  averageScore?: number | null;
  passRatePercent?: number | null;
  averageGradeLabel?: string | null;
}

export interface PortfolioHighlightItemEntity {
  assignmentId: string;
  title: string;
  skillName: string;
  partnerName: string;
  score: number;
  gradeLabel?: string | null;
  gradedAt?: string | null;
}

export interface AssignmentAnalyticsEntity {
  role: 'LEARNER' | 'MENTOR' | string;
  totalAssignments: number;
  requiredAssignments: number;
  gradedCount: number;
  passedCount: number;
  needsRevisionCount: number;
  failedCount: number;
  waitingGradeCount: number;
  notSubmittedCount: number;
  overdueCount: number;
  averageScore?: number | null;
  averageGradeLabel?: string | null;
  passRatePercent?: number | null;
  totalSubmissions: number;
  lateSubmissions: number;
  onTimeRatePercent?: number | null;
  bestScore?: number | null;
  latestScore?: number | null;
  scoreDelta?: number | null;
  avgGradingHours?: number | null;
  pendingGradeOver7DaysCount: number;
  gradeDistribution: GradeBucketEntity[];
  scoreTrend: ScoreTrendPointEntity[];
  skillBreakdown: SkillBreakdownItemEntity[];
  highlights: PortfolioHighlightItemEntity[];
}
