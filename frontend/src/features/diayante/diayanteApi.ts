import { ApiError, httpClient } from '../../api/httpClient';
import type { CashEntryDto } from '../../api/types';

export const DIAYANTE_QUERY_KEY = ['diayante'] as const;

export type DiayanteCampaignStatus = 'open' | 'closed';
export type DiayanteStatus = 'pending' | 'confirmed' | 'cancelled';

export interface DiayanteCampaignPublicDto {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  status: DiayanteCampaignStatus;
  closedAt: string | null;
  createdAt: string;
}

export interface DiayanteCampaignManagerDto extends DiayanteCampaignPublicDto {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
}

export interface DiayanteDonationDto {
  id: string;
  memberId: string;
  memberFullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  campaignId: string | null;
  campaignName: string | null;
  causeLabel: string;
  amount: number;
  status: DiayanteStatus;
  cashEntryId: string | null;
  receiptReference: string | null;
  declaredAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface MemberDiayanteDonationDto {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  causeLabel: string;
  amount: number;
  status: DiayanteStatus;
  receiptReference: string | null;
  declaredAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface DiayanteSummary {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
  cancelledCount: number;
}

export interface MemberDiayanteSummary {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
}

export interface ListDiayanteDonationsResponse {
  summary: DiayanteSummary;
  donations: DiayanteDonationDto[];
}

export interface MemberDiayanteResponse {
  summary: MemberDiayanteSummary;
  donations: MemberDiayanteDonationDto[];
}

export interface DiayanteCashMutationResponse {
  donation: DiayanteDonationDto;
  cashEntry: CashEntryDto;
}

export interface CreateDiayanteCampaignPayload {
  name: string;
  description?: string;
  targetAmount?: number;
}

export interface DeclareDiayantePayload {
  amount: number;
  campaignId?: string;
  causeLabel?: string;
}

export interface DirectDiayantePayload {
  memberId: string;
  amount: number;
  receiptReference: string;
  campaignId?: string;
  causeLabel?: string;
  receivedAt?: string;
}

export interface ConfirmDiayantePayload {
  receiptReference: string;
  receivedAt?: string;
}

export function getDiayanteApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export const diayanteApi = {
  async listCampaigns(
    params?: { status?: DiayanteCampaignStatus },
    signal?: AbortSignal,
  ): Promise<DiayanteCampaignManagerDto[]> {
    const { data } = await httpClient.get<{ campaigns: DiayanteCampaignManagerDto[] }>(
      '/diayante/campaigns',
      { params, signal },
    );
    return data.campaigns;
  },

  async createCampaign(payload: CreateDiayanteCampaignPayload): Promise<DiayanteCampaignManagerDto> {
    const { data } = await httpClient.post<{ campaign: DiayanteCampaignManagerDto }>(
      '/diayante/campaigns',
      payload,
    );
    return data.campaign;
  },

  async closeCampaign(campaignId: string): Promise<DiayanteCampaignManagerDto> {
    const { data } = await httpClient.post<{ campaign: DiayanteCampaignManagerDto }>(
      `/diayante/campaigns/${campaignId}/close`,
    );
    return data.campaign;
  },

  async listDonations(
    params?: { status?: DiayanteStatus; campaignId?: string },
    signal?: AbortSignal,
  ): Promise<ListDiayanteDonationsResponse> {
    const { data } = await httpClient.get<ListDiayanteDonationsResponse>('/diayante/donations', {
      params,
      signal,
    });
    return data;
  },

  async createDirectDonation(payload: DirectDiayantePayload): Promise<DiayanteCashMutationResponse> {
    const { data } = await httpClient.post<DiayanteCashMutationResponse>(
      '/diayante/donations',
      payload,
    );
    return data;
  },

  async confirmDonation(
    donationId: string,
    payload: ConfirmDiayantePayload,
  ): Promise<DiayanteCashMutationResponse> {
    const { data } = await httpClient.post<DiayanteCashMutationResponse>(
      `/diayante/donations/${donationId}/confirm`,
      payload,
    );
    return data;
  },

  async getMe(signal?: AbortSignal): Promise<MemberDiayanteResponse> {
    const { data } = await httpClient.get<MemberDiayanteResponse>('/diayante/me', { signal });
    return data;
  },

  async declarePromise(payload: DeclareDiayantePayload): Promise<DiayanteDonationDto> {
    const { data } = await httpClient.post<{ donation: DiayanteDonationDto }>(
      '/diayante/declarations',
      payload,
    );
    return data.donation;
  },
};
