import type {
  User,
  SendOtpResponseDto,
  VerifyOtpResponseDto,
  UpdateProfileRequestDto,
  UpdateProfileResponseDto,
  GetCurrentUserResponseDto,
} from '@dclub/types';
import {
  apiClient,
  apiEndpoints,
  refreshSessionSingleFlight,
} from '../api';
import { AuthError } from '../lib/errors/AppError';

export interface AuthService {
  sendOtp(phone: string): Promise<SendOtpResponseDto['data']>;
  resendOtp(phone: string): Promise<SendOtpResponseDto['data']>;
  verifyOtp(phone: string, token: string): Promise<VerifyOtpResponseDto['data']>;
  getCurrentUser(): Promise<User | null>;
  refreshSession(): Promise<User | null>;
  updateProfile(data: UpdateProfileRequestDto): Promise<User>;
  logout(): Promise<void>;
}

export const authService: AuthService = {
  async sendOtp(phone: string) {
    const res = await apiClient.post<SendOtpResponseDto>(apiEndpoints.auth.sendOtp, { phone }, { skipAuthRefresh: true });
    return res.data;
  },

  async resendOtp(phone: string) {
    const res = await apiClient.post<SendOtpResponseDto>(apiEndpoints.auth.resendOtp, { phone }, { skipAuthRefresh: true });
    return res.data;
  },

  async verifyOtp(phone: string, token: string) {
    const res = await apiClient.post<VerifyOtpResponseDto>(apiEndpoints.auth.verifyOtp, { phone, token }, { skipAuthRefresh: true });
    return res.data;
  },

  async getCurrentUser() {
    try {
      const res = await apiClient.get<GetCurrentUserResponseDto>(apiEndpoints.auth.me, {
        retries: 1,
        retryDelay: 400,
      });
      return res.data;
    } catch (error) {
      if (error instanceof AuthError) {
        return null;
      }
      throw error;
    }
  },

  async refreshSession() {
    const outcome = await refreshSessionSingleFlight();
    if (outcome.status === 'ok') {
      return outcome.user as User;
    }
    if (outcome.status === 'unauthorized') {
      return null;
    }
    throw new Error('Transient session refresh failure');
  },

  async updateProfile(data: UpdateProfileRequestDto) {
    const res = await apiClient.put<UpdateProfileResponseDto>(apiEndpoints.auth.profile, data);
    return res.data;
  },

  async logout() {
    try {
      await apiClient.post(apiEndpoints.auth.logout, undefined, { skipAuthRefresh: true });
    } catch {
      // Ignore network errors during logout
    }
  },
};
