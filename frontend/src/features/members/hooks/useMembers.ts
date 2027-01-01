import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { membersApi } from '../../../api/members.api';
import { FINANCE_ACTIVE_MEMBERS_QUERY_KEY } from '../../cash/financeMembersApi';
import { COLLECTIONS_QUERY_KEY } from '../../collections/collectionsApi';
import { SASS_QUERY_KEY } from '../../sass/hooks/useSass';

export const MEMBERS_QUERY_KEY = ['members'] as const;

export function useMembersList(filters: { search?: string; status?: 'active' | 'disabled' }) {
  return useQuery({
    queryKey: [...MEMBERS_QUERY_KEY, filters],
    queryFn: ({ signal }) => membersApi.list(filters, signal),
  });
}

export function useMyMember() {
  return useQuery({
    queryKey: [...MEMBERS_QUERY_KEY, 'me'],
    queryFn: ({ signal }) => membersApi.getMe(signal),
  });
}

export function useCreateMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { fullName: string; phone: string; joinedAt?: string }) =>
      membersApi.create(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: FINANCE_ACTIVE_MEMBERS_QUERY_KEY });
    },
  });
}

export function useUpdateMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      memberId: string;
      payload: { fullName?: string; phone?: string; joinedAt?: string };
    }) => membersApi.update(args.memberId, args.payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: FINANCE_ACTIVE_MEMBERS_QUERY_KEY });
    },
  });
}

export function useUpdateMemberStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { memberId: string; status: 'active' | 'disabled' }) =>
      membersApi.updateStatus(args.memberId, args.status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: FINANCE_ACTIVE_MEMBERS_QUERY_KEY });
    },
  });
}

export function useResetMemberPassword() {
  return useMutation({
    mutationFn: (memberId: string) => membersApi.resetPassword(memberId),
  });
}
