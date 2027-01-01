import { ApiError, httpClient } from '../../api/httpClient';

export const MEMBER_CARD_QUERY_KEY = ['members', 'card'] as const;

export interface MemberCardDto {
  memberId?: string;
  dahiraName: string;
  dahiraCity: string;
  fullName: string;
  memberNumber: string;
  joinedAt: string;
  status: 'active';
  qrPayload: string;
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
  dahiraHasLogo?: boolean;
  dahiraLogoUpdatedAt?: string | null;
}

export function getMemberCardErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export async function fetchMyMemberCard(signal?: AbortSignal): Promise<MemberCardDto> {
  const { data } = await httpClient.get<{ card: MemberCardDto }>('/members/me/card', { signal });
  return data.card;
}

export async function fetchMemberCard(
  memberId: string,
  signal?: AbortSignal,
): Promise<MemberCardDto> {
  const { data } = await httpClient.get<{ card: MemberCardDto }>(`/members/${memberId}/card`, {
    signal,
  });
  return data.card;
}

export const memberCardApi = {
  fetchMyMemberCard,
  fetchMemberCard,
};
