import {
  assertCanReadMemberSass,
  assertHasPermission,
  DomainError,
} from '../../domain/access-control.js';
import { assertValidFcfaAmount } from '../../domain/money.js';
import {
  addMonths,
  compareYearMonth,
  computeMemberMonthStatus,
  computeMemberSassSummary,
  computeSassOverviewMetrics,
  enumerateMonths,
  getCurrentYearMonthAndDay,
  isValidYearMonth,
  maxYearMonth,
  resolveMonthlyRate,
  resolveMonthlyRateOrNull,
  toYearMonthInDakar,
  validateSassConfigInput,
  type ExistingMonthAllocation,
  type SassAllocationItem,
  type SassMonthStatus,
} from '../../domain/sass.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import { parseOptionalOccurredAt } from '../cash/cash.service.js';
import type {
  SassConfigDto,
  SassConfigRecord,
  SassExemptionDto,
  SassMemberDetailDto,
  SassOverviewDto,
  SassOverviewMemberDto,
  SassPaymentDto,
  SassRepository,
} from './sass.repository.js';

const VALID_SASS_STATUS_FILTERS = new Set<SassMonthStatus>([
  'up_to_date',
  'partial',
  'late',
  'exempt',
  'pending',
]);

function toConfigDto(config: SassConfigRecord | null, currentMonth: string): SassConfigDto | null {
  if (!config) return null;
  const nextMonth = addMonths(currentMonth, 1);
  const currentMonthAmount = resolveMonthlyRate(currentMonth, config.rates);
  const nextMonthAmount = resolveMonthlyRate(nextMonth, config.rates);
  const futureRate = config.rates.find(
    (r) => compareYearMonth(r.effectiveFromMonth, currentMonth) > 0,
  );
  const nextEffectiveFromMonth =
    futureRate && nextMonthAmount !== currentMonthAmount ? futureRate.effectiveFromMonth : null;

  return {
    monthlyAmount: config.monthlyAmount,
    currentMonthAmount,
    nextMonthAmount,
    nextEffectiveFromMonth,
    dueDay: config.dueDay,
    lateThresholdMonths: config.lateThresholdMonths,
    firstConfiguredMonth: config.firstConfiguredMonth,
    rates: config.rates,
  };
}

export class SassService {
  constructor(
    private readonly repo: SassRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  async getConfig(
    actor: AuthenticatedContext,
    now: Date = new Date(),
  ): Promise<SassConfigDto | null> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const config = await this.repo.findConfig(actor.dahiraId!);
    const { month: currentMonth } = getCurrentYearMonthAndDay(now);
    return toConfigDto(config, currentMonth);
  }

  async updateConfig(
    actor: AuthenticatedContext,
    input: {
      monthlyAmount: unknown;
      dueDay: unknown;
      lateThresholdMonths: unknown;
    },
    now: Date = new Date(),
  ): Promise<SassConfigDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateSassConfigInput(input);
    const { month: currentMonth } = getCurrentYearMonthAndDay(now);
    const nextMonth = addMonths(currentMonth, 1);

    const saved = await this.repo.upsertConfig({
      dahiraId: actor.dahiraId!,
      monthlyAmount: validated.monthlyAmount,
      dueDay: validated.dueDay,
      lateThresholdMonths: validated.lateThresholdMonths,
      currentMonth,
      nextMonth,
      actorAccountId: actor.accountId,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'sass.config_updated',
      summary: `Mise à jour configuration Sass (${validated.monthlyAmount} FCFA)`,
      targetType: 'sass_config',
      metadata: {
        monthlyAmount: validated.monthlyAmount,
        dueDay: validated.dueDay,
        lateThresholdMonths: validated.lateThresholdMonths,
      },
    });

    return toConfigDto(saved, currentMonth)!;
  }

  async getOverview(
    actor: AuthenticatedContext,
    filters: { month?: string; status?: string } = {},
    now: Date = new Date(),
  ): Promise<SassOverviewDto> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const { month: todayMonth, day: todayDay } = getCurrentYearMonthAndDay(now);
    const month = filters.month ?? todayMonth;
    if (!isValidYearMonth(month)) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Paramètre month invalide (format attendu : AAAA-MM).',
      );
    }

    let statusFilter: SassMonthStatus | undefined;
    if (filters.status !== undefined && filters.status !== '') {
      if (!VALID_SASS_STATUS_FILTERS.has(filters.status as SassMonthStatus)) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Filtre de statut Sass invalide.');
      }
      statusFilter = filters.status as SassMonthStatus;
    }

    const data = await this.repo.findOverviewData(actor.dahiraId!);
    const configDto = toConfigDto(data.config, todayMonth);

    // Group active allocations by memberId -> month
    const allocationsByMember = new Map<string, Map<string, ExistingMonthAllocation>>();
    for (const alloc of data.activeAllocations) {
      let memberMap = allocationsByMember.get(alloc.memberId);
      if (!memberMap) {
        memberMap = new Map();
        allocationsByMember.set(alloc.memberId, memberMap);
      }
      const existing = memberMap.get(alloc.month);
      if (existing) {
        existing.paidAmount += alloc.allocatedAmount;
      } else {
        memberMap.set(alloc.month, {
          expectedAmount: alloc.expectedAmount,
          paidAmount: alloc.allocatedAmount,
        });
      }
    }

    // Group exemptions by memberId -> month
    const exemptionsByMember = new Map<string, Map<string, { id: string; reason: string | null }>>();
    for (const ex of data.exemptions) {
      let memberMap = exemptionsByMember.get(ex.memberId);
      if (!memberMap) {
        memberMap = new Map();
        exemptionsByMember.set(ex.memberId, memberMap);
      }
      memberMap.set(ex.month, { id: ex.id, reason: ex.reason });
    }

    const allMemberRows: Array<SassOverviewMemberDto & { eligibleForMonth: boolean }> = [];

    for (const m of data.members) {
      const memberAllocations = allocationsByMember.get(m.id) ?? new Map();
      const memberExemptionMap = exemptionsByMember.get(m.id) ?? new Map();
      const exemptionForMonth = memberExemptionMap.get(month) ?? null;

      if (m.status === 'disabled') {
        const paidOnMonth = memberAllocations.get(month)?.paidAmount ?? 0;
        allMemberRows.push({
          memberId: m.id,
          fullName: m.fullName,
          memberNumber: m.memberNumber,
          memberStatus: 'disabled',
          monthStatus: null,
          sassStatus: null,
          expectedAmount: 0,
          paidAmount: paidOnMonth,
          remainingAmount: 0,
          unpaidDueMonthsCount: 0,
          exemptionId: null,
          exemptionReason: null,
          eligibleForMonth: false,
        });
        continue;
      }

      if (!data.config) {
        allMemberRows.push({
          memberId: m.id,
          fullName: m.fullName,
          memberNumber: m.memberNumber,
          memberStatus: 'active',
          monthStatus: exemptionForMonth ? 'exempt' : 'pending',
          sassStatus: exemptionForMonth ? 'exempt' : 'pending',
          expectedAmount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          unpaidDueMonthsCount: 0,
          exemptionId: exemptionForMonth?.id ?? null,
          exemptionReason: exemptionForMonth?.reason ?? null,
          eligibleForMonth: false,
        });
        continue;
      }

      const startMonth = maxYearMonth(
        data.config.firstConfiguredMonth,
        toYearMonthInDakar(m.joinedAt),
      );
      const exemptMonthsSet = new Set(memberExemptionMap.keys());
      const computed = computeMemberSassSummary({
        startMonth,
        referenceMonth: month,
        todayMonth,
        todayDay,
        dueDay: data.config.dueDay,
        lateThresholdMonths: data.config.lateThresholdMonths,
        rates: data.config.rates,
        exemptMonths: exemptMonthsSet,
        allocationsByMonth: memberAllocations,
      });

      const eligibleForMonth =
        !exemptMonthsSet.has(month) && compareYearMonth(startMonth, month) <= 0;

      allMemberRows.push({
        memberId: m.id,
        fullName: m.fullName,
        memberNumber: m.memberNumber,
        memberStatus: 'active',
        monthStatus: computed.monthStatus,
        sassStatus: computed.sassStatus,
        expectedAmount: computed.expectedAmount,
        paidAmount: computed.paidAmount,
        remainingAmount: computed.remainingAmount,
        unpaidDueMonthsCount: computed.unpaidDueMonthsCount,
        exemptionId: exemptionForMonth?.id ?? null,
        exemptionReason: exemptionForMonth?.reason ?? null,
        eligibleForMonth,
      });
    }

    const isCurrentMonth = month === todayMonth;
    const summary = computeSassOverviewMetrics(allMemberRows, { isCurrentMonth });

    const filteredRows = statusFilter
      ? allMemberRows.filter((row) => {
          if (row.memberStatus !== 'active') return false;
          const effectiveMonthStatus: SassMonthStatus | null =
            row.monthStatus === 'pending' && isCurrentMonth && row.sassStatus === 'late'
              ? 'late'
              : row.monthStatus;
          return effectiveMonthStatus === statusFilter;
        })
      : allMemberRows;

    return {
      month,
      config: configDto,
      summary,
      members: filteredRows.map(({ eligibleForMonth: _unused, ...dto }) => dto),
    };
  }

  async recordPayment(
    actor: AuthenticatedContext,
    input: {
      memberId: unknown;
      amount: unknown;
      receiptReference: unknown;
      paidAt?: unknown;
    },
    now: Date = new Date(),
  ): Promise<{
    payment: SassPaymentDto;
    allocations: SassAllocationItem[];
    cashEntry: CashEntryDto;
  }> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const memberId = typeof input.memberId === 'string' ? input.memberId.trim() : '';
    if (!memberId) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'L’identifiant du membre est obligatoire.');
    }

    const amount = assertValidFcfaAmount(input.amount, 'Le montant du paiement Sass');
    const receiptReference =
      typeof input.receiptReference === 'string' ? input.receiptReference.trim() : '';
    if (!receiptReference || receiptReference.length > 100) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La référence de reçu est obligatoire.',
      );
    }

    const paidAt = parseOptionalOccurredAt(input.paidAt, now);

    const result = await this.repo.recordPayment({
      dahiraId: actor.dahiraId!,
      memberId,
      amount,
      receiptReference,
      paidAt,
      actorAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'sass.payment_recorded',
      summary: `Paiement Sass enregistré (${amount} FCFA — ${receiptReference})`,
      targetType: 'sass_payment',
      targetId: result.payment.id,
      metadata: { memberId, amount, receiptReference },
    });
    return result;
  }

  async createExemptions(
    actor: AuthenticatedContext,
    input: {
      memberId: unknown;
      months: unknown;
      reason?: unknown;
    },
  ): Promise<SassExemptionDto[]> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const memberId = typeof input.memberId === 'string' ? input.memberId.trim() : '';
    if (!memberId) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'L’identifiant du membre est obligatoire.');
    }

    if (!Array.isArray(input.months) || input.months.length === 0 || input.months.length > 24) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Veuillez indiquer entre 1 et 24 mois valides (format AAAA-MM).',
      );
    }

    const uniqueMonths: string[] = [];
    const seen = new Set<string>();
    for (const m of input.months) {
      if (typeof m !== 'string' || !isValidYearMonth(m)) {
        throw new DomainError(
          400,
          'VALIDATION_ERROR',
          `Mois invalide dans la demande d’exonération (format attendu : AAAA-MM).`,
        );
      }
      if (!seen.has(m)) {
        seen.add(m);
        uniqueMonths.push(m);
      }
    }

    let reason: string | null = null;
    if (input.reason !== undefined && input.reason !== null) {
      if (typeof input.reason !== 'string') {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Motif d’exonération invalide.');
      }
      const trimmed = input.reason.trim();
      if (trimmed.length > 500) {
        throw new DomainError(
          400,
          'VALIDATION_ERROR',
          'Le motif d’exonération ne peut pas dépasser 500 caractères.',
        );
      }
      reason = trimmed || null;
    }

    const created = await this.repo.createExemptions({
      dahiraId: actor.dahiraId!,
      memberId,
      months: uniqueMonths,
      reason,
      actorAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'sass.exemption_created',
      summary: `Exonération Sass créée (${uniqueMonths.join(', ')})`,
      targetType: 'member',
      targetId: memberId,
      metadata: { memberId, months: uniqueMonths },
    });
    return created;
  }

  async deleteExemption(actor: AuthenticatedContext, exemptionId: string): Promise<void> {
    assertHasPermission(actor.permissions, 'finances:manage');
    await this.repo.deleteExemption(actor.dahiraId!, exemptionId);
  }

  async getMySass(
    actor: AuthenticatedContext,
    now: Date = new Date(),
  ): Promise<SassMemberDetailDto> {
    if (!actor.memberId) {
      throw new DomainError(404, 'NOT_FOUND', 'Fiche membre introuvable.');
    }
    return this.getMemberSass(actor, actor.memberId, now);
  }

  async getMemberSass(
    actor: AuthenticatedContext,
    memberId: string,
    now: Date = new Date(),
  ): Promise<SassMemberDetailDto> {
    // RM-05 / RM-15: Check permission BEFORE querying DB!
    assertCanReadMemberSass(actor.memberId, memberId, actor.permissions);

    const detail = await this.repo.findMemberSassDetailData(actor.dahiraId!, memberId);
    if (!detail) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    const { month: todayMonth, day: todayDay } = getCurrentYearMonthAndDay(now);
    const configDto = toConfigDto(detail.config, todayMonth);

    if (!detail.config) {
      return {
        member: detail.member,
        config: null,
        currentMonth: todayMonth,
        sassStatus: 'pending',
        unpaidDueMonthsCount: 0,
        months: [],
        payments: detail.payments,
        exemptions: detail.exemptions,
      };
    }

    const allocationsByMonth = new Map<string, ExistingMonthAllocation>();
    let maxObservedMonth = todayMonth;

    for (const payment of detail.payments) {
      if (payment.status !== 'active') continue;
      for (const alloc of payment.allocations) {
        if (compareYearMonth(alloc.month, maxObservedMonth) > 0) {
          maxObservedMonth = alloc.month;
        }
        const prev = allocationsByMonth.get(alloc.month);
        if (prev) {
          prev.paidAmount += alloc.allocatedAmount;
        } else {
          allocationsByMonth.set(alloc.month, {
            expectedAmount: alloc.expectedAmount,
            paidAmount: alloc.allocatedAmount,
          });
        }
      }
    }

    const exemptionReasonByMonth = new Map<string, string | null>();
    for (const ex of detail.exemptions) {
      exemptionReasonByMonth.set(ex.month, ex.reason);
      if (compareYearMonth(ex.month, maxObservedMonth) > 0) {
        maxObservedMonth = ex.month;
      }
    }
    const exemptMonthsSet = new Set(exemptionReasonByMonth.keys());

    const startMonth = maxYearMonth(
      detail.config.firstConfiguredMonth,
      toYearMonthInDakar(detail.member.joinedAt),
    );

    const summary = computeMemberSassSummary({
      startMonth,
      referenceMonth: todayMonth,
      todayMonth,
      todayDay,
      dueDay: detail.config.dueDay,
      lateThresholdMonths: detail.config.lateThresholdMonths,
      rates: detail.config.rates,
      exemptMonths: exemptMonthsSet,
      allocationsByMonth,
    });

    const timelineMonths = enumerateMonths(startMonth, maxObservedMonth);
    const months = timelineMonths.map((m) => {
      const isExempt = exemptMonthsSet.has(m);
      const existing = allocationsByMonth.get(m);
      const expectedAmount = isExempt
        ? 0
        : existing
          ? existing.expectedAmount
          : (resolveMonthlyRateOrNull(m, detail.config!.rates) ?? 0);
      const paidAmount = isExempt ? 0 : (existing?.paidAmount ?? 0);
      const remainingAmount = Math.max(0, expectedAmount - paidAmount);
      const status = computeMemberMonthStatus({
        month: m,
        todayMonth,
        todayDay,
        dueDay: detail.config!.dueDay,
        expectedAmount,
        paidAmount,
        isExempt,
      });

      return {
        month: m,
        expectedAmount,
        paidAmount,
        remainingAmount,
        status,
        exemptionReason: isExempt ? (exemptionReasonByMonth.get(m) ?? null) : null,
      };
    });

    return {
      member: detail.member,
      config: configDto,
      currentMonth: todayMonth,
      sassStatus: summary.sassStatus,
      unpaidDueMonthsCount: summary.unpaidDueMonthsCount,
      months,
      payments: detail.payments,
      exemptions: detail.exemptions,
    };
  }
}
