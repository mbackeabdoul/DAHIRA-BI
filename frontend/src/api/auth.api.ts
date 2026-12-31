import { httpClient } from './httpClient';
import type { AuthMeResponse } from './types';

export const authApi = {
  async registerDahira(payload: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password: string;
  }) {
    const { data } = await httpClient.post<{
      dahira: AuthMeResponse['dahira'];
      account: AuthMeResponse['account'];
    }>('/auth/registrations', payload);
    return data;
  },

  async loginDahira(payload: { phone: string; password: string }) {
    const { data } = await httpClient.post<AuthMeResponse>('/auth/sessions', payload);
    return data;
  },

  async logoutDahira() {
    await httpClient.delete('/auth/sessions/current');
  },

  async getMe(signal?: AbortSignal) {
    const { data } = await httpClient.get<AuthMeResponse>('/auth/me', { signal });
    return data;
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }) {
    await httpClient.post('/auth/password/change', payload);
  },
};
