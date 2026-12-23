export type AppointmentStatusType = 
  | 'PENDING' | 'CONFIRMED' | 'UPCOMING' | 'IN_PROGRESS' 
  | 'COMPLETED' | 'CANCELLED' | 'DISPUTED' | 'RESCHEDULED'
  | 'pending' | 'confirmed' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled' | 'disputed';

export type VerificationMethodType = 'QR' | 'OTP' | 'qr' | 'otp';

export type AppointmentDisputeStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';

export type DisputeResolutionType = 'REFUND_RECEIVER' | 'PAY_PROVIDER' | 'SPLIT_ESCROW';

export interface AppointmentDispute {
  id: string;
  status: AppointmentDisputeStatus;
  reason: string;
  openedById?: string;
  openedByName?: string;
  resolutionType?: DisputeResolutionType | null;
  refundAmount?: number | null;
  providerPayoutAmount?: number | null;
  resolvedByName?: string | null;
  resolutionNote?: string | null;
  resolvedAt?: string | null;
  createdAt?: string;
}

export interface AppointmentItem {
  id: string;
  providerId: string;
  providerName: string;
  providerAvatarUrl?: string;
  receiverId: string;
  receiverName: string;
  receiverAvatarUrl?: string;
  proposedById?: string;
  proposedByName?: string;
  invitationId?: string;
  skillId?: string;
  skillName?: string;
  title: string;
  description?: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  meetingType: string;
  locationOrLink?: string;
  timeCreditAmount: number;
  notes?: string;
  status: AppointmentStatusType;
  cancelReason?: string;
  rescheduleProposedTime?: string;
  extraCreditStatus?: string;
  previousAppointmentId?: string;
  previousAppointmentTitle?: string;
  sessionNumber?: number;
  followUpAppointmentId?: string;
  followUpAppointmentStatus?: AppointmentStatusType;
  dispute?: AppointmentDispute | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateFollowUpAppointmentPayload {
  title?: string;
  description?: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  meetingType: 'ONLINE' | 'OFFLINE';
  locationOrLink?: string;
  timeCreditAmount: number;
  notes?: string;
}

export interface CreateAppointmentPayload {
  invitationId?: string;
  providerId: string;
  receiverId: string;
  skillId?: string;
  title: string;
  description?: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  meetingType: string;
  locationOrLink?: string;
  timeCreditAmount: number;
  notes?: string;
}

export interface RespondAppointmentPayload {
  action: 'CONFIRM' | 'CANCEL' | 'RESCHEDULE';
  reason?: string;
  newAppointmentDate?: string;
  newStartTime?: string;
  newEndTime?: string;
  /** @deprecated Chỉ giữ để tương thích với phiên bản API cũ. */
  newTime?: string;
  locationOrLink?: string;
}

export interface VerifyCodePayload {
  code: string;
  allowEarlyStart?: boolean;
}

export interface ConfirmCompletionPayload {
  actualDurationMinutes: number;
  contentCompleted?: string;
  hasIssue?: boolean;
  issueDescription?: string;
}

export interface AppointmentVerificationItem {
  id: string;
  appointmentId: string;
  method: VerificationMethodType;
  code: string;
  expiresAt: string;
  generatedById?: string;
  verifiedAt?: string;
  verifiedById?: string;
  createdAt: string;
}
