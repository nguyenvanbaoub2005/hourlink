import api from './axiosInstance';
import type { PaginatedResponse } from './users';

export type BroadcastAudience = 'ALL' | 'INDIVIDUAL' | 'ORGANIZATION';

export interface AdminBroadcast {
  id: string;
  title: string;
  body: string;
  audience: BroadcastAudience;
  sendPush: boolean;
  recipientCount: number;
  pushQueuedCount: number;
  adminEmail: string;
  adminName: string;
  createdAt: string;
}

export interface AdminBroadcastOverview {
  totalBroadcasts: number;
  broadcastsToday: number;
  totalDelivered: number;
  allUsersCount: number;
  individualCount: number;
  organizationCount: number;
}

export interface AdminBroadcastPayload {
  title: string;
  body: string;
  audience: BroadcastAudience;
  sendPush: boolean;
}

export const broadcastsApi = {
  getOverview: async () => {
    const response = await api.get<AdminBroadcastOverview>('/admin/broadcasts/overview');
    return response.data;
  },

  getHistory: async (params: { page: number; size: number; audience?: BroadcastAudience | '' }) => {
    const response = await api.get<PaginatedResponse<AdminBroadcast>>('/admin/broadcasts', {
      params: {
        page: params.page,
        size: params.size,
        audience: params.audience || undefined,
      },
    });
    return response.data;
  },

  sendBroadcast: async (payload: AdminBroadcastPayload) => {
    const response = await api.post<AdminBroadcast>('/admin/broadcasts', payload);
    return response.data;
  },
};
