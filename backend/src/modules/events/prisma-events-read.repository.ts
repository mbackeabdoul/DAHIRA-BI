import type { Prisma, PrismaClient } from '@prisma/client';
import type { CollectionScope, CollectionStatus } from '../../domain/collections.js';
import type {
  EventAttendanceStatus,
  EventRsvpStatus,
  EventStatus,
  EventType,
} from '../../domain/events.js';
import type {
  ActiveMemberRef,
  EventActiveMemberDto,
  EventFullRecord,
  EventParticipantDto,
  ListEventsFilterQuery,
} from './events.repository.js';

export const EVENT_FULL_INCLUDE = {
  participants: {
    include: {
      member: {
        select: {
          id: true,
          memberNumber: true,
          status: true,
          account: { select: { fullName: true } },
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
  },
  collections: {
    select: {
      id: true,
      name: true,
      status: true,
      dueDate: true,
      isMandatory: true,
      scope: true,
      targetAmount: true,
      amountPerMember: true,
      participants: {
        select: {
          memberId: true,
          member: { select: { status: true } },
        },
      },
      payments: {
        select: {
          memberId: true,
          amount: true,
          status: true,
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }],
  },
} satisfies Prisma.EventInclude;

export type EventFullRow = Prisma.EventGetPayload<{ include: typeof EVENT_FULL_INCLUDE }>;

export function mapEventParticipants(
  rows: EventFullRow['participants'],
): EventParticipantDto[] {
  return rows.map((p) => ({
    memberId: p.memberId,
    fullName: p.member.account.fullName,
    memberNumber: p.member.memberNumber,
    memberStatus: p.member.status as 'active' | 'disabled',
    rsvpStatus: (p.rsvpStatus as EventRsvpStatus | null) ?? null,
    rsvpUpdatedAt: p.rsvpUpdatedAt,
    attendanceStatus: (p.attendanceStatus as EventAttendanceStatus | null) ?? null,
    attendanceMarkedAt: p.attendanceMarkedAt,
  }));
}

export function mapEventRow(row: EventFullRow): EventFullRecord {
  return {
    id: row.id,
    title: row.title,
    type: row.type as EventType,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    location: row.location,
    description: row.description,
    status: row.status as EventStatus,
    cancelledAt: row.cancelledAt,
    cancellationReason: row.cancellationReason,
    participants: mapEventParticipants(row.participants),
    linkedCollections: row.collections.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status as CollectionStatus,
      dueDate: c.dueDate,
      isMandatory: c.isMandatory,
      scope: c.scope as CollectionScope,
      targetAmount: c.targetAmount,
      amountPerMember: c.amountPerMember,
      participants: c.participants.map((cp) => ({
        memberId: cp.memberId,
        memberStatus: cp.member.status as 'active' | 'disabled',
      })),
      payments: c.payments.map((pay) => ({
        memberId: pay.memberId,
        amount: pay.amount,
        status: pay.status as 'active' | 'cancelled',
      })),
    })),
  };
}

export async function listActiveMemberRefs(
  db: PrismaClient | Prisma.TransactionClient,
  dahiraId: string,
): Promise<ActiveMemberRef[]> {
  const rows = await db.member.findMany({
    where: { dahiraId, status: 'active' },
    select: { id: true },
  });
  return rows.map((r) => ({ memberId: r.id, memberStatus: 'active' as const }));
}

export class PrismaEventsReadRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listEvents(query: ListEventsFilterQuery): Promise<{
    events: EventFullRecord[];
    activeMembers: ActiveMemberRef[];
  }> {
    const andClauses: Prisma.EventWhereInput[] = [{ dahiraId: query.dahiraId }];

    if (query.status) {
      andClauses.push({ status: query.status });
    }
    if (query.type) {
      andClauses.push({ type: query.type });
    }
    if (query.period === 'upcoming') {
      andClauses.push({ startsAt: { gte: query.now } });
    } else if (query.period === 'past') {
      andClauses.push({ startsAt: { lt: query.now } });
    }
    if (query.monthStartUtc && query.monthEndUtc) {
      andClauses.push({
        startsAt: { lt: query.monthEndUtc },
        OR: [
          { startsAt: { gte: query.monthStartUtc } },
          { endsAt: { gte: query.monthStartUtc } },
        ],
      });
    }

    const orderBy: Prisma.EventOrderByWithRelationInput[] =
      query.period === 'past'
        ? [{ startsAt: 'desc' }, { createdAt: 'desc' }]
        : [{ startsAt: 'asc' }, { createdAt: 'asc' }];

    const [rows, activeMembers] = await Promise.all([
      this.prisma.event.findMany({
        where: { AND: andClauses },
        include: EVENT_FULL_INCLUDE,
        orderBy,
      }),
      listActiveMemberRefs(this.prisma, query.dahiraId),
    ]);

    return {
      events: rows.map(mapEventRow),
      activeMembers,
    };
  }

  async findEventById(
    dahiraId: string,
    eventId: string,
  ): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] } | null> {
    const row = await this.prisma.event.findFirst({
      where: { id: eventId, dahiraId },
      include: EVENT_FULL_INCLUDE,
    });
    if (!row) return null;

    const needsActiveMembers = row.collections.some(
      (c) => c.scope === 'all_active' && c.status === 'open',
    );
    const activeMembers = needsActiveMembers
      ? await listActiveMemberRefs(this.prisma, dahiraId)
      : [];

    return {
      event: mapEventRow(row),
      activeMembers,
    };
  }

  async listActiveMembersForEvents(dahiraId: string): Promise<EventActiveMemberDto[]> {
    const rows = await this.prisma.member.findMany({
      where: { dahiraId, status: 'active' },
      select: {
        id: true,
        memberNumber: true,
        account: { select: { fullName: true } },
      },
      orderBy: [{ account: { fullName: 'asc' } }, { memberNumber: 'asc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      fullName: row.account.fullName,
      memberNumber: row.memberNumber,
    }));
  }
}
