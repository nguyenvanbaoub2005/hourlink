import api from './axiosInstance';
import type {
  ApiResponse,
  AvailabilitySlot,
  DayAvailability,
  UpdateAvailabilityPayload,
} from '@types';

const AvailabilityApi = {
  getMyAvailability: () =>
    api.get<ApiResponse<AvailabilitySlot[]>>('/users/me/availability'),

  updateMyAvailability: (data: UpdateAvailabilityPayload) =>
    api.put<ApiResponse<AvailabilitySlot[]>>('/users/me/availability', data),

  getUserWeeklyAvailability: (userId: string) =>
    api.get<ApiResponse<AvailabilitySlot[]>>(`/users/${userId}/availability/weekly`),

  getUserDayAvailability: (userId: string, date: string) =>
    api.get<ApiResponse<DayAvailability>>(`/users/${userId}/availability`, {
      params: { date },
    }),
};

export default AvailabilityApi;
