import { assertCanAccessDashboard, DomainError } from '../../domain/access-control.js';
import {
  ALERT_HORIZON_DAYS,
  buildDashboardAlerts,
  buildDashboardPayload,
  type DashboardFinancesStats,
  type DashboardPayload,
} from '../../domain/dashboard.js';
import {
  addMonths,
  compareYearMonth,
  computeMemberSassSummary,
  computeSassOverviewMetrics,
  getCurrentYearMonthAndDay,
  maxYearMonth,
  toYearMonthInDakar,
  type ExistingMonthAllocation,
  type SassOverviewMemberInput,
} from '../../domain/sass.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { DashboardFinancesData, DashboardRepository } from './dashboard.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function computeFinancesStats(
  data: DashboardFinancesData,
  todayMonth: string,
  todayDay: number,
): DashboardFinancesStats {
  const { config, members, activeAllocations, exemptions } = data.sass;
  if (!config) {
    return {
      cashBalance: data.cashBalance,
      currentMonth: todayMonth,
      sassConfigured: false,
      sassPaymentRatePercent: 0,
      sassPaidMembersCount: 0,
      sassExpectedMembersCount: 0,
      sassLateMembersCount: 0,
      openCollectionsCount: data.openCollectionsCount,
    };
  }

  const allocationsByMember = new Map<string, Map<string, ExistingMonthAllocation>>();
  for (const alloc of activeAllocations) {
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

  const exemptionsByMember = new Map<string, Set<string>>();
  for (const ex of exemptions) {
    let set = exemptionsByMember.get(ex.memberId);
    if (!set) {
      set = new Set();
      exemptionsByMember.set(ex.memberId, set);
    }
    set.add(ex.month);
  }

  const rows: SassOverviewMemberInput[] = [];
  for (const member of members) {
    if (member.status === 'disabled') {
      rows.push({
        memberStatus: 'disabled',
        eligibleForMonth: false,
        monthStatus: null,
        sassStatus: null,
        expectedAmount: 0,
        paidAmount: 0,
      });
      continue;
    }

    const exemptMonths = exemptionsByMember.get(member.id) ?? new Set<string>();
    const memberAllocations = allocationsByMember.get(member.id) ?? new Map();
    const startMonth = maxYearMonth(
      config.firstConfiguredMonth,
      toYearMonthInDakar(member.joinedAt),
    );
    const computed = computeMemberSassSummary({
      startMonth,
      referenceMonth: todayMonth,
      todayMonth,
      todayDay,
      dueDay: config.dueDay,
      lateThresholdMonths: config.lateThresholdMonths,
      rates: config.rates,
      exemptMonths,
      allocationsByMonth: memberAllocations,
    });

    rows.push({
      memberStatus: 'active',
      eligibleForMonth:
        !exemptMonths.has(todayMonth) && compareYearMonth(startMonth, todayMonth) <= 0,
      monthStatus: computed.monthStatus,
      sassStatus: computed.sassStatus,
      expectedAmount: computed.expectedAmount,
      paidAmount: computed.paidAmount,
    });
  }

  const summary = computeSassOverviewMetrics(rows, { isCurrentMonth: true });
  return {
    cashBalance: data.cashBalance,
    currentMonth: todayMonth,
    sassConfigured: true,
    sassPaymentRatePercent: summary.upToDateMembersRatePercent,
    sassPaidMembersCount: summary.upToDateCount,
    sassExpectedMembersCount: summary.eligibleMembersCount,
    sassLateMembersCount: summary.lateCount,
    openCollectionsCount: data.openCollectionsCount,
  };
}

export class DashboardService {
  constructor(private readonly repo: DashboardRepository) {}

  async getDashboard(
    actor: AuthenticatedContext,
    now: Date = new Date(),
  ): Promise<DashboardPayload> {
    // RM-04 / RM-18 / RM-24: check dashboard eligibility strictly before DB
    assertCanAccessDashboard(actor.accountType, actor.permissions);

    const dahiraId = actor.dahiraId!;
    const canManageMembers = actor.permissions.includes('members:manage');
    const canManageFinances = actor.permissions.includes('finances:manage');

    const { month: todayMonth, day: todayDay } = getCurrentYearMonthAndDay(now);
    const nextMonth = addMonths(todayMonth, 1);
    const monthEndExclusive = new Date(`${nextMonth}-01T00:00:00.000Z`);
    const todayStartUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
    );
    const horizonEnd = new Date(now.getTime() + ALERT_HORIZON_DAYS * DAY_MS);

    const [dahiraInfo, memberCounts, financesData, eventsData] = await Promise.all([
      this.repo.findDahiraInfo(dahiraId),
      canManageMembers ? this.repo.getMemberCounts(dahiraId) : Promise.resolve(null),
      canManageFinances
        ? this.repo.getFinancesData(dahiraId, todayStartUtc, horizonEnd)
        : Promise.resolve(null),
      this.repo.getEventsData(dahiraId, now, monthEndExclusive, horizonEnd),
    ]);

    if (!dahiraInfo) {
      throw new DomainError(404, 'NOT_FOUND', 'Dahira introuvable.');
    }

    const financesStats = financesData
      ? computeFinancesStats(financesData, todayMonth, todayDay)
      : null;

    const alerts = buildDashboardAlerts({
      now,
      permissions: actor.permissions,
      sassLateMembersCount: financesStats?.sassLateMembersCount ?? 0,
      sassCurrentMonth: todayMonth,
      openCollectionsDue: financesData?.openCollectionsDue ?? [],
      upcomingEvents: eventsData.upcomingNext7Days,
    });

    return buildDashboardPayload({
      generatedAt: now,
      accountType: actor.accountType,
      permissions: actor.permissions,
      dahira: {
        id: dahiraInfo.id,
        name: dahiraInfo.name,
        city: dahiraInfo.city,
        hasLogo: dahiraInfo.logoUpdatedAt !== null,
        logoUpdatedAt: dahiraInfo.logoUpdatedAt ? dahiraInfo.logoUpdatedAt.toISOString() : null,
      },
      members: memberCounts,
      finances: financesStats,
      events: {
        nextEvent: eventsData.nextEvent
          ? {
              id: eventsData.nextEvent.id,
              title: eventsData.nextEvent.title,
              type: eventsData.nextEvent.type,
              startsAt: eventsData.nextEvent.startsAt.toISOString(),
              endsAt: eventsData.nextEvent.endsAt
                ? eventsData.nextEvent.endsAt.toISOString()
                : null,
              location: eventsData.nextEvent.location,
            }
          : null,
        upcomingThisMonthCount: eventsData.upcomingThisMonthCount,
        upcomingNext7DaysCount: eventsData.upcomingNext7Days.length,
      },
      alerts,
    });
  }
}
