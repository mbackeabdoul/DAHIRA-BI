import { httpClient } from './httpClient';
import type { SuperAdminDahiraItem, SuperAdminProfile } from './types';

export const superAdminApi = {
  async login(payload: { phone: string; password: string }): Promise<SuperAdminProfile> {
    const { data } = await httpClient.post<{ account: SuperAdminProfile }>(
      '/super-admin/auth/sessions',
      payload,
    );
    return data.account;
  },

  async getMe(signal?: AbortSignal): Promise<SuperAdminProfile> {
    const { data } = await httpClient.get<{ account: SuperAdminProfile }>('/super-admin/auth/me', {
      signal,
    });
    return data.account;
  },

  async logout(): Promise<void> {
    await httpClient.delete('/super-admin/auth/sessions/current');
  },

  async changePassword(payload: { currentPassword: string; newPassword: string }): Promise<void> {
    await httpClient.post('/super-admin/auth/password/change', payload);
  },

  async listDahiras(signal?: AbortSignal): Promise<SuperAdminDahiraItem[]> {
    const { data } = await httpClient.get<{ dahiras: SuperAdminDahiraItem[] }>(
      '/super-admin/dahiras',
      { signal },
    );
    return data.dahiras;
  },

  async updateDahiraStatus(
    dahiraId: string,
    status: 'active' | 'suspended',
  ): Promise<SuperAdminDahiraItem> {
    const { data } = await httpClient.patch<{ dahira: SuperAdminDahiraItem }>(
      `/super-admin/dahiras/${dahiraId}/status`,
      { status },
    );
    return data.dahira;
  },
};
