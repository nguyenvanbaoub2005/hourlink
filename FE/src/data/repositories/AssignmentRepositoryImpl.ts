import AssignmentApi, {
  type AiGenerateAssignmentPayload,
  type CreateAssignmentPayload,
  type GradeSubmissionPayload,
  type SubmitAssignmentPayload,
  type UpdateDeadlinePayload,
} from '@api/assignment';
import type { IAssignmentRepository } from '../../domain/repositories/IAssignmentRepository';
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
} from '../../domain/entities/Assignment';

export class AssignmentRepositoryImpl implements IAssignmentRepository {
  async getTemplates(categoryName?: string, skillTitle?: string): Promise<BaremTemplateEntity[]> {
    const res = await AssignmentApi.getTemplates(categoryName, skillTitle);
    return res.data?.data ?? [];
  }

  async getByAppointment(appointmentId: string): Promise<AppointmentAssignmentsSummaryEntity> {
    const res = await AssignmentApi.getByAppointment(appointmentId);
    return res.data.data;
  }

  async getMyAssignments(role: 'LEARNER' | 'MENTOR', tab = 'ALL'): Promise<AssignmentEntity[]> {
    const res = await AssignmentApi.getMyAssignments(role, tab);
    return res.data?.data ?? [];
  }

  async getDashboardSummary(): Promise<AssignmentDashboardSummaryEntity> {
    const res = await AssignmentApi.getDashboardSummary();
    return res.data.data;
  }

  async getMyAnalytics(role: 'LEARNER' | 'MENTOR'): Promise<AssignmentAnalyticsEntity> {
    const res = await AssignmentApi.getMyAnalytics(role);
    return res.data.data;
  }

  async getDetail(assignmentId: string): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.getDetail(assignmentId);
    return res.data.data;
  }

  async create(appointmentId: string, payload: CreateAssignmentPayload): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.createAssignment(appointmentId, payload);
    return res.data.data;
  }

  async update(assignmentId: string, payload: CreateAssignmentPayload): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.updateAssignment(assignmentId, payload);
    return res.data.data;
  }

  async updateDeadline(assignmentId: string, payload: UpdateDeadlinePayload): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.updateDeadline(assignmentId, payload);
    return res.data.data;
  }

  async grantExtraAttempt(assignmentId: string): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.grantExtraAttempt(assignmentId);
    return res.data.data;
  }

  async delete(assignmentId: string): Promise<void> {
    await AssignmentApi.deleteAssignment(assignmentId);
  }

  async submit(assignmentId: string, payload: SubmitAssignmentPayload): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.submitAssignment(assignmentId, payload);
    return res.data.data;
  }

  async grade(
    assignmentId: string,
    submissionId: string,
    payload: GradeSubmissionPayload
  ): Promise<AssignmentDetailEntity> {
    const res = await AssignmentApi.gradeSubmission(assignmentId, submissionId, payload);
    return res.data.data;
  }

  async uploadAttachment(appointmentId: string, formData: FormData): Promise<AssignmentAttachment> {
    const res = await AssignmentApi.uploadAttachment(appointmentId, formData);
    return res.data.data;
  }

  async generateWithAi(payload: AiGenerateAssignmentPayload): Promise<AiGeneratedAssignmentEntity> {
    const res = await AssignmentApi.generateWithAi(payload);
    return res.data.data;
  }

  async suggestGradeWithAi(
    assignmentId: string,
    submissionId: string
  ): Promise<AiGradeSuggestionEntity> {
    const res = await AssignmentApi.suggestGradeWithAi(assignmentId, submissionId);
    return res.data.data;
  }
}
