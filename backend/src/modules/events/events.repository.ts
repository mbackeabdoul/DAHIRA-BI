import type { CollectionScope, CollectionStatus } from '../../domain/collections.js';
import type {
  EventAttendanceStatus,
  EventAttendanceSummary,
  EventRsvpStatus,
  EventStatus,
  EventType,
} from '../../domain/events.js';

export interface EventParticipantDto {
  memberId: string;
  fullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  rsvpStatus: EventRsvpStatus | null;
  rsvpUpdatedAt: Date | null;
  attendanceStatus: EventAttendanceStatus | null;
  attendanceMarkedAt: Date | null;
}

export interface LinkedCollectionRawRecord {
  id: string;
  name: string;
  status: CollectionStatus;
  dueDate: Date | null;
  isMandatory: boolean;
  scope: CollectionScope;
  targetAmount: number | null;
  amountPerMember: number | null;
  participants: Array<{ memberId: string; memberStatus: 'active' | 'disabled' }>;
  payments: Array<{ memberId: string; amount: number; status: 'active' | 'cancelled' }>;
}

export interface EventLinkedCollectionPublicDto {
  id: string;
  name: string;
  status: CollectionStatus;
  dueDate: Date | null;
  isMandatory: boolean;
}

export interface EventLinkedCollectionFinanceDto extends EventLinkedCollectionPublicDto {
  totalCollected: number;
  effectiveTargetAmount: number;
  progressPercent: number;
}

export type EventLinkedCollectionDto =
  | EventLinkedCollectionPublicDto
  | EventLinkedCollectionFinanceDto;

export interface EventFullRecord {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  participants: EventParticipantDto[];
  linkedCollections: LinkedCollectionRawRecord[];
}

export interface EventListItemDto {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  myRsvpStatus: EventRsvpStatus | null;
  myAttendanceStatus: EventAttendanceStatus | null;
  linkedCollectionsCount: number;
  attendanceSummary?: EventAttendanceSummary;
}

export interface EventDetailDto {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  myRsvpStatus: EventRsvpStatus | null;
  myAttendanceStatus: EventAttendanceStatus | null;
  linkedCollections: EventLinkedCollectionDto[];
  attendanceSummary?: EventAttendanceSummary;
  participants?: EventParticipantDto[];
}

export interface MyEventItemDto {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancellationReason: string | null;
  isParticipant: boolean;
  myRsvpStatus: EventRsvpStatus | null;
  myAttendanceStatus: EventAttendanceStatus | null;
  linkedCollections: EventLinkedCollectionDto[];
}

export interface EventParticipantsSheetDto {
  eventId: string;
  attendanceSummary: EventAttendanceSummary;
  participants: EventParticipantDto[];
}

export interface EventRsvpResultDto {
  eventId: string;
  memberId: string;
  rsvpStatus: EventRsvpStatus;
  rsvpUpdatedAt: Date;
  attendanceStatus: EventAttendanceStatus | null;
}

export interface ListEventsFilterQuery {
  dahiraId: string;
  period?: 'upcoming' | 'past' | 'all';
  status?: EventStatus;
  type?: EventType;
  monthStartUtc?: Date;
  monthEndUtc?: Date;
  now: Date;
}

export interface ActiveMemberRef {
  memberId: string;
  memberStatus: 'active';
}

export interface EventActiveMemberDto {
  id: string;
  fullName: string;
  memberNumber: string;
}

export interface EventsRepository {
  listEvents(query: ListEventsFilterQuery): Promise<{
    events: EventFullRecord[];
    activeMembers: ActiveMemberRef[];
  }>;
  findEventById(
    dahiraId: string,
    eventId: string,
  ): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] } | null>;
  listActiveMembersForEvents(dahiraId: string): Promise<EventActiveMemberDto[]>;
  createEvent(input: {
    dahiraId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
    createdByAccountId: string;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }>;
  updateEvent(input: {
    dahiraId: string;
    eventId: string;
    title: string;
    type: EventType;
    startsAt: Date;
    endsAt: Date | null;
    location: string | null;
    description: string | null;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }>;
  cancelEvent(input: {
    dahiraId: string;
    eventId: string;
    reason: string;
    cancelledByAccountId: string;
    now: Date;
  }): Promise<{ event: EventFullRecord; activeMembers: ActiveMemberRef[] }>;
  syncParticipants(input: {
    dahiraId: string;
    eventId: string;
    mode: 'all_active' | 'selected';
    memberIds?: string[];
  }): Promise<EventParticipantDto[]>;
  markAttendance(input: {
    dahiraId: string;
    eventId: string;
    entries: Array<{ memberId: string; status: EventAttendanceStatus }>;
    actorAccountId: string;
    now: Date;
  }): Promise<EventParticipantDto[]>;
  upsertRsvp(input: {
    dahiraId: string;
    eventId: string;
    memberId: string;
    status: EventRsvpStatus;
    now: Date;
  }): Promise<EventRsvpResultDto>;
}
