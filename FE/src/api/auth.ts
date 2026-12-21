import api from './axiosInstance';
import type { ApiResponse, AuthResponse, LoginRequest, RegisterRequest } from '@types';

export interface SocialLoginRequest {
  provider: 'google' | 'apple' | 'firebase';
  idToken?: string;
  email: string;
  fullName?: string;
  avatarUrl?: string;
}

export interface ForgotPasswordResponse {
  maskedEmail: string;
  cooldownSeconds: number;
  expiresInSeconds: number;
}

export interface VerifyOtpResponse {
  resetToken: string;
  expiresInSeconds: number;
}

/**
 * AuthApi — API calls cho module auth.
 * Base URL: /auth
 */
const AuthApi = {
  login: (data: LoginRequest) => api.post<ApiResponse<AuthResponse>>('/auth/login', data),
  register: (data: RegisterRequest) => api.post<ApiResponse<AuthResponse>>('/auth/register', data),
  socialLogin: (data: SocialLoginRequest) => api.post<ApiResponse<AuthResponse>>('/auth/social-login', data),
  forgotPassword: (data: { email: string }) =>
    api.post<ApiResponse<ForgotPasswordResponse>>('/auth/forgot-password', data),
  verifyOtp: (data: { email: string; otp: string }) =>
    api.post<ApiResponse<VerifyOtpResponse>>('/auth/verify-otp', data),
  resetPassword: (data: { email: string; resetToken: string; newPassword: string }) =>
    api.post<ApiResponse<null>>('/auth/reset-password', data),
  refresh: (data: { token: string }) => api.post('/auth/refresh', data),
  logout: (data: { token: string, refreshToken: string | null }) => api.post('/auth/logout', data),
};

export default AuthApi;
