import api from './axiosInstance';

export interface RegisterPushTokenPayload {
  token: string;
  platform: 'IOS' | 'ANDROID' | 'WEB';
  deviceName?: string;
}

/**
 * NotificationApi — API calls cho module notification & push token.
 * Base URL: /notifications
 */
const NotificationApi = {
  getAll: () => api.get('/notifications'),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  registerPushToken: (payload: RegisterPushTokenPayload) =>
    api.post('/notifications/push-token', payload),
  unregisterPushToken: (token: string) =>
    api.delete('/notifications/push-token', { params: { token } }),
};

export default NotificationApi;
