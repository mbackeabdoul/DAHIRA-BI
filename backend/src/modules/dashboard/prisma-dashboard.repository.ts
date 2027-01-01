import type { PrismaClient } from '@prisma/client';
import type { EventType } from '../../domain/events.js';
import { computeDahiraBalanceTx } from '../../infrastructure/finance-lock.js';
import type {
  DashboardDahiraRecord,
  DashboardEventsData,
  DashboardFinancesData,
  DashboardMemberCounts,
  DashboardRepository,
} from './dashboard.repository.js';

export class PrismaDashboardRepository implements DashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findDahiraInfo(dahiraId: string): Promise<DashboardDahiraRecord | null> {
    return this.prisma.dahira.findUnique({
      where: { id: dahiraId },
      select: {
        id: true,
        name: true,
        city: true,
        logoUpdatedAt: true,
      },
    });
  }

  async getMemberCounts(dahiraId: string): Promise<DashboardMemberCounts> {
    const grouped = await this.prisma.member.groupBy({
      by: ['status'],
      where: { dahiraId },
      _count: { _all: true },
    });

    let activeCount = 0;
    let disabledCount = 0;
    for (const row of grouped) {
      if (row.status === 'active') activeCount = row._count._all;
      if (row.status === 'disabled') disabledCount = row._count._all;
    }

    return { activeCount, disabledCount };
  }

  async getFinancesData(
    dahiraId: string,
    todayStartUtc: Date,
    horizonEnd: Date,
  ): Promise<DashboardFinancesData> {
    const [
      cashBalance,
      sassConfig,
      sassRates,
      members,
      activeAllocations,
      exemptions,
      openCollectionsCount,
      dueCollections,
    ] = await Promise.all([
      computeDahiraBalanceTx(this.prisma, dahiraId),
      this.prisma.sassConfig.findUnique({
        where: { dahiraId },
        select: {
          dueDay: true,
          lateThresholdMonths: true,
          firstConfiguredMonth: true,
        },
      }),
      this.prisma.sassMonthlyRate.findMany({
        where: { dahiraId },
        orderBy: { effectiveFromMonth: 'asc' },
        select: { effectiveFromMonth: true, monthlyAmount: true },
      }),
      this.prisma.member.findMany({
        where: { dahiraId },
        select: { id: true, joinedAt: true, status: true },
      }),
      this.prisma.sassPaymentAllocation.findMany({
        where: {
          dahiraId,
          sassPayment: { status: 'active' },
        },
        select: {
          memberId: true,
          month: true,
          expectedAmount: true,
          allocatedAmount: true,
        },
      }),
      this.prisma.sassExemption.findMany({
        where: { dahiraId },
        select: { memberId: true, month: true },
      }),
      this.prisma.collection.count({
        where: { dahiraId, status: 'open' },
      }),
      this.prisma.collection.findMany({
        where: {
          dahiraId,
          status: 'open',
          dueDate: {
            not: null,
            gte: todayStartUtc,
            lte: horizonEnd,
          },
        },
        orderBy: { dueDate: 'asc' },
        select: { id: true, name: true, dueDate: true },
      }),
    ]);

    return {
      cashBalance,
      sass: {
        config: sassConfig
          ? {
              dueDay: sassConfig.dueDay,
              lateThresholdMonths: sassConfig.lateThresholdMonths,
              firstConfiguredMonth: sassConfig.firstConfiguredMonth,
              rates: sassRates,
            }
          : null,
        members: members.map((m) => ({
          id: m.id,
          joinedAt: m.joinedAt,
          status: m.status,
        })),
        activeAllocations,
        exemptions,
      },
      openCollectionsCount,
      openCollectionsDue: dueCollections
        .filter((c): c is { id: string; name: string; dueDate: Date } => c.dueDate !== null)
        .map((c) => ({ id: c.id, name: c.name, dueDate: c.dueDate })),
    };
  }

  async getEventsData(
    dahiraId: string,
    now: Date,
    monthEndExclusive: Date,
    horizonEnd: Date,
  ): Promise<DashboardEventsData> {
    const [nextEvent, upcomingThisMonthCount, upcomingNext7Days] = await Promise.all([
      this.prisma.event.findFirst({
        where: { dahiraId, status: 'scheduled', startsAt: { gte: now } },
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          title: true,
          type: true,
          startsAt: true,
          endsAt: true,
          location: true,
        },
      }),
      this.prisma.event.count({
        where: {
          dahiraId,
          status: 'scheduled',
          startsAt: { gte: now, lt: monthEndExclusive },
        },
      }),
      this.prisma.event.findMany({
        where: {
          dahiraId,
          status: 'scheduled',
          startsAt: { gte: now, lte: horizonEnd },
        },
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          title: true,
          type: true,
          startsAt: true,
          location: true,
        },
      }),
    ]);

    return {
      nextEvent: nextEvent
        ? {
            id: nextEvent.id,
            title: nextEvent.title,
            type: nextEvent.type as EventType,
            startsAt: nextEvent.startsAt,
            endsAt: nextEvent.endsAt,
            location: nextEvent.location,
          }
        : null,
      upcomingThisMonthCount,
      upcomingNext7Days: upcomingNext7Days.map((e) => ({
        id: e.id,
        title: e.title,
        type: e.type as EventType,
        startsAt: e.startsAt,
        location: e.location,
      })),
    };
  }
}
