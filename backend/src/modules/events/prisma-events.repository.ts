import type { PrismaClient } from '@prisma/client';
import type { EventAttendanceStatus, EventRsvpStatus, EventType } from '../../domain/events.js';
import type {
  ActiveMemberRef,
  EventFullRecord,
  EventParticipantDto,
  EventRsvpResultDto,
  EventsRepository,
  ListEventsFilterQuery,
} from './events.repository.js';
import { PrismaEventsReadRepository } from './prisma-events-read.repository.js';
import { PrismaEventsWriteRepository } from './prisma-events-write.repository.js';

export class PrismaEventsRepository implements EventsRepository {
  private readonly readRepo: PrismaEventsReadRepository;
  private readonly writeRepo: PrismaEventsWriteRepository;

  constructor(prisma: PrismaClient) {
    this.readRepo = new PrismaEventsReadRepository(prisma);
    this.writeRepo = new PrismaEventsWriteRepository(prisma);
  }

  listEvents(query: ListEventsFilterQuery) {
    return this.readRepo.listEvents(query);
  }

  findEventById(dahiraId: string, eventId: string) {
    return this.readRepo.findEventById(dahiraId, eventId);
  }

  listActiveMembersForEvents(dahiraId: string) {
    return this.readRepo.listActiveMembersForEvents(dahiraId);
  }

  createEvent(input: {
    dahiraId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
    createdByAccountId: string;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    return this.writeRepo.createEvent(input);
  }

  updateEvent(input: {
    dahiraId: string;
    eventId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    return this.writeRepo.updateEvent(input);
  }

  cancelEvent(input: {
    dahiraId: string;
    eventId: string;
    reason: string;
    cancelledByAccountId: string;
    now: Date;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }> {
    return this.writeRepo.cancelEvent(input);
  }

  syncParticipants(input: {
    dahiraId: string;
    eventId: string;
    mode: 'all_active' | 'selected';
    memberIds?: string[];
  }): Promise<EventParticipantDto[]> {
    return this.writeRepo.syncParticipants(input);
  }

  markAttendance(input: {
    dahiraId: string;
    eventId: string;
    entries: Array<{ memberId: string; status: EventAttendanceStatus }>;
    actorAccountId: string;
    now: Date;
  }): Promise<EventParticipantDto[]> {
    return this.writeRepo.markAttendance(input);
  }

  upsertRsvp(input: {
    dahiraId: string;
    eventId: string;
    memberId: string;
    status: EventRsvpStatus;
    now: Date;
  }): Promise<EventRsvpResultDto> {
    return this.writeRepo.upsertRsvp(input);
  }
}
