import { DomainError } from './access-control.js';
import { assertValidFcfaAmount } from './money.js';

export type CashEntryDirection = 'in' | 'out';

export const CASH_ENTRY_TYPES = [
  'sass_monthly',
  'collection',
  'diayante',
  'manual_in',
  'expense',
  'reversal',
] as const;

export type CashEntryType = (typeof CASH_ENTRY_TYPES)[number];

const CASH_ENTRY_TYPE_SET = new Set<string>(CASH_ENTRY_TYPES);

export function isCashEntryType(value: unknown): value is CashEntryType {
  return typeof value === 'string' && CASH_ENTRY_TYPE_SET.has(value);
}

export const EXPENSE_CATEGORIES = [
  'utilities',
  'rent',
  'event_logistics',
  'social_aid',
  'supplies',
  'transport',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  utilities: 'Eau / Électricité',
  rent: 'Loyer / Local',
  event_logistics: 'Organisation & logistique',
  social_aid: 'Aide sociale',
  supplies: 'Fournitures & matériel',
  transport: 'Transport',
  other: 'Autre',
};

const EXPENSE_CATEGORY_SET = new Set<string>(EXPENSE_CATEGORIES);

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && EXPENSE_CATEGORY_SET.has(value);
}

export function computeCashBalance(
  entries: readonly { direction: CashEntryDirection; amount: number }[],
): number {
  let balance = 0;
  for (const entry of entries) {
    if (entry.direction === 'in') {
      balance += entry.amount;
    } else {
      balance -= entry.amount;
    }
  }
  return balance;
}

export interface ActiveCashTotals {
  sassMonthlyIn: number;
  collectionIn: number;
  diayanteIn: number;
  manualIn: number;
  totalIn: number;
  expensesOut: number;
  netPeriod: number;
}

export function computeActiveCashTotals(
  entries: readonly {
    direction: CashEntryDirection;
    entryType: CashEntryType;
    amount: number;
    isCancelled: boolean;
  }[],
): ActiveCashTotals {
  let sassMonthlyIn = 0;
  let collectionIn = 0;
  let diayanteIn = 0;
  let manualIn = 0;
  let expensesOut = 0;

  for (const entry of entries) {
    if (entry.isCancelled || entry.entryType === 'reversal') {
      continue;
    }
    if (entry.entryType === 'sass_monthly') {
      sassMonthlyIn += entry.amount;
    } else if (entry.entryType === 'collection') {
      collectionIn += entry.amount;
    } else if (entry.entryType === 'diayante') {
      diayanteIn += entry.amount;
    } else if (entry.entryType === 'manual_in') {
      manualIn += entry.amount;
    } else if (entry.entryType === 'expense') {
      expensesOut += entry.amount;
    }
  }

  const totalIn = sassMonthlyIn + collectionIn + diayanteIn + manualIn;
  return {
    sassMonthlyIn,
    collectionIn,
    diayanteIn,
    manualIn,
    totalIn,
    expensesOut,
    netPeriod: totalIn - expensesOut,
  };
}

export function assertExpenseWithinBalance(balance: number, expenseAmount: number): void {
  const validAmount = assertValidFcfaAmount(expenseAmount, 'Le montant de la dépense');
  if (validAmount > balance) {
    throw new DomainError(
      409,
      'INSUFFICIENT_BALANCE',
      'Solde de caisse insuffisant pour enregistrer cette dépense.',
    );
  }
}

export function assertCanCancelCashEntry(params: {
  entryType: CashEntryType;
  direction: CashEntryDirection;
  amount: number;
  alreadyCancelled: boolean;
  reason: unknown;
  currentBalance: number;
}): string {
  const trimmedReason = typeof params.reason === 'string' ? params.reason.trim() : '';
  if (!trimmedReason) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le motif d’annulation est obligatoire.',
    );
  }
  if (trimmedReason.length > 500) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le motif d’annulation ne peut pas dépasser 500 caractères.',
    );
  }

  if (params.entryType === 'reversal') {
    throw new DomainError(
      409,
      'CANNOT_CANCEL_REVERSAL',
      'Une contre-écriture d’annulation ne peut pas être annulée.',
    );
  }

  if (params.alreadyCancelled) {
    throw new DomainError(
      409,
      'ALREADY_CANCELLED',
      'Cette écriture de caisse a déjà été annulée.',
    );
  }

  if (params.direction === 'in' && params.currentBalance < params.amount) {
    throw new DomainError(
      409,
      'INSUFFICIENT_BALANCE',
      'Annulation impossible : le solde de caisse deviendrait négatif.',
    );
  }

  return trimmedReason;
}

export function buildReversalReceiptReference(originalReference: string, suffix?: string): string {
  return suffix ? `ANN-${originalReference}-${suffix}` : `ANN-${originalReference}`;
}
