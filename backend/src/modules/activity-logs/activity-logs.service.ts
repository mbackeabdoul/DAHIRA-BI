import { assertIsDieuwrigne, DomainError } from '../../domain/access-control.js';
import {
  validateActivityCategory,
  validateActivityLogDateRange,
  type ActivityCategory,
} from '../../domain/activity-log.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  ActivityLogsRepository,
  ListActivityLogsResult,
} from './activity-logs.repository.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseBoundedInt(
  raw: string | undefined,
  defaultValue: number,
  min: number,
  max: number,
  label: string,
): number {
  if (raw === undefined || raw === '') return defaultValue;
  if (!/^\d+$/.test(raw.trim())) {
    throw new DomainError(400, 'VALIDATION_ERROR', `Le paramètre ${label} est invalide.`);
  }
  const value = Number.parseInt(raw.trim(), 10);
  if (Number.isNaN(value) || value < min || value > max) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le paramètre ${label} doit être compris entre ${min} et ${max}.`,
    );
  }
  return value;
}

export class ActivityLogsService {
  constructor(private readonly repo: ActivityLogsRepository) {}

  async listLogs(
    actor: AuthenticatedContext,
    filters: {
      category?: string;
      actorAccountId?: string;
      from?: string;
      to?: string;
      limit?: string;
      offset?: string;
    } = {},
  ): Promise<ListActivityLogsResult> {
    // RM-22: Strictly Dieuwrigne only, checked before any query
    assertIsDieuwrigne(actor.accountType);

    let category: ActivityCategory | undefined;
    if (filters.category !== undefined && filters.category !== '') {
      category = validateActivityCategory(filters.category);
    }

    let actorAccountId: string | undefined;
    if (filters.actorAccountId !== undefined && filters.actorAccountId !== '') {
      const trimmed = filters.actorAccountId.trim();
      if (!UUID_REGEX.test(trimmed)) {
        throw new DomainError(
          400,
          'VALIDATION_ERROR',
          'Le paramètre actorAccountId doit être un UUID valide.',
        );
      }
      actorAccountId = trimmed;
    }

    const { fromDate, toDate } = validateActivityLogDateRange(
      filters.from !== undefined && filters.from !== '' ? filters.from : undefined,
      filters.to !== undefined && filters.to !== '' ? filters.to : undefined,
    );

    const limit = parseBoundedInt(filters.limit, 50, 1, 200, 'limit');
    const offset = parseBoundedInt(filters.offset, 0, 0, 100_000, 'offset');

    return this.repo.list({
      dahiraId: actor.dahiraId!,
      category,
      actorAccountId,
      fromDate,
      toDate,
      limit,
      offset,
    });
  }
}
