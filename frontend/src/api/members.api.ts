import { httpClient } from './httpClient';
import type { CsvConfirmResponse, CsvPreviewResponse, MemberItem } from './types';

export const membersApi = {
  async list(
    params?: { search?: string; status?: 'active' | 'disabled' },
    signal?: AbortSignal,
  ): Promise<MemberItem[]> {
    const { data } = await httpClient.get<{ members: MemberItem[] }>('/members', {
      params,
      signal,
    });
    return data.members;
  },

  async getMe(signal?: AbortSignal): Promise<MemberItem> {
    const { data } = await httpClient.get<{ member: MemberItem }>('/members/me', { signal });
    return data.member;
  },

  async create(payload: { fullName: string; phone: string; joinedAt?: string }) {
    const { data } = await httpClient.post<{ member: MemberItem; temporaryPassword: string }>(
      '/members',
      payload,
    );
    return data;
  },

  async update(
    memberId: string,
    payload: { fullName?: string; phone?: string; joinedAt?: string },
  ): Promise<MemberItem> {
    const { data } = await httpClient.patch<{ member: MemberItem }>(`/members/${memberId}`, payload);
    return data.member;
  },

  async updateStatus(memberId: string, status: 'active' | 'disabled'): Promise<MemberItem> {
    const { data } = await httpClient.patch<{ member: MemberItem }>(`/members/${memberId}/status`, {
      status,
    });
    return data.member;
  },

  async resetPassword(memberId: string): Promise<{ temporaryPassword: string }> {
    const { data } = await httpClient.post<{ temporaryPassword: string }>(
      `/members/${memberId}/password-reset`,
    );
    return data;
  },

  async downloadImportTemplate(): Promise<string> {
    const { data } = await httpClient.get<string>('/members/import/template', {
      responseType: 'text',
    });
    return data;
  },

  async previewCsvImport(csvContent: string): Promise<CsvPreviewResponse> {
    const { data } = await httpClient.post<CsvPreviewResponse>(
      '/members/import/preview',
      { csvContent },
      { timeout: 60_000 },
    );
    return data;
  },

  async confirmCsvImport(csvContent: string): Promise<CsvConfirmResponse> {
    const { data } = await httpClient.post<CsvConfirmResponse>(
      '/members/import/confirm',
      { csvContent },
      { timeout: 60_000 },
    );
    return data;
  },
};
