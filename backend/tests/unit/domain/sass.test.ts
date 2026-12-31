import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import {
  addMonths,
  allocateSassPayment,
  compareYearMonth,
  computeMemberMonthStatus,
  computeMemberSassSummary,
  computeSassOverviewMetrics,
  enumerateMonths,
  getCurrentYearMonthAndDay,
  isValidYearMonth,
  resolveMonthlyRate,
  validateSassConfigInput,
} from '../../../src/domain/sass.js';

describe('Domain: Sass monthly helpers, versioned rates, allocation and statuses (L2-01..05, RM-07, RM-13)', () => {
  it('validates, compares, adds and enumerates YYYY-MM months in Africa/Dakar', () => {
    expect(isValidYearMonth('2026-01')).toBe(true);
    expect(isValidYearMonth('2026-12')).toBe(true);
    expect(isValidYearMonth('2026-00')).toBe(false);
    expect(isValidYearMonth('2026-13')).toBe(false);
    expect(isValidYearMonth('26-01')).toBe(false);
    expect(isValidYearMonth('2026-1')).toBe(false);

    expect(compareYearMonth('2025-12', '2026-01')).toBeLessThan(0);
    expect(compareYearMonth('2026-05', '2026-05')).toBe(0);
    expect(compareYearMonth('2026-06', '2026-05')).toBeGreaterThan(0);

    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(enumerateMonths('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(enumerateMonths('2026-05', '2026-04')).toEqual([]);

    const dakar = getCurrentYearMonthAndDay(new Date('2026-03-15T23:30:00.000Z'));
    expect(dakar).toEqual({ month: '2026-03', day: 15 });
  });

  it('validates Sass config parameters (monthlyAmount > 0, dueDay 1..28, lateThresholdMonths 1..12)', () => {
    expect(
      validateSassConfigInput({ monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 2 }),
    ).toEqual({ monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 2 });

    const invalidInputs = [
      { monthlyAmount: 0, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: -2000, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: 1500.5, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 0, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 29, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 31, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 0 },
      { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: -1 },
      { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 13 },
    ];

    for (const input of invalidInputs) {
      expect(() => validateSassConfigInput(input)).toThrowError(DomainError);
    }
  });

  it('resolves versioned monthly rates non-retroactively', () => {
    const rates = [
      { effectiveFromMonth: '2026-01', monthlyAmount: 2000 },
      { effectiveFromMonth: '2026-04', monthlyAmount: 3000 },
      { effectiveFromMonth: '2026-07', monthlyAmount: 2500 },
    ];
    expect(resolveMonthlyRate('2026-01', rates)).toBe(2000);
    expect(resolveMonthlyRate('2026-03', rates)).toBe(2000);
    expect(resolveMonthlyRate('2026-04', rates)).toBe(3000);
    expect(resolveMonthlyRate('2026-06', rates)).toBe(3000);
    expect(resolveMonthlyRate('2026-09', rates)).toBe(2500);

    expect(() => resolveMonthlyRate('2025-12', rates)).toThrowError(DomainError);
    expect(() => resolveMonthlyRate('2026-01', [])).toThrowError(DomainError);
  });

  it('allocates payments strictly oldest arrears -> current -> advance, skipping exempt months and preserving frozen expectedAmount', () => {
    const rates = [
      { effectiveFromMonth: '2026-01', monthlyAmount: 2000 },
      { effectiveFromMonth: '2026-03', monthlyAmount: 3000 },
    ];

    // M-1 = 2026-01 (partially paid 1200 of frozen 2000), M = 2026-02 (exempt), M+1 = 2026-03 (rate 3000)
    // Paying 5000 should allocate:
    // - 800 to 2026-01 (expectedAmount 2000, completing it)
    // - skip 2026-02 (exempt)
    // - 3000 to 2026-03 (expectedAmount 3000)
    // - 1200 to 2026-04 (expectedAmount 3000, partial advance)
    const allocations = allocateSassPayment({
      amount: 5000,
      startMonth: '2026-01',
      rates,
      exemptMonths: new Set(['2026-02']),
      existingAllocationsByMonth: new Map([
        ['2026-01', { expectedAmount: 2000, paidAmount: 1200 }],
      ]),
    });

    expect(allocations).toEqual([
      { month: '2026-01', expectedAmount: 2000, allocatedAmount: 800 },
      { month: '2026-03', expectedAmount: 3000, allocatedAmount: 3000 },
      { month: '2026-04', expectedAmount: 3000, allocatedAmount: 1200 },
    ]);

    // Non-retroactivity on partially paid advance month when rate increases later:
    // Suppose 2026-03 had been partially paid 1000 when rate was 2000 (frozen expectedAmount=2000),
    // even though rate table now says 3000 from 2026-03. Completing it only requires 1000!
    const nonRetroAllocations = allocateSassPayment({
      amount: 1500,
      startMonth: '2026-03',
      rates,
      exemptMonths: new Set(),
      existingAllocationsByMonth: new Map([
        ['2026-03', { expectedAmount: 2000, paidAmount: 1000 }],
      ]),
    });
    expect(nonRetroAllocations).toEqual([
      { month: '2026-03', expectedAmount: 2000, allocatedAmount: 1000 },
      { month: '2026-04', expectedAmount: 3000, allocatedAmount: 500 },
    ]);
  });

  it('computes month statuses (exempt, up_to_date, partial, late, pending) accurately against dueDay', () => {
    expect(
      computeMemberMonthStatus({
        month: '2026-03',
        todayMonth: '2026-03',
        todayDay: 15,
        dueDay: 10,
        expectedAmount: 2000,
        paidAmount: 0,
        isExempt: true,
      }),
    ).toBe('exempt');

    expect(
      computeMemberMonthStatus({
        month: '2026-03',
        todayMonth: '2026-03',
        todayDay: 15,
        dueDay: 10,
        expectedAmount: 2000,
        paidAmount: 2000,
        isExempt: false,
      }),
    ).toBe('up_to_date');

    expect(
      computeMemberMonthStatus({
        month: '2026-03',
        todayMonth: '2026-03',
        todayDay: 15,
        dueDay: 10,
        expectedAmount: 2000,
        paidAmount: 1200,
        isExempt: false,
      }),
    ).toBe('partial');

    expect(
      computeMemberMonthStatus({
        month: '2026-03',
        todayMonth: '2026-03',
        todayDay: 11,
        dueDay: 10,
        expectedAmount: 2000,
        paidAmount: 0,
        isExempt: false,
      }),
    ).toBe('late');

    expect(
      computeMemberMonthStatus({
        month: '2026-03',
        todayMonth: '2026-03',
        todayDay: 10,
        dueDay: 10,
        expectedAmount: 2000,
        paidAmount: 0,
        isExempt: false,
      }),
    ).toBe('pending');
  });

  it('computes global sassStatus using lateThresholdMonths, excluding exempt months from unpaid due months (Q5)', () => {
    const rates = [{ effectiveFromMonth: '2026-01', monthlyAmount: 2000 }];

    // Today is 2026-04-05, dueDay = 10 -> due months are 2026-01, 2026-02, 2026-03 (3 months).
    // Member exempt on 2026-02, paid 2026-01, unpaid 2026-03 -> unpaidDueMonthsCount = 1 < threshold 2 -> pending on 2026-04
    const underThreshold = computeMemberSassSummary({
      startMonth: '2026-01',
      referenceMonth: '2026-04',
      todayMonth: '2026-04',
      todayDay: 5,
      dueDay: 10,
      lateThresholdMonths: 2,
      rates,
      exemptMonths: new Set(['2026-02']),
      allocationsByMonth: new Map([['2026-01', { expectedAmount: 2000, paidAmount: 2000 }]]),
    });
    expect(underThreshold.unpaidDueMonthsCount).toBe(1);
    expect(underThreshold.sassStatus).toBe('pending');

    // Member unpaid on 2026-01, 2026-02, 2026-03 -> unpaidDueMonthsCount = 3 >= threshold 2 -> late
    const overThreshold = computeMemberSassSummary({
      startMonth: '2026-01',
      referenceMonth: '2026-04',
      todayMonth: '2026-04',
      todayDay: 5,
      dueDay: 10,
      lateThresholdMonths: 2,
      rates,
      exemptMonths: new Set(),
      allocationsByMonth: new Map(),
    });
    expect(overThreshold.unpaidDueMonthsCount).toBe(3);
    expect(overThreshold.sassStatus).toBe('late');
  });

  it('computes overview collection rates excluding exempt and disabled members (L2-04, Q5)', () => {
    const metrics = computeSassOverviewMetrics([
      {
        memberStatus: 'active',
        eligibleForMonth: true,
        monthStatus: 'up_to_date',
        sassStatus: 'up_to_date',
        expectedAmount: 2000,
        paidAmount: 2000,
      },
      {
        memberStatus: 'active',
        eligibleForMonth: true,
        monthStatus: 'partial',
        sassStatus: 'partial',
        expectedAmount: 2000,
        paidAmount: 1000,
      },
      {
        memberStatus: 'active',
        eligibleForMonth: true,
        monthStatus: 'late',
        sassStatus: 'late',
        expectedAmount: 2000,
        paidAmount: 0,
      },
      {
        memberStatus: 'active',
        eligibleForMonth: false,
        monthStatus: 'exempt',
        sassStatus: 'exempt',
        expectedAmount: 0,
        paidAmount: 0,
      },
      {
        memberStatus: 'disabled',
        eligibleForMonth: false,
        monthStatus: null,
        sassStatus: null,
        expectedAmount: 0,
        paidAmount: 0,
      },
    ]);

    expect(metrics).toEqual({
      totalActiveMembers: 4,
      eligibleMembersCount: 3,
      upToDateCount: 1,
      partialCount: 1,
      lateCount: 1,
      exemptCount: 1,
      pendingCount: 0,
      disabledMembersCount: 1,
      totalExpectedAmount: 6000,
      totalCollectedAmount: 3000,
      collectionRatePercent: 50,
      upToDateMembersRatePercent: 33,
    });
  });
});
