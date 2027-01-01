import type {
  ActiveCashTotals,
  CashEntryDirection,
  CashEntryType,
  ExpenseCategory,
} from '../../domain/cash.js';

export interface CashEntryDto {
  id: string;
  direction: CashEntryDirection;
  entryType: CashEntryType;
  category: ExpenseCategory | null;
  amount: number;
  label: string;
  receiptReference: string;
  occurredAt: Date;
  createdBy: {
    accountId: string;
    fullName: string;
  };
  isCancelled: boolean;
  reversalOfEntryId: string | null;
  reversedByEntryId: string | null;
  cancellationReason: string | null;
  sassPaymentId: string | null;
  collectionPaymentId: string | null;
  diayanteDonationId: string | null;
  createdAt: Date;
}

export interface MonthlyCashSummaryRecord {
  monthlyTotalIn: number;
  monthlyTotalOut: number;
  balance: number;
}

export interface ListCashEntriesResult {
  balance: number;
  totals: ActiveCashTotals;
  entries: CashEntryDto[];
}

export interface CancelCashEntryResult {
  reversalEntry: CashEntryDto;
  cancelledEntryId: string;
  cancelledSassPaymentId: string | null;
  cancelledCollectionPaymentId: string | null;
  cancelledDiayanteDonationId: string | null;
  balance: number;
}

/**
 * Immutable cash ledger repository interface.
 * Intentionally defines NO update or delete methods (RM-09 / AGENTS.md).
 */
export interface CashRepository {
  getMonthlySummary(
    dahiraId: string,
    monthStart: Date,
    monthEndExclusive: Date,
  ): Promise<MonthlyCashSummaryRecord>;

  listEntries(
    dahiraId: string,
    filters: {
      type?: CashEntryType;
      from?: Date;
      toExclusive?: Date;
    },
  ): Promise<ListCashEntriesResult>;

  createManualIn(input: {
    dahiraId: string;
    amount: number;
    label: string;
    receiptReference: string;
    occurredAt: Date;
    createdByAccountId: string;
  }): Promise<{ entry: CashEntryDto; balance: number }>;

  createExpense(input: {
    dahiraId: string;
    amount: number;
    category: ExpenseCategory;
    label: string;
    receiptReference: string;
    occurredAt: Date;
    createdByAccountId: string;
  }): Promise<{ entry: CashEntryDto; balance: number }>;

  cancelEntry(input: {
    dahiraId: string;
    entryId: string;
    reason: string;
    actorAccountId: string;
    now: Date;
  }): Promise<CancelCashEntryResult>;
}
