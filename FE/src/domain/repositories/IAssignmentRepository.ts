import type {
  AiGeneratedAssignmentEntity,
  AiGradeSuggestionEntity,
  AppointmentAssignmentsSummaryEntity,
  AssignmentAnalyticsEntity,
  AssignmentAttachment,
  AssignmentDashboardSummaryEntity,
  AssignmentDetailEntity,
  AssignmentEntity,
  BaremTemplateEntity,
} from '../entities/Assignment';
import type {
  AiGenerateAssignmentPayload,
  CreateAssignmentPayload,
  GradeSubmissionPayload,
  SubmitAssignmentPayload,
  UpdateDeadlinePayload,
} from '@api/assignment';

export interface IAssignmentRepository {
  getTemplates(categoryName?: string, skillTitle?: string): Promise<BaremTemplateEntity[]>;
  getByAppointment(appointmentId: string): Promise<AppointmentAssignmentsSummaryEntity>;
  getMyAssignments(role: 'LEARNER' | 'MENTOR', tab?: string): Promise<AssignmentEntity[]>;
  getDashboardSummary(): Promise<AssignmentDashboardSummaryEntity>;
  getMyAnalytics(role: 'LEARNER' | 'MENTOR'): Promise<AssignmentAnalyticsEntity>;
  getDetail(assignmentId: string): Promise<AssignmentDetailEntity>;
  create(appointmentId: string, payload: CreateAssignmentPayload): Promise<AssignmentDetailEntity>;
  update(assignmentId: string, payload: CreateAssignmentPayload): Promise<AssignmentDetailEntity>;
  updateDeadline(assignmentId: string, payload: UpdateDeadlinePayload): Promise<AssignmentDetailEntity>;
  grantExtraAttempt(assignmentId: string): Promise<AssignmentDetailEntity>;
  delete(assignmentId: string): Promise<void>;
  submit(assignmentId: string, payload: SubmitAssignmentPayload): Promise<AssignmentDetailEntity>;
  grade(assignmentId: string, submissionId: string, payload: GradeSubmissionPayload): Promise<AssignmentDetailEntity>;
  uploadAttachment(appointmentId: string, formData: FormData): Promise<AssignmentAttachment>;
  generateWithAi(payload: AiGenerateAssignmentPayload): Promise<AiGeneratedAssignmentEntity>;
  suggestGradeWithAi(assignmentId: string, submissionId: string): Promise<AiGradeSuggestionEntity>;
}
