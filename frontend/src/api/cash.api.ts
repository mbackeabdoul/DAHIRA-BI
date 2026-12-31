import { httpClient } from './httpClient';
import type {
  CancelCashEntryResponse,
  CashEntriesResponse,
  CashEntryCreateResponse,
  CashEntryType,
  CashSummaryDto,
  ExpenseCategory,
} from './types';

/**
 * Immutable cash ledger API client.
 * Intentionally defines NO update or delete methods (RM-09 / AGENTS.md).
 */
export const cashApi = {
  async getSummary(month?: string, signal?: AbortSignal): Promise<CashSummaryDto> {
    const { data } = await httpClient.get<CashSummaryDto>('/cash/summary', {
      params: month ? { month } : undefined,
      signal,
    });
    return data;
  },

  async listEntries(
    params?: { type?: CashEntryType; from?: string; to?: string },
    signal?: AbortSignal,
  ): Promise<CashEntriesResponse> {
    const { data } = await httpClient.get<CashEntriesResponse>('/cash/entries', {
      params,
      signal,
    });
    return data;
  },

  async createManualIn(payload: {
    amount: number;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }): Promise<CashEntryCreateResponse> {
    const { data } = await httpClient.post<CashEntryCreateResponse>('/cash/entries/in', payload);
    return data;
  },

  async createExpense(payload: {
    amount: number;
    category: ExpenseCategory;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }): Promise<CashEntryCreateResponse> {
    const { data } = await httpClient.post<CashEntryCreateResponse>('/cash/entries/out', payload);
    return data;
  },

  async cancelEntry(entryId: string, reason: string): Promise<CancelCashEntryResponse> {
    const { data } = await httpClient.post<CancelCashEntryResponse>(
      `/cash/entries/${entryId}/cancel`,
      { reason },
    );
    return data;
  },
};
