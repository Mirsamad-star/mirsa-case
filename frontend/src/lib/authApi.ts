import { get, patch, post } from './api';
import type { SelfUser } from '../types';

export interface AuthResponse {
  user: SelfUser;
  devVerifyToken?: string;
}

export const authApi = {
  me: () => get<{ user: SelfUser | null }>('/api/auth/me'),
  login: (identifier: string, password: string) => post<AuthResponse>('/api/auth/login', { identifier, password }),
  register: (username: string, email: string, password: string) => post<AuthResponse>('/api/auth/register', { username, email, password }),
  logout: () => post('/api/auth/logout'),
  forgotPassword: (email: string) => post<{ ok: boolean; devToken?: string }>('/api/auth/forgot-password', { email }),
  resetPassword: (token: string, password: string) => post('/api/auth/reset-password', { token, password }),
  changePassword: (currentPassword: string, newPassword: string) => post('/api/auth/change-password', { currentPassword, newPassword }),
  verifyEmail: (token: string) => post('/api/auth/verify-email', { token }),
  resendVerification: () => post<{ ok: boolean; devVerifyToken?: string }>('/api/auth/resend-verification'),
  updateProfile: (data: Partial<{ avatar: string; avatarBg: string; bio: string; quality: 'low' | 'medium' | 'high'; sound: boolean; tutorialDone: boolean }>) =>
    patch<{ user: SelfUser }>('/api/auth/profile', data),
  completeTutorial: () => post('/api/auth/tutorial-complete'),
};
