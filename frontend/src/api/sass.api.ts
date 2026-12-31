import { httpClient } from './httpClient';
import type {
  SassConfigDto,
  SassExemptionDto,
  SassMemberHistoryResponse,
  SassMonthStatus,
  SassOverviewResponse,
  SassPaymentRecordResponse,
} from './types';

export const sassApi = {
  async getConfig(signal?: AbortSignal): Promise<SassConfigDto | null> {
    const { data } = await httpClient.get<{ config: SassConfigDto | null }>('/sass/config', {
      signal,
    });
    return data.config;
  },

  async updateConfig(payload: {
    monthlyAmount: number;
    dueDay: number;
    lateThresholdMonths: number;
  }): Promise<SassConfigDto> {
    const { data } = await httpClient.put<{ config: SassConfigDto }>('/sass/config', payload);
    return data.config;
  },

  async getOverview(
    params?: { month?: string; status?: SassMonthStatus },
    signal?: AbortSignal,
  ): Promise<SassOverviewResponse> {
    const { data } = await httpClient.get<SassOverviewResponse>('/sass/overview', {
      params,
      signal,
    });
    return data;
  },

  async recordPayment(payload: {
    memberId: string;
    amount: number;
    receiptReference: string;
    paidAt?: string;
  }): Promise<SassPaymentRecordResponse> {
    const { data } = await httpClient.post<SassPaymentRecordResponse>('/sass/payments', payload);
    return data;
  },

  async createExemptions(payload: {
    memberId: string;
    months: string[];
    reason?: string;
  }): Promise<SassExemptionDto[]> {
    const { data } = await httpClient.post<{ exemptions: SassExemptionDto[] }>(
      '/sass/exemptions',
      payload,
    );
    return data.exemptions;
  },

  async deleteExemption(exemptionId: string): Promise<void> {
    await httpClient.delete(`/sass/exemptions/${exemptionId}`);
  },

  async getMe(signal?: AbortSignal): Promise<SassMemberHistoryResponse> {
    const { data } = await httpClient.get<SassMemberHistoryResponse>('/sass/me', { signal });
    return data;
  },

  async getMember(memberId: string, signal?: AbortSignal): Promise<SassMemberHistoryResponse> {
    const { data } = await httpClient.get<SassMemberHistoryResponse>(`/sass/members/${memberId}`, {
      signal,
    });
    return data;
  },
};
