import type { Prisma } from '@prisma/client';
import type {
  CashEntryDirection,
  CashEntryType,
  ExpenseCategory,
} from '../../domain/cash.js';
import type { CashEntryDto } from './cash.repository.js';

export const CASH_ENTRY_INCLUDE = {
  createdBy: { select: { id: true, fullName: true } },
  reversedBy: { select: { id: true } },
  sassPayment: { select: { id: true } },
  collectionPayment: { select: { id: true } },
  diayanteDonation: { select: { id: true } },
} as const;

export type CashEntryRow = Prisma.CashEntryGetPayload<{
  include: typeof CASH_ENTRY_INCLUDE;
}>;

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
    collectionPaymentId: row.collectionPayment?.id ?? null,
    diayanteDonationId: row.diayanteDonation?.id ?? null,
    createdAt: row.createdAt,
  };
}
