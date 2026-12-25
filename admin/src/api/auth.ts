import { AdminProfile, request } from './client';

export interface LoginResult {
  token: string;
  expiresIn: number;
  admin: AdminProfile;
}

export const authApi = {
  login: (data: { account: string; password: string }) =>
    request<LoginResult>({ url: '/admin/auth/login', method: 'POST', data, skipAuthRedirect: true }),
  profile: () => request<AdminProfile>({ url: '/admin/auth/profile', method: 'GET', silent: true }),
};