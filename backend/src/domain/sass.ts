import { DomainError } from './access-control.js';
import { assertValidFcfaAmount } from './money.js';

export type SassMonthStatus = 'up_to_date' | 'partial' | 'late' | 'exempt' | 'pending';

export interface SassMonthlyRatePoint {
  effectiveFromMonth: string;
  monthlyAmount: number;
}

export interface ExistingMonthAllocation {
  expectedAmount: number;
  paidAmount: number;
}

export interface SassAllocationItem {
  month: string;
  expectedAmount: number;
  allocatedAmount: number;
}

export interface SassConfigInput {
  monthlyAmount: unknown;
  dueDay: unknown;
  lateThresholdMonths: unknown;
}

export interface ValidatedSassConfigInput {
  monthlyAmount: number;
  dueDay: number;
  lateThresholdMonths: number;
}

const YEAR_MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MAX_ALLOCATION_HORIZON_MONTHS = 1200;

export function isValidYearMonth(month: string): boolean {
  return typeof month === 'string' && YEAR_MONTH_REGEX.test(month);
}

function parseYearMonth(month: string): { year: number; monthIndex: number } {
  const match = YEAR_MONTH_REGEX.exec(month);
  if (!match) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Mois invalide "${month}" (format attendu : AAAA-MM).`,
    );
  }
  return {
    year: Number.parseInt(match[1]!, 10),
    monthIndex: Number.parseInt(match[2]!, 10) - 1,
  };
}

export function compareYearMonth(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function maxYearMonth(a: string, b: string): string {
  return compareYearMonth(a, b) >= 0 ? a : b;
}

export function addMonths(month: string, delta: number): string {
  const { year, monthIndex } = parseYearMonth(month);
  const totalMonths = year * 12 + monthIndex + delta;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}`;
}

export function enumerateMonths(fromMonth: string, toMonth: string): string[] {
  if (compareYearMonth(fromMonth, toMonth) > 0) {
    return [];
  }
  const months: string[] = [];
  let cursor = fromMonth;
  while (compareYearMonth(cursor, toMonth) <= 0) {
    months.push(cursor);
    cursor = addMonths(cursor, 1);
  }
  return months;
}

const dakarDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Dakar',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getCurrentYearMonthAndDay(now: Date = new Date()): {
  month: string;
  day: number;
} {
  const parts = dakarDateFormatter.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')!.value;
  const monthPart = parts.find((p) => p.type === 'month')!.value;
  const dayPart = parts.find((p) => p.type === 'day')!.value;
  return {
    month: `${year}-${monthPart}`,
    day: Number.parseInt(dayPart, 10),
  };
}

export function toYearMonthInDakar(date: Date): string {
  return getCurrentYearMonthAndDay(date).month;
}

export function validateSassConfigInput(input: SassConfigInput): ValidatedSassConfigInput {
  const monthlyAmount = assertValidFcfaAmount(input.monthlyAmount, 'Le montant mensuel du Sass');

  if (
    typeof input.dueDay !== 'number' ||
    !Number.isSafeInteger(input.dueDay) ||
    input.dueDay < 1 ||
    input.dueDay > 28
  ) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le jour limite de paiement doit être un entier compris entre 1 et 28.',
    );
  }

  if (
    typeof input.lateThresholdMonths !== 'number' ||
    !Number.isSafeInteger(input.lateThresholdMonths) ||
    input.lateThresholdMonths < 1 ||
    input.lateThresholdMonths > 12
  ) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le délai de retard doit être un entier compris entre 1 et 12 mois.',
    );
  }

  return {
    monthlyAmount,
    dueDay: input.dueDay,
    lateThresholdMonths: input.lateThresholdMonths,
  };
}

export function resolveMonthlyRateOrNull(
  month: string,
  rates: readonly SassMonthlyRatePoint[],
): number | null {
  let selected: SassMonthlyRatePoint | null = null;
  for (const rate of rates) {
    if (compareYearMonth(rate.effectiveFromMonth, month) <= 0) {
      if (
        selected === null ||
        compareYearMonth(rate.effectiveFromMonth, selected.effectiveFromMonth) > 0
      ) {
        selected = rate;
      }
    }
  }
  return selected ? selected.monthlyAmount : null;
}

export function resolveMonthlyRate(
  month: string,
  rates: readonly SassMonthlyRatePoint[],
): number {
  const resolved = resolveMonthlyRateOrNull(month, rates);
  if (resolved === null) {
    throw new DomainError(
      400,
      'SASS_NOT_CONFIGURED',
      'Aucun tarif Sass mensuel configuré pour cette période.',
    );
  }
  return resolved;
}

export function allocateSassPayment(params: {
  amount: number;
  startMonth: string;
  rates: readonly SassMonthlyRatePoint[];
  exemptMonths: ReadonlySet<string>;
  existingAllocationsByMonth: ReadonlyMap<string, ExistingMonthAllocation>;
}): SassAllocationItem[] {
  let remainingPayment = assertValidFcfaAmount(params.amount, 'Le montant du paiement Sass');
  if (params.rates.length === 0) {
    throw new DomainError(
      400,
      'SASS_NOT_CONFIGURED',
      'Le Sass mensuel doit être configuré avant d’enregistrer un paiement.',
    );
  }

  const allocations: SassAllocationItem[] = [];
  let cursor = params.startMonth;
  let iterations = 0;

  while (remainingPayment > 0) {
    if (iterations >= MAX_ALLOCATION_HORIZON_MONTHS) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Le montant dépasse la période maximale d’imputation autorisée.',
      );
    }
    iterations += 1;

    if (params.exemptMonths.has(cursor)) {
      cursor = addMonths(cursor, 1);
      continue;
    }

    const existing = params.existingAllocationsByMonth.get(cursor);
    const expectedAmount = existing
      ? existing.expectedAmount
      : resolveMonthlyRate(cursor, params.rates);
    const alreadyPaid = existing ? existing.paidAmount : 0;
    const remainingForMonth = expectedAmount - alreadyPaid;

    if (remainingForMonth > 0) {
      const allocatedAmount = Math.min(remainingPayment, remainingForMonth);
      allocations.push({
        month: cursor,
        expectedAmount,
        allocatedAmount,
      });
      remainingPayment -= allocatedAmount;
    }

    cursor = addMonths(cursor, 1);
  }

  return allocations;
}

export function computeMemberMonthStatus(params: {
  month: string;
  todayMonth: string;
  todayDay: number;
  dueDay: number;
  expectedAmount: number;
  paidAmount: number;
  isExempt: boolean;
}): SassMonthStatus {
  if (params.isExempt) {
    return 'exempt';
  }
  if (params.expectedAmount > 0 && params.paidAmount >= params.expectedAmount) {
    return 'up_to_date';
  }
  if (params.paidAmount > 0 && params.paidAmount < params.expectedAmount) {
    return 'partial';
  }

  const isDue =
    compareYearMonth(params.month, params.todayMonth) < 0 ||
    (params.month === params.todayMonth && params.todayDay > params.dueDay);

  return isDue ? 'late' : 'pending';
}

export function computeMemberSassSummary(params: {
  startMonth: string;
  referenceMonth: string;
  todayMonth: string;
  todayDay: number;
  dueDay: number;
  lateThresholdMonths: number;
  rates: readonly SassMonthlyRatePoint[];
  exemptMonths: ReadonlySet<string>;
  allocationsByMonth: ReadonlyMap<string, ExistingMonthAllocation>;
}): {
  monthStatus: SassMonthStatus;
  sassStatus: SassMonthStatus;
  expectedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  unpaidDueMonthsCount: number;
} {
  const lastDueMonth =
    params.todayDay > params.dueDay
      ? params.todayMonth
      : addMonths(params.todayMonth, -1);

  const dueMonths = enumerateMonths(params.startMonth, lastDueMonth);
  let unpaidDueMonthsCount = 0;

  for (const m of dueMonths) {
    if (params.exemptMonths.has(m)) {
      continue;
    }
    const existing = params.allocationsByMonth.get(m);
    const expected = existing
      ? existing.expectedAmount
      : (resolveMonthlyRateOrNull(m, params.rates) ?? 0);
    const paid = existing ? existing.paidAmount : 0;
    if (expected > 0 && paid < expected) {
      unpaidDueMonthsCount += 1;
    }
  }

  const isExemptRef = params.exemptMonths.has(params.referenceMonth);
  const existingRef = params.allocationsByMonth.get(params.referenceMonth);
  const isBeforeStart = compareYearMonth(params.referenceMonth, params.startMonth) < 0;

  let expectedAmount = 0;
  let paidAmount = existingRef ? existingRef.paidAmount : 0;

  if (!isExemptRef && !isBeforeStart) {
    expectedAmount = existingRef
      ? existingRef.expectedAmount
      : (resolveMonthlyRateOrNull(params.referenceMonth, params.rates) ?? 0);
  } else if (isExemptRef) {
    expectedAmount = 0;
    paidAmount = 0;
  }

  const remainingAmount = Math.max(0, expectedAmount - paidAmount);

  const monthStatus = isBeforeStart && !isExemptRef
    ? 'pending'
    : computeMemberMonthStatus({
        month: params.referenceMonth,
        todayMonth: params.todayMonth,
        todayDay: params.todayDay,
        dueDay: params.dueDay,
        expectedAmount,
        paidAmount,
        isExempt: isExemptRef,
      });

  let sassStatus: SassMonthStatus;
  if (unpaidDueMonthsCount >= params.lateThresholdMonths) {
    sassStatus = 'late';
  } else if (monthStatus === 'exempt') {
    sassStatus = 'exempt';
  } else if (monthStatus === 'up_to_date') {
    sassStatus = 'up_to_date';
  } else if (monthStatus === 'partial') {
    sassStatus = 'partial';
  } else {
    sassStatus = 'pending';
  }

  return {
    monthStatus,
    sassStatus,
    expectedAmount,
    paidAmount,
    remainingAmount,
    unpaidDueMonthsCount,
  };
}

export interface SassOverviewMemberInput {
  memberStatus: 'active' | 'disabled';
  eligibleForMonth: boolean;
  monthStatus: SassMonthStatus | null;
  sassStatus: SassMonthStatus | null;
  expectedAmount: number;
  paidAmount: number;
}

export interface SassOverviewMetrics {
  totalActiveMembers: number;
  eligibleMembersCount: number;
  upToDateCount: number;
  partialCount: number;
  lateCount: number;
  exemptCount: number;
  pendingCount: number;
  disabledMembersCount: number;
  totalExpectedAmount: number;
  totalCollectedAmount: number;
  collectionRatePercent: number;
  upToDateMembersRatePercent: number;
}

export function computeSassOverviewMetrics(
  members: readonly SassOverviewMemberInput[],
  options: { isCurrentMonth?: boolean } = {},
): SassOverviewMetrics {
  let totalActiveMembers = 0;
  let eligibleMembersCount = 0;
  let upToDateCount = 0;
  let partialCount = 0;
  let lateCount = 0;
  let exemptCount = 0;
  let pendingCount = 0;
  let disabledMembersCount = 0;
  let totalExpectedAmount = 0;
  let totalCollectedAmount = 0;

  for (const m of members) {
    if (m.memberStatus === 'disabled') {
      disabledMembersCount += 1;
      continue;
    }

    totalActiveMembers += 1;

    if (m.monthStatus === 'exempt') {
      exemptCount += 1;
      continue;
    }

    if (!m.eligibleForMonth) {
      continue;
    }

    eligibleMembersCount += 1;
    totalExpectedAmount += m.expectedAmount;
    totalCollectedAmount += Math.min(m.paidAmount, m.expectedAmount);

    if (m.monthStatus === 'up_to_date') {
      upToDateCount += 1;
    } else if (m.monthStatus === 'partial') {
      partialCount += 1;
    } else if (
      m.monthStatus === 'late' ||
      (options.isCurrentMonth && m.sassStatus === 'late')
    ) {
      lateCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const collectionRatePercent =
    totalExpectedAmount > 0
      ? Math.round((totalCollectedAmount * 100) / totalExpectedAmount)
      : 0;
  const upToDateMembersRatePercent =
    eligibleMembersCount > 0
      ? Math.round((upToDateCount * 100) / eligibleMembersCount)
      : 0;

  return {
    totalActiveMembers,
    eligibleMembersCount,
    upToDateCount,
    partialCount,
    lateCount,
    exemptCount,
    pendingCount,
    disabledMembersCount,
    totalExpectedAmount,
    totalCollectedAmount,
    collectionRatePercent,
    upToDateMembersRatePercent,
  };
}
