import crypto from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  assertCanCancelCashEntry,
  assertExpenseWithinBalance,
  buildReversalReceiptReference,
  computeActiveCashTotals,
  computeCashBalance,
  type CashEntryDirection,
  type CashEntryType,
  type ExpenseCategory,
} from '../../domain/cash.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type {
  CancelCashEntryResult,
  CashEntryDto,
  CashRepository,
  ListCashEntriesResult,
  MonthlyCashSummaryRecord,
} from './cash.repository.js';

const CASH_ENTRY_INCLUDE = {
  createdBy: { select: { id: true, fullName: true } },
  reversedBy: { select: { id: true } },
  sassPayment: { select: { id: true } },
} as const;

type CashEntryRow = Prisma.CashEntryGetPayload<{ include: typeof CASH_ENTRY_INCLUDE }>;

export function mapCashEntry(row: CashEntryRow): CashEntryDto {
  return {
    id: row.id,
    direction: row.direction as CashEntryDirection,
    entryType: row.entryType as CashEntryType,
    category: (row.category as ExpenseCategory | null) ?? null,
    amount: row.amount,
    label: row.label,
    receiptReference: row.receiptReference,
    occurredAt: row.occurredAt,
    createdBy: {
      accountId: row.createdBy.id,
      fullName: row.createdBy.fullName,
    },
    isCancelled: row.reversedBy !== null,
    reversalOfEntryId: row.reversalOfEntryId,
    reversedByEntryId: row.reversedBy?.id ?? null,
    cancellationReason: row.cancellationReason,
    sassPaymentId: row.sassPayment?.id ?? null,
    createdAt: row.createdAt,
  };
}

async function lockDahiraFinance(tx: Prisma.TransactionClient, dahiraId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('finance'), hashtext(${dahiraId}))`;
}

async function computeDahiraBalanceTx(
  tx: Prisma.TransactionClient | PrismaClient,
  dahiraId: string,
): Promise<number> {
  const rows = await tx.cashEntry.findMany({
    where: { dahiraId },
    select: { direction: true, amount: true },
  });
  return computeCashBalance(
    rows.map((r) => ({ direction: r.direction as CashEntryDirection, amount: r.amount })),
  );
}

export class PrismaCashRepository implements CashRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getMonthlySummary(
    dahiraId: string,
    monthStart: Date,
    monthEndExclusive: Date,
  ): Promise<MonthlyCashSummaryRecord> {
    const [balance, monthEntries] = await Promise.all([
      computeDahiraBalanceTx(this.prisma, dahiraId),
      this.prisma.cashEntry.findMany({
        where: {
          dahiraId,
          occurredAt: { gte: monthStart, lt: monthEndExclusive },
        },
        select: {
          direction: true,
          entryType: true,
          amount: true,
          reversedBy: { select: { id: true } },
        },
      }),
    ]);

    const totals = computeActiveCashTotals(
      monthEntries.map((row) => ({
        direction: row.direction as CashEntryDirection,
        entryType: row.entryType as CashEntryType,
        amount: row.amount,
        isCancelled: row.reversedBy !== null,
      })),
    );

    return {
      monthlyTotalIn: totals.totalIn,
      monthlyTotalOut: totals.expensesOut,
      balance,
    };
  }

  async listEntries(
    dahiraId: string,
    filters: {
      type?: CashEntryType;
      from?: Date;
      toExclusive?: Date;
    },
  ): Promise<ListCashEntriesResult> {
    const dateFilter: Prisma.DateTimeFilter | undefined =
      filters.from || filters.toExclusive
        ? {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.toExclusive ? { lt: filters.toExclusive } : {}),
          }
        : undefined;

    const [balance, periodRows] = await Promise.all([
      computeDahiraBalanceTx(this.prisma, dahiraId),
      this.prisma.cashEntry.findMany({
        where: {
          dahiraId,
          ...(dateFilter ? { occurredAt: dateFilter } : {}),
        },
        include: CASH_ENTRY_INCLUDE,
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    const allDtos = periodRows.map(mapCashEntry);
    const totals = computeActiveCashTotals(allDtos);
    const entries = filters.type
      ? allDtos.filter((entry) => entry.entryType === filters.type)
      : allDtos;

    return { balance, totals, entries };
  }

  async createManualIn(input: {
    dahiraId: string;
    amount: number;
    label: string;
    receiptReference: string;
    occurredAt: Date;
    createdByAccountId: string;
  }): Promise<{ entry: CashEntryDto; balance: number }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockDahiraFinance(tx, input.dahiraId);
        const currentBalance = await computeDahiraBalanceTx(tx, input.dahiraId);

        const created = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'in',
            entryType: 'manual_in',
            category: null,
            amount: input.amount,
            label: input.label,
            receiptReference: input.receiptReference,
            occurredAt: input.occurredAt,
            createdByAccountId: input.createdByAccountId,
          },
          include: CASH_ENTRY_INCLUDE,
        });

        return {
          entry: mapCashEntry(created),
          balance: currentBalance + input.amount,
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'receipt_reference', 'receiptReference')) {
        throw new DomainError(
          409,
          'RECEIPT_REFERENCE_ALREADY_EXISTS',
          'Cette référence de reçu est déjà utilisée dans cette dahira.',
        );
      }
      throw error;
    }
  }

  async createExpense(input: {
    dahiraId: string;
    amount: number;
    category: ExpenseCategory;
    label: string;
    receiptReference: string;
    occurredAt: Date;
    createdByAccountId: string;
  }): Promise<{ entry: CashEntryDto; balance: number }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockDahiraFinance(tx, input.dahiraId);
        const currentBalance = await computeDahiraBalanceTx(tx, input.dahiraId);

        assertExpenseWithinBalance(currentBalance, input.amount);

        const created = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'out',
            entryType: 'expense',
            category: input.category,
            amount: input.amount,
            label: input.label,
            receiptReference: input.receiptReference,
            occurredAt: input.occurredAt,
            createdByAccountId: input.createdByAccountId,
          },
          include: CASH_ENTRY_INCLUDE,
        });

        return {
          entry: mapCashEntry(created),
          balance: currentBalance - input.amount,
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'receipt_reference', 'receiptReference')) {
        throw new DomainError(
          409,
          'RECEIPT_REFERENCE_ALREADY_EXISTS',
          'Cette référence de pièce ou reçu est déjà utilisée dans cette dahira.',
        );
      }
      throw error;
    }
  }

  async cancelEntry(input: {
    dahiraId: string;
    entryId: string;
    reason: string;
    actorAccountId: string;
    now: Date;
  }): Promise<CancelCashEntryResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockDahiraFinance(tx, input.dahiraId);

        const target = await tx.cashEntry.findFirst({
          where: { id: input.entryId, dahiraId: input.dahiraId },
          include: {
            reversedBy: { select: { id: true } },
            sassPayment: { select: { id: true, status: true } },
          },
        });

        if (!target) {
          throw new DomainError(404, 'NOT_FOUND', 'Écriture de caisse introuvable.');
        }

        const currentBalance = await computeDahiraBalanceTx(tx, input.dahiraId);

        const trimmedReason = assertCanCancelCashEntry({
          entryType: target.entryType as CashEntryType,
          direction: target.direction as CashEntryDirection,
          amount: target.amount,
          alreadyCancelled: target.reversedBy !== null,
          reason: input.reason,
          currentBalance,
        });

        let reversalRef = buildReversalReceiptReference(target.receiptReference);
        for (let attempt = 0; attempt < 5; attempt++) {
          const exists = await tx.cashEntry.findUnique({
            where: {
              dahiraId_receiptReference: {
                dahiraId: input.dahiraId,
                receiptReference: reversalRef,
              },
            },
            select: { id: true },
          });
          if (!exists) break;
          reversalRef = buildReversalReceiptReference(
            target.receiptReference,
            crypto.randomBytes(2).toString('hex'),
          );
        }

        const reversalDirection: CashEntryDirection = target.direction === 'in' ? 'out' : 'in';

        const reversalRow = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: reversalDirection,
            entryType: 'reversal',
            category: null,
            amount: target.amount,
            label: `Annulation : ${target.label}`,
            receiptReference: reversalRef,
            occurredAt: input.now,
            createdByAccountId: input.actorAccountId,
            reversalOfEntryId: target.id,
            cancellationReason: trimmedReason,
          },
          include: CASH_ENTRY_INCLUDE,
        });

        let cancelledSassPaymentId: string | null = null;
        if (target.sassPayment && target.sassPayment.status === 'active') {
          await tx.sassPayment.update({
            where: { id: target.sassPayment.id },
            data: {
              status: 'cancelled',
              cancelledAt: input.now,
              cancelledByAccountId: input.actorAccountId,
              cancellationReason: trimmedReason,
            },
          });
          cancelledSassPaymentId = target.sassPayment.id;
        }

        const newBalance =
          reversalDirection === 'in'
            ? currentBalance + target.amount
            : currentBalance - target.amount;

        return {
          reversalEntry: mapCashEntry(reversalRow),
          cancelledEntryId: target.id,
          cancelledSassPaymentId,
          balance: newBalance,
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'reversal_of_entry_id', 'reversalOfEntryId')) {
        throw new DomainError(
          409,
          'ALREADY_CANCELLED',
          'Cette écriture de caisse a déjà été annulée.',
        );
      }
      throw error;
    }
  }
}
