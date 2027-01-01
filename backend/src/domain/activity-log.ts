import { DomainError } from './access-control.js';

export const ACTIVITY_CATEGORIES = [
  'members',
  'roles',
  'finances',
  'events',
  'settings',
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_ACTIONS = [
  'member.created',
  'member.updated',
  'member.status_changed',
  'member.password_reset',
  'member.csv_imported',
  'member.photo_updated',
  'member.photo_deleted',
  'role.created',
  'role.updated',
  'role.deleted',
  'role.assignments_updated',
  'sass.config_updated',
  'sass.payment_recorded',
  'sass.exemption_created',
  'cash.entry_recorded',
  'cash.entry_cancelled',
  'collection.created',
  'collection.payment_recorded',
  'collection.closed',
  'collection.event_linked',
  'diayante.campaign_created',
  'diayante.campaign_closed',
  'diayante.donation_recorded',
  'diayante.donation_confirmed',
  'event.created',
  'event.updated',
  'event.cancelled',
  'event.participants_updated',
  'event.attendance_updated',
  'settings.updated',
  'settings.logo_updated',
  'settings.logo_deleted',
  'settings.export_downloaded',
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

const ACTIVITY_CATEGORY_SET = new Set<string>(ACTIVITY_CATEGORIES);

const SENSITIVE_METADATA_FRAGMENTS = [
  'password',
  'hash',
  'token',
  'secret',
  'cookie',
  'authorization',
  'apikey',
  'api_key',
  'privatekey',
  'private_key',
] as const;

const MAX_SANITIZE_DEPTH = 6;

export function isActivityCategory(value: string): value is ActivityCategory {
  return ACTIVITY_CATEGORY_SET.has(value);
}

export function validateActivityCategory(value: unknown): ActivityCategory {
  if (typeof value !== 'string' || !isActivityCategory(value)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `La catégorie d’activité doit être parmi : ${ACTIVITY_CATEGORIES.join(', ')}.`,
    );
  }
  return value;
}

function isSensitiveMetadataKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return SENSITIVE_METADATA_FRAGMENTS.some((fragment) => normalized.includes(fragment));
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (depth > MAX_SANITIZE_DEPTH || value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return undefined;
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    return value.startsWith('$argon2') ? undefined : value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof Uint8Array) {
    return undefined;
  }
  if (Array.isArray(value)) {
    const cleaned: unknown[] = [];
    for (const item of value) {
      const sanitized = sanitizeValue(item, depth + 1);
      if (sanitized !== undefined) {
        cleaned.push(sanitized);
      }
    }
    return cleaned;
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveMetadataKey(key)) {
        continue;
      }
      const sanitized = sanitizeValue(nested, depth + 1);
      if (sanitized !== undefined) {
        output[key] = sanitized;
      }
    }
    return output;
  }
  return undefined;
}

export function sanitizeActivityMetadata(
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (metadata === null || metadata === undefined) {
    return null;
  }
  const cleaned = sanitizeValue(metadata, 0);
  if (typeof cleaned === 'object' && cleaned !== null && !Array.isArray(cleaned)) {
    return cleaned as Record<string, unknown>;
  }
  return null;
}

function parseFilterDate(value: string, bound: 'from' | 'to'): Date {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Date de filtre invalide.');
  }
  const isoValue = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}${bound === 'from' ? 'T00:00:00.000Z' : 'T23:59:59.999Z'}`
    : trimmed;
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Date de filtre invalide.');
  }
  return parsed;
}

export function validateActivityLogDateRange(
  from?: string | null,
  to?: string | null,
): { fromDate?: Date; toDate?: Date } {
  const fromDate = from !== null && from !== undefined ? parseFilterDate(from, 'from') : undefined;
  const toDate = to !== null && to !== undefined ? parseFilterDate(to, 'to') : undefined;

  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'La date de début doit être antérieure ou égale à la date de fin.',
    );
  }

  return { fromDate, toDate };
}
