import { ApiError, httpClient } from '../../api/httpClient';

export interface MemberPhotoUpdateResult {
  memberId: string;
  hasPhoto: true;
  photoMimeType: string;
  photoUpdatedAt: string;
}

export interface MemberPhotoDeleteResult {
  memberId: string;
  hasPhoto: false;
  photoUpdatedAt: null;
}

function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

export function getDahiraLogoUrl(logoUpdatedAt?: string | null): string {
  const base = `${getApiBaseUrl()}/dahira/logo`;
  return logoUpdatedAt ? `${base}?v=${encodeURIComponent(logoUpdatedAt)}` : base;
}

export function getMemberPhotoUrl(memberId: string, photoUpdatedAt?: string | null): string {
  const base = `${getApiBaseUrl()}/members/${encodeURIComponent(memberId)}/photo`;
  return photoUpdatedAt ? `${base}?v=${encodeURIComponent(photoUpdatedAt)}` : base;
}

export function getMemberPhotoErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export async function uploadMemberPhoto(
  memberId: string,
  file: File,
): Promise<MemberPhotoUpdateResult> {
  const { data } = await httpClient.put<MemberPhotoUpdateResult>(
    `/members/${encodeURIComponent(memberId)}/photo`,
    file,
    { headers: { 'Content-Type': file.type } },
  );
  return data;
}

export async function deleteMemberPhoto(memberId: string): Promise<MemberPhotoDeleteResult> {
  const { data } = await httpClient.delete<MemberPhotoDeleteResult>(
    `/members/${encodeURIComponent(memberId)}/photo`,
  );
  return data;
}

export const memberPhotoApi = {
  uploadMemberPhoto,
  deleteMemberPhoto,
  getMemberPhotoUrl,
  getDahiraLogoUrl,
};
