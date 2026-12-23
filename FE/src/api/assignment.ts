import { Platform } from 'react-native';
import api from './axiosInstance';
import type { ApiResponse } from '@types';
import type {
  AiAssignmentDifficulty,
  AiGeneratedAssignmentEntity,
  AiGradeSuggestionEntity,
  AppointmentAssignmentsSummaryEntity,
  AssignmentAnalyticsEntity,
  AssignmentAttachment,
  AssignmentDashboardSummaryEntity,
  AssignmentDetailEntity,
  AssignmentEntity,
  AssignmentType,
  BaremTemplateEntity,
  GradingMode,
} from '@domain/entities/Assignment';

export interface AiGenerateAssignmentPayload {
  appointmentId?: string;
  skillTitle?: string;
  categoryName?: string;
  assignmentType?: AssignmentType;
  difficulty?: AiAssignmentDifficulty;
  focusNotes?: string;
  includeBarem?: boolean;
}

export interface CreateAssignmentPayload {
  title: string;
  description: string;
  assignmentType?: AssignmentType;
  required?: boolean;
  gradingMode?: GradingMode;
  maxScore?: number;
  passingScore?: number;
  maxAttempts?: number | null;
  unlimitedAttempts?: boolean;
  dueAt?: string | null;
  allowLateSubmission?: boolean;
  promptAttachments?: AssignmentAttachment[];
  criteria?: {
    name: string;
    description?: string;
    maxScore: number;
  }[];
}

export interface UpdateDeadlinePayload {
  dueAt?: string | null;
  allowLateSubmission?: boolean;
}

export interface SubmitAssignmentPayload {
  content?: string;
  submissionLink?: string;
  attachments?: AssignmentAttachment[];
}

export interface GradeSubmissionPayload {
  rawScore?: number;
  criterionScores?: {
    criterionId: string;
    score: number;
    comment?: string;
  }[];
  strengths?: string;
  improvements?: string;
  mentorFeedback?: string;
}

const AssignmentApi = {
  getTemplates: (categoryName?: string, skillTitle?: string) =>
    api.get<ApiResponse<BaremTemplateEntity[]>>('/assignments/templates', {
      params: { categoryName, skillTitle },
    }),

  createAssignment: (appointmentId: string, data: CreateAssignmentPayload) =>
    api.post<ApiResponse<AssignmentDetailEntity>>(`/assignments/appointment/${appointmentId}`, data),

  getByAppointment: (appointmentId: string) =>
    api.get<ApiResponse<AppointmentAssignmentsSummaryEntity>>(`/assignments/appointment/${appointmentId}`),

  uploadAttachment: (appointmentId: string, formData: FormData) =>
    api.post<ApiResponse<AssignmentAttachment>>(
      `/assignments/appointment/${appointmentId}/attachments`,
      formData,
      {
        // Trên Web để trình duyệt tự gắn Content-Type kèm multipart boundary; trên native giữ multipart/form-data
        headers: Platform.OS === 'web' ? undefined : { 'Content-Type': 'multipart/form-data' },
        // Video/âm thanh tới 50MB qua mạng di động cần timeout rộng hơn mức 15s mặc định
        timeout: 180000,
      }
    ),

  getMyAssignments: (role: 'LEARNER' | 'MENTOR' = 'LEARNER', tab: string = 'ALL') =>
    api.get<ApiResponse<AssignmentEntity[]>>('/assignments/my', {
      params: { role, tab },
    }),

  getDashboardSummary: () =>
    api.get<ApiResponse<AssignmentDashboardSummaryEntity>>('/assignments/my/summary'),

  getMyAnalytics: (role: 'LEARNER' | 'MENTOR' = 'LEARNER') =>
    api.get<ApiResponse<AssignmentAnalyticsEntity>>('/assignments/my/analytics', {
      params: { role },
    }),

  getDetail: (assignmentId: string) =>
    api.get<ApiResponse<AssignmentDetailEntity>>(`/assignments/${assignmentId}`),

  updateAssignment: (assignmentId: string, data: CreateAssignmentPayload) =>
    api.put<ApiResponse<AssignmentDetailEntity>>(`/assignments/${assignmentId}`, data),

  updateDeadline: (assignmentId: string, data: UpdateDeadlinePayload) =>
    api.patch<ApiResponse<AssignmentDetailEntity>>(`/assignments/${assignmentId}/deadline`, data),

  grantExtraAttempt: (assignmentId: string) =>
    api.patch<ApiResponse<AssignmentDetailEntity>>(`/assignments/${assignmentId}/grant-attempt`),

  deleteAssignment: (assignmentId: string) =>
    api.delete<ApiResponse<void>>(`/assignments/${assignmentId}`),

  submitAssignment: (assignmentId: string, data: SubmitAssignmentPayload) =>
    api.post<ApiResponse<AssignmentDetailEntity>>(`/assignments/${assignmentId}/submit`, data),

  gradeSubmission: (assignmentId: string, submissionId: string, data: GradeSubmissionPayload) =>
    api.post<ApiResponse<AssignmentDetailEntity>>(
      `/assignments/${assignmentId}/submissions/${submissionId}/grade`,
      data
    ),

  generateWithAi: (data: AiGenerateAssignmentPayload) =>
    api.post<ApiResponse<AiGeneratedAssignmentEntity>>('/assignments/ai/generate', data, {
      timeout: 45000,
    }),

  suggestGradeWithAi: (assignmentId: string, submissionId: string) =>
    api.post<ApiResponse<AiGradeSuggestionEntity>>(
      `/assignments/${assignmentId}/submissions/${submissionId}/ai-suggest-grade`,
      undefined,
      { timeout: 45000 }
    ),
};

export default AssignmentApi;
