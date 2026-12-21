import api from './axiosInstance';
import type { PaginatedResponse } from './users';

export type AdminAuditTargetType =
  | 'USER'
  | 'WALLET'
  | 'REPORT'
  | 'SKILL'
  | 'SKILL_CATEGORY'
  | 'HELP_REQUEST'
  | 'COMMUNITY_ACTIVITY'
  | 'APPOINTMENT'
  | 'BROADCAST'
  | 'SYSTEM';

export interface AdminAuditLog {
  id: string;
  adminId: string | null;
  adminEmail: string;
  adminName: string;
  actionType: string;
  targetType: AdminAuditTargetType;
  targetId: string | null;
  targetLabel: string | null;
  summary: string;
  details: string | null;
  createdAt: string;
}

export interface AdminActorOption {
  email: string;
  name: string;
}

export interface AdminAuditStats {
  totalLogs: number;
  todayLogs: number;
  last7DaysLogs: number;
  uniqueAdminsCount: number;
  actionTypes: string[];
  admins: AdminActorOption[];
}

export interface AdminAuditFilters {
  page: number;
  size: number;
  search?: string;
  adminEmail?: string;
  actionType?: string;
  targetType?: AdminAuditTargetType | '';
  dateFrom?: string;
  dateTo?: string;
}

export const auditLogsApi = {
  getLogs: async (filters: AdminAuditFilters) => {
    const response = await api.get<PaginatedResponse<AdminAuditLog>>('/admin/audit-logs', {
      params: {
        page: filters.page,
        size: filters.size,
        search: filters.search?.trim() || undefined,
        adminEmail: filters.adminEmail || undefined,
        actionType: filters.actionType || undefined,
        targetType: filters.targetType || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
      },
    });
    return response.data;
  },

  getStats: async () => {
    const response = await api.get<AdminAuditStats>('/admin/audit-logs/stats');
    return response.data;
  },
};
