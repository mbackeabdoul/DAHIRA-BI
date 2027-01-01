import { httpClient } from '../../api/httpClient';

export interface FinanceActiveMemberDto {
  id: string;
  fullName: string;
  memberNumber: string;
}

export const FINANCE_ACTIVE_MEMBERS_QUERY_KEY = ['cash', 'active-members'] as const;

export const financeMembersApi = {
  async fetchActiveFinanceMembers(signal?: AbortSignal): Promise<FinanceActiveMemberDto[]> {
    const { data } = await httpClient.get<{ members: FinanceActiveMemberDto[] }>(
      '/cash/active-members',
      { signal },
    );
    return data.members;
  },
};

export function fetchActiveFinanceMembers(
  signal?: AbortSignal,
): Promise<FinanceActiveMemberDto[]> {
  return financeMembersApi.fetchActiveFinanceMembers(signal);
}
