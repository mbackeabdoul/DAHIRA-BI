import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import {
  assertCanCancelCashEntry,
  assertExpenseWithinBalance,
  buildReversalReceiptReference,
  computeActiveCashTotals,
  computeCashBalance,
  EXPENSE_CATEGORIES,
  isExpenseCategory,
} from '../../../src/domain/cash.js';

describe('Domain: Immutable cash ledger, balance, totals and cancellation rules (RM-07..11)', () => {
  it('validates closed catalog of expense categories', () => {
    expect(EXPENSE_CATEGORIES).toEqual([
      'utilities',
      'rent',
      'event_logistics',
      'social_aid',
      'supplies',
      'transport',
      'other',
    ]);
    expect(isExpenseCategory('event_logistics')).toBe(true);
    expect(isExpenseCategory('utilities')).toBe(true);
    expect(isExpenseCategory('unknown')).toBe(false);
    expect(isExpenseCategory('')).toBe(false);
    expect(isExpenseCategory(null)).toBe(false);
  });

  it('computes cash balance as SUM(in) - SUM(out) and neutralizes reversed entries', () => {
    const balance = computeCashBalance([
      { direction: 'in', amount: 10000 },
      { direction: 'in', amount: 5000 },
      { direction: 'out', amount: 4000 },
      { direction: 'out', amount: 5000 }, // reversal of 5000 in
    ]);
    expect(balance).toBe(6000);
    expect(computeCashBalance([])).toBe(0);
  });

  it('computes active cash totals ignoring cancelled entries and reversals', () => {
    const totals = computeActiveCashTotals([
      { direction: 'in', entryType: 'sass_monthly', amount: 4000, isCancelled: false },
      { direction: 'in', entryType: 'sass_monthly', amount: 2000, isCancelled: true },
      { direction: 'out', entryType: 'reversal', amount: 2000, isCancelled: false },
      { direction: 'in', entryType: 'manual_in', amount: 15000, isCancelled: false },
      { direction: 'out', entryType: 'expense', amount: 7000, isCancelled: false },
      { direction: 'out', entryType: 'expense', amount: 3000, isCancelled: true },
      { direction: 'in', entryType: 'reversal', amount: 3000, isCancelled: false },
    ]);

    expect(totals).toEqual({
      sassMonthlyIn: 4000,
      collectionIn: 0,
      diayanteIn: 0,
      manualIn: 15000,
      totalIn: 19000,
      expensesOut: 7000,
      netPeriod: 12000,
    });
  });

  it('enforces RM-11: allows expense <= balance (including exact balance) and rejects expense > balance with 409 INSUFFICIENT_BALANCE', () => {
    expect(() => assertExpenseWithinBalance(20000, 20000)).not.toThrow();
    expect(() => assertExpenseWithinBalance(20000, 5000)).not.toThrow();

    try {
      assertExpenseWithinBalance(10000, 10001);
      expect.fail('Expected INSUFFICIENT_BALANCE');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      const err = error as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('INSUFFICIENT_BALANCE');
    }
  });

  it('enforces RM-10 and Q1 on cancellation: requires reason (400), forbids double cancel (409), forbids cancelling reversal (409), forbids negative balance (409)', () => {
    const trimmed = assertCanCancelCashEntry({
      entryType: 'manual_in',
      direction: 'in',
      amount: 5000,
      alreadyCancelled: false,
      reason: '  Erreur de saisie  ',
      currentBalance: 10000,
    });
    expect(trimmed).toBe('Erreur de saisie');

    // Reversing an expense is always allowed even when balance is 0 (it adds money back)
    expect(
      assertCanCancelCashEntry({
        entryType: 'expense',
        direction: 'out',
        amount: 5000,
        alreadyCancelled: false,
        reason: 'Dépense annulée',
        currentBalance: 0,
      }),
    ).toBe('Dépense annulée');

    // Missing or empty reason -> 400 VALIDATION_ERROR
    for (const badReason of ['', '   ', null, undefined]) {
      try {
        assertCanCancelCashEntry({
          entryType: 'manual_in',
          direction: 'in',
          amount: 1000,
          alreadyCancelled: false,
          reason: badReason,
          currentBalance: 5000,
        });
        expect.fail('Expected VALIDATION_ERROR');
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }

    // Cancelling a reversal -> 409 CANNOT_CANCEL_REVERSAL
    try {
      assertCanCancelCashEntry({
        entryType: 'reversal',
        direction: 'out',
        amount: 1000,
        alreadyCancelled: false,
        reason: 'Motif valide',
        currentBalance: 5000,
      });
      expect.fail('Expected CANNOT_CANCEL_REVERSAL');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CANNOT_CANCEL_REVERSAL');
    }

    // Double cancel -> 409 ALREADY_CANCELLED
    try {
      assertCanCancelCashEntry({
        entryType: 'sass_monthly',
        direction: 'in',
        amount: 2000,
        alreadyCancelled: true,
        reason: 'Seconde tentative',
        currentBalance: 5000,
      });
      expect.fail('Expected ALREADY_CANCELLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('ALREADY_CANCELLED');
    }

    // Reversing an inflow when balance < entry.amount -> 409 INSUFFICIENT_BALANCE
    try {
      assertCanCancelCashEntry({
        entryType: 'manual_in',
        direction: 'in',
        amount: 10000,
        alreadyCancelled: false,
        reason: 'Annulation entrée déjà dépensée',
        currentBalance: 4000,
      });
      expect.fail('Expected INSUFFICIENT_BALANCE');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('INSUFFICIENT_BALANCE');
    }
  });

  it('builds deterministic reversal receipt reference', () => {
    expect(buildReversalReceiptReference('REC-2026-001')).toBe('ANN-REC-2026-001');
    expect(buildReversalReceiptReference('REC-2026-001', 'a1b2')).toBe('ANN-REC-2026-001-a1b2');
  });
});
