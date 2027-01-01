import { DomainError } from './access-control.js';

export const DAHIRA_EXPORT_FORMAT_VERSION = 1 as const;

const dakarDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Dakar',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const FORBIDDEN_KEY_FRAGMENTS = [
  'passwordhash',
  'password_hash',
  'temporarypassword',
  'temporary_password',
  'tokenhash',
  'token_hash',
  'password',
  'secret',
  'sessiontoken',
  'session_token',
  'refreshtoken',
  'refresh_token',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
  'logobytes',
  'logo_bytes',
  'photobytes',
  'photo_bytes',
] as const;

export interface DahiraExportInput {
  exportedAt: Date;
  dahira: {
    id: string;
    name: string;
    city: string;
    address: string | null;
    description: string | null;
    status: string;
    hasLogo: boolean;
    logoUpdatedAt: string | null;
    createdAt: string;
  };
  members: unknown[];
  roles: unknown[];
  sass: {
    config: unknown;
    monthlyRates: unknown[];
    payments: unknown[];
    exemptions: unknown[];
  };
  collections: unknown[];
  diayante: {
    campaigns: unknown[];
    donations: unknown[];
  };
  cashEntries: unknown[];
  events: unknown[];
  activityLogs: unknown[];
}

export interface DahiraExportPayload {
  formatVersion: typeof DAHIRA_EXPORT_FORMAT_VERSION;
  exportedAt: string;
  dahira: DahiraExportInput['dahira'];
  members: unknown[];
  roles: unknown[];
  sass: DahiraExportInput['sass'];
  collections: unknown[];
  diayante: DahiraExportInput['diayante'];
  cashEntries: unknown[];
  events: unknown[];
  activityLogs: unknown[];
}

function isForbiddenExportKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return FORBIDDEN_KEY_FRAGMENTS.some((fragment) => normalized.includes(fragment));
}

function isArgon2HashString(value: string): boolean {
  return value.startsWith('$argon2');
}

function inspectExportValue(value: unknown, seen: WeakSet<object>): void {
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === 'string') {
    if (isArgon2HashString(value)) {
      throw new DomainError(
        500,
        'INTERNAL_ERROR',
        'Export bloqué : empreinte cryptographique sensible détectée.',
      );
    }
    return;
  }
  if (typeof value !== 'object') {
    return;
  }
  if (value instanceof Uint8Array) {
    throw new DomainError(
      500,
      'INTERNAL_ERROR',
      'Export bloqué : donnée binaire brute non autorisée dans l’export JSON.',
    );
  }
  if (value instanceof Date) {
    return;
  }
  if (seen.has(value)) {
    return;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    for (const item of value) {
      inspectExportValue(item, seen);
    }
    return;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (isForbiddenExportKey(key)) {
      throw new DomainError(
        500,
        'INTERNAL_ERROR',
        `Export bloqué : clé sensible interdite détectée (${key}).`,
      );
    }
    inspectExportValue(nested, seen);
  }
}

export function assertExportPayloadSafe(payload: unknown): void {
  inspectExportValue(payload, new WeakSet<object>());
}

export function buildDahiraExportFilename(exportedAt: Date): string {
  const parts = dakarDateFormatter.formatToParts(exportedAt);
  const year = parts.find((p) => p.type === 'year')?.value ?? '0000';
  const month = parts.find((p) => p.type === 'month')?.value ?? '00';
  const day = parts.find((p) => p.type === 'day')?.value ?? '00';
  return `dahira-export-${year}-${month}-${day}.json`;
}

export function buildDahiraExportPayload(input: DahiraExportInput): DahiraExportPayload {
  const payload: DahiraExportPayload = {
    formatVersion: DAHIRA_EXPORT_FORMAT_VERSION,
    exportedAt: input.exportedAt.toISOString(),
    dahira: input.dahira,
    members: input.members,
    roles: input.roles,
    sass: input.sass,
    collections: input.collections,
    diayante: input.diayante,
    cashEntries: input.cashEntries,
    events: input.events,
    activityLogs: input.activityLogs,
  };

  assertExportPayloadSafe(payload);
  return payload;
}
