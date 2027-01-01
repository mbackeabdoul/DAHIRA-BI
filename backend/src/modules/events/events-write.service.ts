import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import {
  assertCancellationReason,
  assertEventScheduled,
  computeEventAttendanceSummary,
  validateCreateEventInput,
  validateEventAttendanceStatus,
  validateEventRsvpStatus,
  validateUpdateEventInput,
  type EventAttendanceStatus,
} from '../../domain/events.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import { assertValidUuid, buildEventDetailDto } from './events-read.service.js';
import type {
  EventDetailDto,
  EventParticipantsSheetDto,
  EventRsvpResultDto,
  EventsRepository,
} from './events.repository.js';

const MAX_ATTENDANCE_ENTRIES = 500;

export class EventsWriteService {
  constructor(
    private readonly repo: EventsRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  async createEvent(
    actor: AuthenticatedContext,
    body: Record<string, unknown>,
  ): Promise<EventDetailDto> {
    assertHasPermission(actor.permissions, 'events:manage');

    const validated = validateCreateEventInput({
      title: body.title as string,
      type: body.type as string,
      startsAt: body.startsAt as string,
      endsAt: body.endsAt as string | null | undefined,
      location: body.location as string | null | undefined,
      description: body.description as string | null | undefined,
    });

    const { event, activeMembers } = await this.repo.createEvent({
      dahiraId: actor.dahiraId!,
      ...validated,
      createdByAccountId: actor.accountId,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'events',
      action: 'event.created',
      summary: `Création de l’événement « ${event.title} » (${event.type})`,
      targetType: 'event',
      targetId: event.id,
      metadata: { eventId: event.id, title: event.title, type: event.type },
    });

    return buildEventDetailDto(event, activeMembers, actor);
  }

  async updateEvent(
    actor: AuthenticatedContext,
    eventId: string,
    body: Record<string, unknown>,
  ): Promise<EventDetailDto> {
    assertHasPermission(actor.permissions, 'events:manage');
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');

    const existing = await this.repo.findEventById(actor.dahiraId!, validId);
    if (!existing) {
      throw new DomainError(404, 'NOT_FOUND', 'Événement introuvable.');
    }
    assertEventScheduled(existing.event.status);

    const validated = validateUpdateEventInput(
      {
        title: existing.event.title,
        type: existing.event.type,
        startsAt: existing.event.startsAt,
        endsAt: existing.event.endsAt,
        location: existing.event.location,
        description: existing.event.description,
      },
      {
        title: body.title as string | undefined,
        type: body.type as string | undefined,
        startsAt: body.startsAt as string | undefined,
        endsAt: body.endsAt as string | null | undefined,
        location: body.location as string | null | undefined,
        description: body.description as string | null | undefined,
      },
    );

    const { event, activeMembers } = await this.repo.updateEvent({
      dahiraId: actor.dahiraId!,
      eventId: validId,
      ...validated,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'events',
      action: 'event.updated',
      summary: `Modification de l’événement « ${event.title} »`,
      targetType: 'event',
      targetId: event.id,
      metadata: { eventId: event.id, title: event.title, type: event.type },
    });

    return buildEventDetailDto(event, activeMembers, actor);
  }

  async cancelEvent(
    actor: AuthenticatedContext,
    eventId: string,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<EventDetailDto> {
    assertHasPermission(actor.permissions, 'events:manage');
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');
    const reason = assertCancellationReason(body.reason);

    const { event, activeMembers } = await this.repo.cancelEvent({
      dahiraId: actor.dahiraId!,
      eventId: validId,
      reason,
      cancelledByAccountId: actor.accountId,
      now,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'events',
      action: 'event.cancelled',
      summary: `Annulation de l’événement « ${event.title} » (${reason})`,
      targetType: 'event',
      targetId: event.id,
      metadata: { eventId: event.id, title: event.title, reason },
    });

    return buildEventDetailDto(event, activeMembers, actor);
  }

  async syncParticipants(
    actor: AuthenticatedContext,
    eventId: string,
    body: Record<string, unknown>,
  ): Promise<EventParticipantsSheetDto> {
    assertHasPermission(actor.permissions, 'events:manage');
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');

    const mode = body.mode;
    if (mode !== 'all_active' && mode !== 'selected') {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Le mode des participants doit être "all_active" ou "selected".',
      );
    }

    let memberIds: string[] | undefined;
    if (mode === 'selected') {
      if (!Array.isArray(body.memberIds) || body.memberIds.length === 0) {
        throw new DomainError(
          400,
          'VALIDATION_ERROR',
          'Veuillez sélectionner au moins un membre actif.',
        );
      }
      const unique = new Set<string>();
      for (const rawId of body.memberIds) {
        unique.add(assertValidUuid(rawId, 'Identifiant de membre'));
      }
      memberIds = [...unique];
    }

    const participants = await this.repo.syncParticipants({
      dahiraId: actor.dahiraId!,
      eventId: validId,
      mode,
      memberIds,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'events',
      action: 'event.participants_updated',
      summary: `Mise à jour des participants de l’événement (mode : ${mode})`,
      targetType: 'event',
      targetId: validId,
      metadata: { eventId: validId, mode, participantsCount: participants.length },
    });

    return {
      eventId: validId,
      attendanceSummary: computeEventAttendanceSummary(participants),
      participants,
    };
  }

  async markAttendance(
    actor: AuthenticatedContext,
    eventId: string,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<EventParticipantsSheetDto> {
    assertHasPermission(actor.permissions, 'events:manage');
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');

    if (
      !Array.isArray(body.entries) ||
      body.entries.length === 0 ||
      body.entries.length > MAX_ATTENDANCE_ENTRIES
    ) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        `Veuillez fournir entre 1 et ${MAX_ATTENDANCE_ENTRIES} entrées de présence.`,
      );
    }

    const byMember = new Map<string, EventAttendanceStatus>();
    for (const raw of body.entries) {
      if (!raw || typeof raw !== 'object') {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Entrée de présence invalide.');
      }
      const item = raw as Record<string, unknown>;
      const memberId = assertValidUuid(item.memberId, 'Identifiant de membre');
      const status = validateEventAttendanceStatus(item.status);
      byMember.set(memberId, status);
    }

    const entries = [...byMember.entries()].map(([memberId, status]) => ({ memberId, status }));
    const participants = await this.repo.markAttendance({
      dahiraId: actor.dahiraId!,
      eventId: validId,
      entries,
      actorAccountId: actor.accountId,
      now,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'events',
      action: 'event.attendance_updated',
      summary: `Pointage de ${entries.length} présence(s) sur l’événement`,
      targetType: 'event',
      targetId: validId,
      metadata: { eventId: validId, entriesCount: entries.length },
    });

    return {
      eventId: validId,
      attendanceSummary: computeEventAttendanceSummary(participants),
      participants,
    };
  }

  async upsertRsvp(
    actor: AuthenticatedContext,
    eventId: string,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<EventRsvpResultDto> {
    if (!actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre requis.');
    }
    const validId = assertValidUuid(eventId, 'Identifiant d’événement');
    const status = validateEventRsvpStatus(body.status);

    return this.repo.upsertRsvp({
      dahiraId: actor.dahiraId!,
      eventId: validId,
      memberId: actor.memberId,
      status,
      now,
    });
  }
}
