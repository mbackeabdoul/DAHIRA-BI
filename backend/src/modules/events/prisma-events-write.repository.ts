import type { Prisma, PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  assertEventScheduled,
  type EventAttendanceStatus,
  type EventRsvpStatus,
  type EventStatus,
  type EventType,
} from '../../domain/events.js';
import type {
  ActiveMemberRef,
  EventFullRecord,
  EventParticipantDto,
  EventRsvpResultDto,
} from './events.repository.js';
import {
  EVENT_FULL_INCLUDE,
  listActiveMemberRefs,
  mapEventParticipants,
  mapEventRow,
} from './prisma-events-read.repository.js';

async function loadParticipants(
  db: PrismaClient | Prisma.TransactionClient,
  dahiraId: string,
  eventId: string,
): Promise<EventParticipantDto[]> {
  const rows = await db.eventParticipant.findMany({
    where: { dahiraId, eventId },
    include: {
      member: {
        select: { id: true, memberNumber: true, status: true, account: { select: { fullName: true } } },
      },
    },
    orderBy: [{ createdAt: 'asc' }],
  });
  return mapEventParticipants(rows);
}

async function requireScheduledEvent(
  tx: Prisma.TransactionClient,
  dahiraId: string,
  eventId: string,
  forCancellation = false,
): Promise<{ id: string }> {
  const event = await tx.event.findFirst({
    where: { id: eventId, dahiraId },
    select: { id: true, status: true },
  });
  if (!event) throw new DomainError(404, 'NOT_FOUND', 'Événement introuvable.');
  assertEventScheduled(event.status as EventStatus, { forCancellation });
  return event;
}

async function assertAllActiveMembersInDahira(
  tx: Prisma.TransactionClient,
  dahiraId: string,
  memberIds: string[],
  disabledMessage: string,
): Promise<void> {
  const members = await tx.member.findMany({
    where: { dahiraId, id: { in: memberIds } },
    select: { id: true, status: true },
  });
  if (members.length !== memberIds.length) {
    throw new DomainError(404, 'NOT_FOUND', 'Un ou plusieurs membres sont introuvables.');
  }
  for (const m of members) {
    if (m.status !== 'active') {
      throw new DomainError(400, 'MEMBER_DISABLED', disabledMessage);
    }
  }
}

export class PrismaEventsWriteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createEvent(input: {
    dahiraId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
    createdByAccountId: string;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    const created = await this.prisma.event.create({
      data: {
        dahiraId: input.dahiraId,
        title: input.title,
        type: input.type,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        location: input.location,
        description: input.description,
        status: 'scheduled',
        createdByAccountId: input.createdByAccountId,
      },
      include: EVENT_FULL_INCLUDE,
    });
    return { event: mapEventRow(created), activeMembers: [] };
  }

  async updateEvent(input: {
    dahiraId: string;
    eventId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await requireScheduledEvent(tx, input.dahiraId, input.eventId);
      const updated = await tx.event.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          type: input.type,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          location: input.location,
          description: input.description,
        },
        include: EVENT_FULL_INCLUDE,
      });
      const activeMembers = await listActiveMemberRefs(tx, input.dahiraId);
      return { event: mapEventRow(updated), activeMembers };
    });
  }

  async cancelEvent(input: {
    dahiraId: string;
    eventId: string;
    reason: string;
    cancelledByAccountId: string;
    now: Date;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await requireScheduledEvent(tx, input.dahiraId, input.eventId, true);
      const updated = await tx.event.update({
        where: { id: existing.id },
        data: {
          status: 'cancelled',
          cancelledAt: input.now,
          cancelledByAccountId: input.cancelledByAccountId,
          cancellationReason: input.reason,
        },
        include: EVENT_FULL_INCLUDE,
      });
      const activeMembers = await listActiveMemberRefs(tx, input.dahiraId);
      return { event: mapEventRow(updated), activeMembers };
    });
  }

  async syncParticipants(input: {
    dahiraId: string;
    eventId: string;
    mode: 'all_active' | 'selected';
    memberIds?: string[];
  }): Promise<EventParticipantDto[]> {
    return this.prisma.$transaction(async (tx) => {
      const event = await requireScheduledEvent(tx, input.dahiraId, input.eventId);

      let targetIds: string[];
      if (input.mode === 'all_active') {
        const actives = await tx.member.findMany({
          where: { dahiraId: input.dahiraId, status: 'active' },
          select: { id: true },
        });
        targetIds = actives.map((m) => m.id);
      } else {
        targetIds = input.memberIds ?? [];
        await assertAllActiveMembersInDahira(
          tx,
          input.dahiraId,
          targetIds,
          'Un membre désactivé ne peut pas être ajouté comme participant.',
        );
        await tx.eventParticipant.deleteMany({
          where: {
            dahiraId: input.dahiraId,
            eventId: event.id,
            memberId: { notIn: targetIds },
            attendanceStatus: null,
          },
        });
      }

      if (targetIds.length > 0) {
        await tx.eventParticipant.createMany({
          data: targetIds.map((memberId) => ({ dahiraId: input.dahiraId, eventId: event.id, memberId })),
          skipDuplicates: true,
        });
      }

      return loadParticipants(tx, input.dahiraId, event.id);
    });
  }

  async markAttendance(input: {
    dahiraId: string;
    eventId: string;
    entries: Array<{ memberId: string; status: EventAttendanceStatus }>;
    actorAccountId: string;
    now: Date;
  }): Promise<EventParticipantDto[]> {
    return this.prisma.$transaction(async (tx) => {
      const event = await requireScheduledEvent(tx, input.dahiraId, input.eventId);
      const uniqueIds = [...new Set(input.entries.map((e) => e.memberId))];
      await assertAllActiveMembersInDahira(
        tx,
        input.dahiraId,
        uniqueIds,
        'Un membre désactivé ne peut pas être pointé sur cet événement.',
      );

      for (const entry of input.entries) {
        await tx.eventParticipant.upsert({
          where: { eventId_memberId: { eventId: event.id, memberId: entry.memberId } },
          create: {
            dahiraId: input.dahiraId,
            eventId: event.id,
            memberId: entry.memberId,
            attendanceStatus: entry.status,
            attendanceMarkedAt: input.now,
            attendanceMarkedByAccountId: input.actorAccountId,
          },
          update: {
            attendanceStatus: entry.status,
            attendanceMarkedAt: input.now,
            attendanceMarkedByAccountId: input.actorAccountId,
          },
        });
      }

      return loadParticipants(tx, input.dahiraId, event.id);
    });
  }

  async upsertRsvp(input: {
    dahiraId: string;
    eventId: string;
    memberId: string;
    status: EventRsvpStatus;
    now: Date;
  }): Promise<EventRsvpResultDto> {
    return this.prisma.$transaction(async (tx) => {
      const event = await requireScheduledEvent(tx, input.dahiraId, input.eventId);
      const saved = await tx.eventParticipant.upsert({
        where: { eventId_memberId: { eventId: event.id, memberId: input.memberId } },
        create: {
          dahiraId: input.dahiraId,
          eventId: event.id,
          memberId: input.memberId,
          rsvpStatus: input.status,
          rsvpUpdatedAt: input.now,
        },
        update: {
          rsvpStatus: input.status,
          rsvpUpdatedAt: input.now,
        },
      });

      return {
        eventId: event.id,
        memberId: saved.memberId,
        rsvpStatus: saved.rsvpStatus as EventRsvpStatus,
        rsvpUpdatedAt: saved.rsvpUpdatedAt!,
        attendanceStatus: (saved.attendanceStatus as EventAttendanceStatus | null) ?? null,
      };
    });
  }
}
