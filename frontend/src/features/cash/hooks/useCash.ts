import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cashApi } from '../../../api/cash.api';
import type { CashEntryType, ExpenseCategory } from '../../../api/types';
import { COLLECTIONS_QUERY_KEY } from '../../collections/collectionsApi';
import { DIAYANTE_QUERY_KEY } from '../../diayante/diayanteApi';

export const CASH_QUERY_KEY = ['cash'] as const;
const SASS_QUERY_KEY = ['sass'] as const;

export function useCashSummary(month?: string) {
  return useQuery({
    queryKey: [...CASH_QUERY_KEY, 'summary', month ?? 'current'],
    queryFn: ({ signal }) => cashApi.getSummary(month, signal),
  });
}

export function useCashEntries(filters: { type?: CashEntryType; from?: string; to?: string }) {
  return useQuery({
    queryKey: [...CASH_QUERY_KEY, 'entries', filters],
    queryFn: ({ signal }) => cashApi.listEntries(filters, signal),
  });
}

export function useCreateManualIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      amount: number;
      label: string;
      receiptReference: string;
      occurredAt?: string;
    }) => cashApi.createManualIn(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: CASH_QUERY_KEY }),
  });
}

export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      amount: number;
      category: ExpenseCategory;
      label: string;
      receiptReference: string;
      occurredAt?: string;
    }) => cashApi.createExpense(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: CASH_QUERY_KEY }),
  });
}

export function useCancelCashEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { entryId: string; reason: string }) =>
      cashApi.cancelEntry(args.entryId, args.reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CASH_QUERY_KEY });
      // Coupled cancellation recalculates Sass, Collectes, and Diayante indicators
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DIAYANTE_QUERY_KEY });
    },
  });
}
