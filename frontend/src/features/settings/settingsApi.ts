import { ApiError, httpClient } from '../../api/httpClient';

export const SETTINGS_QUERY_KEY = ['dahira', 'settings'] as const;
export const ACTIVITY_LOGS_QUERY_KEY = ['activity-logs'] as const;

export const MAX_IMAGE_SIZE_BYTES = 512 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface DahiraSettingsDto {
  id: string;
  name: string;
  city: string;
  address: string | null;
  description: string | null;
  hasLogo: boolean;
  logoUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DahiraSettingsUpdateInput {
  name?: string;
  city?: string;
  address?: string | null;
  description?: string | null;
}

export interface LogoUpdateResult {
  hasLogo: true;
  logoMimeType: string;
  logoUpdatedAt: string;
}

export interface LogoDeleteResult {
  hasLogo: false;
  logoUpdatedAt: null;
}

export const ACTIVITY_CATEGORIES = [
  'members',
  'roles',
  'finances',
  'events',
  'settings',
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  members: 'Membres',
  roles: 'Rôles',
  finances: 'Finances',
  events: 'Événements',
  settings: 'Paramètres',
};

export interface ActivityLogActorDto {
  id: string;
  fullName: string;
  accountType: string;
}

export interface ActivityLogItemDto {
  id: string;
  category: ActivityCategory;
  action: string;
  summary: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  actor: ActivityLogActorDto;
  createdAt: string;
}

export interface ListActivityLogsResponse {
  total: number;
  limit: number;
  offset: number;
  items: ActivityLogItemDto[];
}

export interface ListActivityLogsParams {
  category?: ActivityCategory | '';
  actorAccountId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export function validateImageFileClient(file: File): string | null {
  const normalizedType = (file.type || '').trim().toLowerCase();
  const lowerName = (file.name || '').trim().toLowerCase();

  if (normalizedType === 'image/svg+xml' || lowerName.endsWith('.svg')) {
    return 'Les fichiers SVG ne sont pas autorisés. Utilisez PNG, JPEG ou WebP.';
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(normalizedType as AllowedImageMime)) {
    return 'Format d’image non pris en charge. Utilisez PNG, JPEG ou WebP.';
  }

  if (file.size <= 0) {
    return 'Le fichier image sélectionné est vide.';
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'L’image dépasse la taille maximale autorisée de 512 Ko.';
  }

  return null;
}

export function getSettingsErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export async function getSettings(signal?: AbortSignal): Promise<DahiraSettingsDto> {
  const { data } = await httpClient.get<{ settings: DahiraSettingsDto }>('/dahira/settings', {
    signal,
  });
  return data.settings;
}

export async function updateSettings(
  payload: DahiraSettingsUpdateInput,
): Promise<DahiraSettingsDto> {
  const { data } = await httpClient.patch<{ settings: DahiraSettingsDto }>(
    '/dahira/settings',
    payload,
  );
  return data.settings;
}

export async function uploadLogo(file: File): Promise<LogoUpdateResult> {
  const { data } = await httpClient.put<LogoUpdateResult>('/dahira/logo', file, {
    headers: { 'Content-Type': file.type },
  });
  return data;
}

export async function deleteLogo(): Promise<LogoDeleteResult> {
  const { data } = await httpClient.delete<LogoDeleteResult>('/dahira/logo');
  return data;
}

function extractExportFilename(disposition: unknown): string {
  if (typeof disposition === 'string') {
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    if (match?.[1]) {
      return match[1];
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  return `dahira-export-${today}.json`;
}

export async function downloadDahiraBackup(): Promise<{ blob: Blob; filename: string }> {
  const response = await httpClient.get<Blob>('/dahira/export', {
    responseType: 'blob',
  });
  const filename = extractExportFilename(response.headers?.['content-disposition']);
  return { blob: response.data, filename };
}

export async function listActivityLogs(
  params: ListActivityLogsParams = {},
  signal?: AbortSignal,
): Promise<ListActivityLogsResponse> {
  const query: Record<string, string | number> = {};
  if (params.category) query.category = params.category;
  if (params.actorAccountId) query.actorAccountId = params.actorAccountId;
  if (params.from) query.from = params.from;
  if (params.to) query.to = params.to;
  if (typeof params.limit === 'number') query.limit = params.limit;
  if (typeof params.offset === 'number') query.offset = params.offset;

  const { data } = await httpClient.get<ListActivityLogsResponse>('/activity-logs', {
    params: query,
    signal,
  });
  return data;
}

export const settingsApi = {
  getSettings,
  updateSettings,
  uploadLogo,
  deleteLogo,
  downloadDahiraBackup,
  listActivityLogs,
};
