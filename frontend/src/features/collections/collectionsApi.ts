import { ApiError, httpClient } from '../../api/httpClient';
import type { CashEntryDto } from '../../api/types';
import type { EventStatus, EventType } from '../events/eventsApi';

export const COLLECTIONS_QUERY_KEY = ['collections'] as const;

export type CollectionScope = 'all_active' | 'selected';
export type CollectionStatus = 'open' | 'closed';
export type CollectionPaymentStatus = 'active' | 'cancelled';
export type ParticipantPaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface CollectionLinkedEventDto {
  id: string;
  title: string;
  type: EventType;
  status: EventStatus;
  startsAt: string;
}

export interface CollectionSummaryDto {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  amountPerMember: number | null;
  effectiveTargetAmount: number;
  dueDate: string | null;
  isMandatory: boolean;
  scope: CollectionScope;
  status: CollectionStatus;
  totalCollected: number;
  remainingAmount: number;
  progressPercent: number;
  paidParticipantsCount: number;
  activeParticipantsCount: number;
  event?: CollectionLinkedEventDto | null;
  closedAt: string | null;
  createdAt: string;
}

export interface CollectionParticipantsSummary {
  activeParticipantsCount: number;
  disabledParticipantsCount: number;
  paidCount: number;
  partialCount: number;
  unpaidActiveCount: number;
}

export interface CollectionParticipantDetailDto {
  memberId: string;
  fullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  expectedAmount: number | null;
  paidAmount: number;
  remainingAmount: number;
  status: ParticipantPaymentStatus;
}

export interface CollectionPaymentDto {
  id: string;
  memberId: string;
  memberFullName: string;
  memberNumber: string;
  cashEntryId: string;
  amount: number;
  receiptReference: string;
  paidAt: string;
  status: CollectionPaymentStatus;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface CollectionDetailDto {
  collection: CollectionSummaryDto;
  summary: CollectionParticipantsSummary;
  participants: CollectionParticipantDetailDto[];
  payments: CollectionPaymentDto[];
}

export interface MemberCollectionItemDto {
  id: string;
  name: string;
  description: string | null;
  dueDate: string | null;
  isMandatory: boolean;
  status: CollectionStatus;
  amountPerMember: number | null;
  myPaidAmount: number;
  myRemainingAmount: number;
  myStatus: ParticipantPaymentStatus;
  event?: CollectionLinkedEventDto | null;
  payments: Array<{
    id: string;
    amount: number;
    receiptReference: string;
    paidAt: string;
    status: CollectionPaymentStatus;
    cancelledAt: string | null;
    cancellationReason: string | null;
  }>;
}

export interface CreateCollectionPayload {
  name: string;
  description?: string;
  targetAmount?: number;
  amountPerMember?: number;
  dueDate?: string;
  isMandatory?: boolean;
  scope: CollectionScope;
  participantMemberIds?: string[];
  eventId?: string | null;
}

export interface RecordCollectionPaymentPayload {
  memberId: string;
  amount: number;
  receiptReference: string;
  paidAt?: string;
}

export interface RecordCollectionPaymentResponse {
  payment: CollectionPaymentDto;
  cashEntry: CashEntryDto;
  collectionProgress: {
    totalCollected: number;
    remainingAmount: number;
    progressPercent: number;
  };
}

export function getCollectionApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export const collectionsApi = {
  async list(
    params?: { status?: CollectionStatus },
    signal?: AbortSignal,
  ): Promise<CollectionSummaryDto[]> {
    const { data } = await httpClient.get<{ collections: CollectionSummaryDto[] }>('/collections', {
      params,
      signal,
    });
    return data.collections;
  },

  async create(payload: CreateCollectionPayload): Promise<CollectionSummaryDto> {
    const { data } = await httpClient.post<{ collection: CollectionSummaryDto }>(
      '/collections',
      payload,
    );
    return data.collection;
  },

  async getDetail(
    collectionId: string,
    params?: { participantStatus?: ParticipantPaymentStatus },
    signal?: AbortSignal,
  ): Promise<CollectionDetailDto> {
    const { data } = await httpClient.get<CollectionDetailDto>(`/collections/${collectionId}`, {
      params,
      signal,
    });
    return data;
  },

  async recordPayment(
    collectionId: string,
    payload: RecordCollectionPaymentPayload,
  ): Promise<RecordCollectionPaymentResponse> {
    const { data } = await httpClient.post<RecordCollectionPaymentResponse>(
      `/collections/${collectionId}/payments`,
      payload,
    );
    return data;
  },

  async close(collectionId: string): Promise<CollectionSummaryDto> {
    const { data } = await httpClient.post<{ collection: CollectionSummaryDto }>(
      `/collections/${collectionId}/close`,
    );
    return data.collection;
  },

  async linkEvent(collectionId: string, eventId: string | null): Promise<CollectionSummaryDto> {
    const { data } = await httpClient.patch<{ collection: CollectionSummaryDto }>(
      `/collections/${collectionId}/event`,
      { eventId },
    );
    return data.collection;
  },

  async getMe(signal?: AbortSignal): Promise<MemberCollectionItemDto[]> {
    const { data } = await httpClient.get<{ collections: MemberCollectionItemDto[] }>(
      '/collections/me',
      { signal },
    );
    return data.collections;
  },
};
