import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import { isCashEntryType, isExpenseCategory, type CashEntryType } from '../../domain/cash.js';
import { assertValidFcfaAmount } from '../../domain/money.js';
import {
  addMonths,
  getCurrentYearMonthAndDay,
  isValidYearMonth,
} from '../../domain/sass.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type {
  CancelCashEntryResult,
  CashEntryDto,
  CashRepository,
  ListCashEntriesResult,
} from './cash.repository.js';

function parseStrictDateOnly(raw: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Date invalide (format attendu : AAAA-MM-JJ).',
    );
  }
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Date calendaire invalide.');
  }
  return d;
}

export function parseOptionalOccurredAt(raw: unknown, fallback: Date): Date {
  if (raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  if (typeof raw !== 'string') {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Date d’opération invalide.');
  }
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return parseStrictDateOnly(trimmed);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Date d’opération invalide.');
  }
  return parsed;
}

function getMonthUtcBounds(month: string): { start: Date; endExclusive: Date } {
  const [yStr, mStr] = month.split('-');
  const start = new Date(Date.UTC(Number.parseInt(yStr!, 10), Number.parseInt(mStr!, 10) - 1, 1));
  const next = addMonths(month, 1);
  const [nyStr, nmStr] = next.split('-');
  const endExclusive = new Date(
    Date.UTC(Number.parseInt(nyStr!, 10), Number.parseInt(nmStr!, 10) - 1, 1),
  );
  return { start, endExclusive };
}

export class CashService {
  constructor(
    private readonly repo: CashRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  async getSummary(
    actor: AuthenticatedContext,
    monthParam?: string,
    now: Date = new Date(),
  ): Promise<{
    month: string;
    monthlyTotalIn: number;
    monthlyTotalOut: number;
    balance: number;
  }> {
    const month = monthParam ?? getCurrentYearMonthAndDay(now).month;
    if (!isValidYearMonth(month)) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Paramètre month invalide (format attendu : AAAA-MM).',
      );
    }
    const { start, endExclusive } = getMonthUtcBounds(month);
    const summary = await this.repo.getMonthlySummary(actor.dahiraId!, start, endExclusive);
    return {
      month,
      monthlyTotalIn: summary.monthlyTotalIn,
      monthlyTotalOut: summary.monthlyTotalOut,
      balance: summary.balance,
    };
  }

  async listEntries(
    actor: AuthenticatedContext,
    filters: { type?: string; from?: string; to?: string } = {},
  ): Promise<ListCashEntriesResult> {
    assertHasPermission(actor.permissions, 'finances:manage');

    let type: CashEntryType | undefined;
    if (filters.type !== undefined && filters.type !== '') {
      if (!isCashEntryType(filters.type)) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Type d’écriture de caisse invalide.');
      }
      type = filters.type;
    }

    let from: Date | undefined;
    let toExclusive: Date | undefined;
    let toDate: Date | undefined;

    if (filters.from !== undefined && filters.from !== '') {
      from = parseStrictDateOnly(filters.from);
    }
    if (filters.to !== undefined && filters.to !== '') {
      toDate = parseStrictDateOnly(filters.to);
      toExclusive = new Date(toDate.getTime() + 24 * 60 * 60 * 1000);
    }

    if (from && toDate && from > toDate) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La date de début doit être antérieure ou égale à la date de fin.',
      );
    }

    return this.repo.listEntries(actor.dahiraId!, { type, from, toExclusive });
  }

  async createManualIn(
    actor: AuthenticatedContext,
    input: {
      amount: unknown;
      label: unknown;
      receiptReference: unknown;
      occurredAt?: unknown;
    },
    now: Date = new Date(),
  ): Promise<{ entry: CashEntryDto; balance: number }> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const amount = assertValidFcfaAmount(input.amount, 'Le montant de l’entrée');
    const label = typeof input.label === 'string' ? input.label.trim() : '';
    const receiptReference =
      typeof input.receiptReference === 'string' ? input.receiptReference.trim() : '';

    if (!label || label.length > 255) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le libellé est obligatoire.');
    }
    if (!receiptReference || receiptReference.length > 100) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La référence de reçu est obligatoire.',
      );
    }

    const occurredAt = parseOptionalOccurredAt(input.occurredAt, now);

    const res = await this.repo.createManualIn({
      dahiraId: actor.dahiraId!,
      amount,
      label,
      receiptReference,
      occurredAt,
      createdByAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'cash.entry_recorded',
      summary: `Entrée de caisse : ${label} (${amount} FCFA)`,
      targetType: 'cash_entry',
      targetId: res.entry.id,
      metadata: { direction: 'in', entryType: 'manual_in', amount, receiptReference },
    });
    return res;
  }

  async createExpense(
    actor: AuthenticatedContext,
    input: {
      amount: unknown;
      category: unknown;
      label: unknown;
      receiptReference: unknown;
      occurredAt?: unknown;
    },
    now: Date = new Date(),
  ): Promise<{ entry: CashEntryDto; balance: number }> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const amount = assertValidFcfaAmount(input.amount, 'Le montant de la dépense');
    if (!isExpenseCategory(input.category)) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La catégorie de dépense est obligatoire et doit être valide.',
      );
    }

    const label = typeof input.label === 'string' ? input.label.trim() : '';
    const receiptReference =
      typeof input.receiptReference === 'string' ? input.receiptReference.trim() : '';

    if (!label || label.length > 255) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le libellé de la dépense est obligatoire.');
    }
    if (!receiptReference || receiptReference.length > 100) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La référence de pièce ou reçu est obligatoire.',
      );
    }

    const occurredAt = parseOptionalOccurredAt(input.occurredAt, now);

    const res = await this.repo.createExpense({
      dahiraId: actor.dahiraId!,
      amount,
      category: input.category,
      label,
      receiptReference,
      occurredAt,
      createdByAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'cash.entry_recorded',
      summary: `Dépense enregistrée : ${label} (${amount} FCFA)`,
      targetType: 'cash_entry',
      targetId: res.entry.id,
      metadata: { direction: 'out', entryType: 'expense', category: input.category, amount, receiptReference },
    });
    return res;
  }

  async cancelEntry(
    actor: AuthenticatedContext,
    entryId: string,
    input: { reason: unknown },
    now: Date = new Date(),
  ): Promise<CancelCashEntryResult> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (!reason) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Le motif d’annulation est obligatoire.',
      );
    }

    const res = await this.repo.cancelEntry({
      dahiraId: actor.dahiraId!,
      entryId,
      reason,
      actorAccountId: actor.accountId,
      now,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'cash.entry_cancelled',
      summary: `Annulation écriture de caisse (${reason})`,
      targetType: 'cash_entry',
      targetId: entryId,
      metadata: { originalEntryId: entryId, reversalEntryId: res.reversalEntry.id, reason },
    });
    return res;
  }
}
