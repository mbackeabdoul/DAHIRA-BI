import { describe, expect, it } from 'vitest';
import {
  assertCanReadMemberCard,
  DomainError,
  type ErrorCode,
} from '../../src/domain/access-control.js';
import {
  assertCanCancelCashEntry,
  CASH_ENTRY_TYPES,
  computeActiveCashTotals,
  isCashEntryType,
} from '../../src/domain/cash.js';

describe('Domain: Lot 3 cash extensions and member card access control (L3-09, L3-12..14)', () => {
  it('recognizes collection and diayante as valid CashEntryType values', () => {
    expect(CASH_ENTRY_TYPES).toEqual([
      'sass_monthly',
      'collection',
      'diayante',
      'manual_in',
      'expense',
      'reversal',
    ]);
    expect(isCashEntryType('collection')).toBe(true);
    expect(isCashEntryType('diayante')).toBe(true);
    expect(isCashEntryType('sass_monthly')).toBe(true);
    expect(isCashEntryType('unknown_type')).toBe(false);
  });

  it('computes active cash totals separately for sassMonthlyIn, collectionIn, diayanteIn and manualIn', () => {
    const totals = computeActiveCashTotals([
      { direction: 'in', entryType: 'sass_monthly', amount: 4000, isCancelled: false },
      { direction: 'in', entryType: 'collection', amount: 5000, isCancelled: false },
      { direction: 'in', entryType: 'collection', amount: 3000, isCancelled: true },
      { direction: 'in', entryType: 'diayante', amount: 6000, isCancelled: false },
      { direction: 'in', entryType: 'diayante', amount: 2000, isCancelled: true },
      { direction: 'in', entryType: 'manual_in', amount: 2500, isCancelled: false },
      { direction: 'out', entryType: 'expense', amount: 3500, isCancelled: false },
      { direction: 'out', entryType: 'reversal', amount: 5000, isCancelled: false },
    ]);

    expect(totals).toEqual({
      sassMonthlyIn: 4000,
      collectionIn: 5000,
      diayanteIn: 6000,
      manualIn: 2500,
      totalIn: 17500,
      expensesOut: 3500,
      netPeriod: 14000,
    });
  });

  it('applies cancellation guards to collection and diayante cash entries (RM-10, RM-11)', () => {
    expect(
      assertCanCancelCashEntry({
        entryType: 'collection',
        direction: 'in',
        amount: 5000,
        alreadyCancelled: false,
        reason: 'Doublon reçu papier',
        currentBalance: 15000,
      }),
    ).toBe('Doublon reçu papier');

    expect(
      assertCanCancelCashEntry({
        entryType: 'diayante',
        direction: 'in',
        amount: 10000,
        alreadyCancelled: false,
        reason: 'Erreur montant',
        currentBalance: 10000,
      }),
    ).toBe('Erreur montant');

    try {
      assertCanCancelCashEntry({
        entryType: 'collection',
        direction: 'in',
        amount: 10000,
        alreadyCancelled: false,
        reason: 'Annulation impossible',
        currentBalance: 2000,
      });
      expect.fail('Expected INSUFFICIENT_BALANCE');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('INSUFFICIENT_BALANCE');
    }
  });

  it('enforces RM-04 and RM-05 on assertCanReadMemberCard (own card or members:manage only)', () => {
    expect(() => assertCanReadMemberCard('m1', 'm1', [])).not.toThrow();
    expect(() => assertCanReadMemberCard('m1', 'm2', ['members:manage'])).not.toThrow();

    for (const perms of [[] as const, ['finances:manage'] as const]) {
      try {
        assertCanReadMemberCard('m1', 'm2', perms);
        expect.fail('Expected FORBIDDEN');
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(403);
        expect(err.code).toBe('FORBIDDEN');
      }
    }

    const lot3ErrorCodes: ErrorCode[] = [
      'COLLECTION_CLOSED',
      'COLLECTION_ALREADY_CLOSED',
      'MEMBER_NOT_IN_COLLECTION',
      'CAMPAIGN_CLOSED',
      'CAMPAIGN_ALREADY_CLOSED',
      'ALREADY_CONFIRMED',
    ];
    expect(lot3ErrorCodes).toHaveLength(6);
  });
});
