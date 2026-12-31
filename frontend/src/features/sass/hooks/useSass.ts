import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { sassApi } from '../../../api/sass.api';
import type { SassMonthStatus } from '../../../api/types';
import { CASH_QUERY_KEY } from '../../cash/hooks/useCash';

export const SASS_QUERY_KEY = ['sass'] as const;

export function useSassConfig() {
  return useQuery({
    queryKey: [...SASS_QUERY_KEY, 'config'],
    queryFn: ({ signal }) => sassApi.getConfig(signal),
  });
}

export function useUpdateSassConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      monthlyAmount: number;
      dueDay: number;
      lateThresholdMonths: number;
    }) => sassApi.updateConfig(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: SASS_QUERY_KEY }),
  });
}

export function useSassOverview(filters: { month?: string; status?: SassMonthStatus }) {
  return useQuery({
    queryKey: [...SASS_QUERY_KEY, 'overview', filters],
    queryFn: ({ signal }) => sassApi.getOverview(filters, signal),
  });
}

export function useRecordSassPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      memberId: string;
      amount: number;
      receiptReference: string;
      paidAt?: string;
    }) => sassApi.recordPayment(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: CASH_QUERY_KEY });
    },
  });
}

export function useCreateSassExemptions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { memberId: string; months: string[]; reason?: string }) =>
      sassApi.createExemptions(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: SASS_QUERY_KEY }),
  });
}

export function useDeleteSassExemption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (exemptionId: string) => sassApi.deleteExemption(exemptionId),
    onSuccess: () => qc.invalidateQueries({ queryKey: SASS_QUERY_KEY }),
  });
}

export function useMySass() {
  return useQuery({
    queryKey: [...SASS_QUERY_KEY, 'me'],
    queryFn: ({ signal }) => sassApi.getMe(signal),
  });
}
