import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import { computeCollectionProgress } from '../../domain/collections.js';
import {
  computeEventAttendanceSummary,
  isEventStatus,
  isEventType,
  validateYearMonth,
  type EventStatus,
  type EventType,
} from '../../domain/events.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  ActiveMemberRef,
  EventActiveMemberDto,
  EventDetailDto,
  EventFullRecord,
  EventLinkedCollectionDto,
  EventListItemDto,
  EventParticipantsSheetDto,
  EventsRepository,
  LinkedCollectionRawRecord,
  MyEventItemDto,
} from './events.repository.js';

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertValidUuid(value: unknown, label: string): string {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new DomainError(400, 'VALIDATION_ERROR', `${label} invalide.`);
  }
  return value.trim();
}

function parsePeriodFilter(raw?: string): 'upcoming' | 'past' | 'all' | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw !== 'upcoming' && raw !== 'past' && raw !== 'all') {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le paramètre period doit valoir upcoming, past ou all.',
    );
  }
  return raw;
}

function mapLinkedCollection(
  col: LinkedCollectionRawRecord,
  activeMembers: readonly ActiveMemberRef[],
  canManageFinances: boolean,
): EventLinkedCollectionDto {
  const base = {
    id: col.id,
    name: col.name,
    status: col.status,
    dueDate: col.dueDate,
    isMandatory: col.isMandatory,
  };
  if (!canManageFinances) {
    return base;
  }

  const byId = new Map<string, { memberId: string; memberStatus: 'active' | 'disabled' }>();
  if (col.scope === 'all_active' && col.status === 'open') {
    for (const m of activeMembers) {
      byId.set(m.memberId, m);
    }
  }
  for (const p of col.participants) {
    byId.set(p.memberId, p);
  }
  for (const pay of col.payments) {
    if (!byId.has(pay.memberId)) {
      byId.set(pay.memberId, { memberId: pay.memberId, memberStatus: 'active' });
    }
  }

  const progress = computeCollectionProgress({
    targetAmount: col.targetAmount,
    amountPerMember: col.amountPerMember,
    participants: [...byId.values()],
    payments: col.payments,
    collectionStatus: col.status,
  });

  return {
    ...base,
    totalCollected: progress.totalCollected,
    effectiveTargetAmount: progress.effectiveTargetAmount,
    progressPercent: progress.progressPercent,
  };
}

export function buildEventDetailDto(
  event: EventFullRecord,
  activeMembers: readonly ActiveMemberRef[],
  actor: AuthenticatedContext,
): EventDetailDto {
  const canManageEvents = actor.permissions.includes('events:manage');
  const canManageFinances = actor.permissions.includes('finances:manage');
  const mine = actor.memberId
    ? event.participants.find((p) => p.memberId === actor.memberId)
    : undefined;

  const base: EventDetailDto = {
    id: event.id,
    title: event.title,
    type: event.type,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    location: event.location,
    description: event.description,
    status: event.status,
    cancelledAt: event.cancelledAt,
    cancellationReason: event.cancellationReason,
    myRsvpStatus: mine?.rsvpStatus ?? null,
    myAttendanceStatus: mine?.attendanceStatus ?? null,
    linkedCollections: event.linkedCollections.map((c) =>
      mapLinkedCollection(c, activeMembers, canManageFinances),
    ),
  };

  if (canManageEvents) {
    base.attendanceSummary = computeEventAttendanceSummary(event.participants);
    base.participants = event.participants;
  }

  return base;
}

export class EventsReadService {
  constructor(private readonly repo: EventsRepository) {}

  async listEvents(
    actor: AuthenticatedContext,
    filters: { period?: string; status?: string; type?: string; month?: string } = {},
    now: Date = new Date(),
  ): Promise<EventListItemDto[]> {
    const period = parsePeriodFilter(filters.period);

    let status: EventStatus | undefined;
    if (filters.status !== undefined && filters.status !== '') {
      if (!isEventStatus(filters.status)) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Statut d’événement invalide.');
      }
      status = filters.status;
    }

    let type: EventType | undefined;
    if (filters.type !== undefined && filters.type !== '') {
      if (!isEventType(filters.type)) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Type d’événement invalide.');
      }
      type = filters.type;
    }

    let monthStartUtc: Date | undefined;
    let monthEndUtc: Date | undefined;
    if (filters.month !== undefined && filters.month !== '') {
      const parsed = validateYearMonth(filters.month);
      monthStartUtc = parsed.startUtc;
      monthEndUtc = parsed.endUtc;
    }

    const { events } = await this.repo.listEvents({
      dahiraId: actor.dahiraId!,
      period,
      status,
      type,
      monthStartUtc,
      monthEndUtc,
      now,
    });

    const canManageEvents = actor.permissions.includes('events:manage');

    return events.map((event) => {
      const mine = actor.memberId
        ? event.participants.find((p) => p.memberId === actor.memberId)
        : undefined;
      return {
        id: event.id,
        title: event.title,
        type: event.type,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        location: event.location,
        description: event.description,
        status: event.status,
        cancelledAt: event.cancelledAt,
        cancellationReason: event.cancellationReason,
        myRsvpStatus: mine?.rsvpStatus ?? null,
        myAttendanceStatus: mine?.attendanceStatus ?? null,
        linkedCollectionsCount: event.linkedCollections.length,
        ...(canManageEvents
          ? { attendanceSummary: computeEventAttendanceSummary(event.participants) }
          : {}),
      };
    });
  }

  async getMyEvents(
    actor: AuthenticatedContext,
    filters: { period?: string } = {},
    now: Date = new Date(),
  ): Promise<MyEventItemDto[]> {
    if (!actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre requis.');
    }
    const period = parsePeriodFilter(filters.period);
    const { events, activeMembers } = await this.repo.listEvents({
      dahiraId: actor.dahiraId!,
      period,
      now,
    });

    const canManageFinances = actor.permissions.includes('finances:manage');

    return events.map((event) => {
      const mine = event.participants.find((p) => p.memberId === actor.memberId);
      return {
        id: event.id,
        title: event.title,
        type: event.type,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        location: event.location,
        description: event.description,
        status: event.status,
        cancellationReason: event.cancellationReason,
        isParticipant: Boolean(mine),
        myRsvpStatus: mine?.rsvpStatus ?? null,
        myAttendanceStatus: mine?.attendanceStatus ?? null,
        linkedCollections: event.linkedCollections.map((c) =>
          mapLinkedCollection(c, activeMembers, canManageFinances),
        ),
      };
    });
  }

  async getEventDetail(actor: AuthenticatedContext, eventId: string): Promise<EventDetailDto> {
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');
    const found = await this.repo.findEventById(actor.dahiraId!, validId);
    if (!found) {
      throw new DomainError(404, 'NOT_FOUND', 'Événement introuvable.');
    }
    return buildEventDetailDto(found.event, found.activeMembers, actor);
  }

  async getEventParticipants(
    actor: AuthenticatedContext,
    eventId: string,
  ): Promise<EventParticipantsSheetDto> {
    // RM-04 / RM-05: Must check permission BEFORE DB query
    assertHasPermission(actor.permissions, 'events:manage');
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');
    const found = await this.repo.findEventById(actor.dahiraId!, validId);
    if (!found) {
      throw new DomainError(404, 'NOT_FOUND', 'Événement introuvable.');
    }
    return {
      eventId: found.event.id,
      attendanceSummary: computeEventAttendanceSummary(found.event.participants),
      participants: found.event.participants,
    };
  }

  async listActiveMembers(
    actor: AuthenticatedContext,
  ): Promise<{ members: EventActiveMemberDto[] }> {
    assertHasPermission(actor.permissions, 'events:manage');
    const members = await this.repo.listActiveMembersForEvents(actor.dahiraId!);
    return { members };
  }
}
