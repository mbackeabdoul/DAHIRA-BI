import { DomainError } from './access-control.js';

export const EVENT_TYPES = ['reunion', 'gamou', 'magal', 'ziar', 'xassida', 'autre'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_STATUSES = ['scheduled', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_RSVP_STATUSES = ['going', 'not_going', 'maybe'] as const;
export type EventRsvpStatus = (typeof EVENT_RSVP_STATUSES)[number];

export const EVENT_ATTENDANCE_STATUSES = ['present', 'absent', 'excused'] as const;
export type EventAttendanceStatus = (typeof EVENT_ATTENDANCE_STATUSES)[number];

const EVENT_TYPE_SET = new Set<string>(EVENT_TYPES);
const EVENT_STATUS_SET = new Set<string>(EVENT_STATUSES);
const EVENT_RSVP_SET = new Set<string>(EVENT_RSVP_STATUSES);
const EVENT_ATTENDANCE_SET = new Set<string>(EVENT_ATTENDANCE_STATUSES);

const MAX_TITLE_LENGTH = 160;
const MAX_LOCATION_LENGTH = 250;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_CANCELLATION_REASON_LENGTH = 500;

export interface CreateEventInput {
  title: string;
  type: string;
  startsAt: Date | string;
  endsAt?: Date | string | null;
  location?: string | null;
  description?: string | null;
}

export interface UpdateEventInput {
  title?: string;
  type?: string;
  startsAt?: Date | string;
  endsAt?: Date | string | null;
  location?: string | null;
  description?: string | null;
}

export interface ValidatedEventData {
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
  description: string | null;
}

export interface EventParticipantStatusRecord {
  attendanceStatus: EventAttendanceStatus | null;
  rsvpStatus: EventRsvpStatus | null;
}

export interface EventAttendanceSummary {
  totalParticipants: number;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  unmarkedCount: number;
  attendanceRatePercent: number;
  rsvpGoingCount: number;
  rsvpMaybeCount: number;
  rsvpNotGoingCount: number;
}

export function isEventType(value: string): value is EventType {
  return EVENT_TYPE_SET.has(value);
}

export function isEventStatus(value: string): value is EventStatus {
  return EVENT_STATUS_SET.has(value);
}

export function isEventRsvpStatus(value: string): value is EventRsvpStatus {
  return EVENT_RSVP_SET.has(value);
}

export function isEventAttendanceStatus(value: string): value is EventAttendanceStatus {
  return EVENT_ATTENDANCE_SET.has(value);
}

function parseRequiredDate(value: Date | string, fieldLabel: string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new DomainError(400, 'VALIDATION_ERROR', `${fieldLabel} est invalide.`);
    }
    return new Date(value.getTime());
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError(400, 'VALIDATION_ERROR', `${fieldLabel} est obligatoire.`);
  }
  const parsed = new Date(value.trim());
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainError(400, 'VALIDATION_ERROR', `${fieldLabel} est invalide.`);
  }
  return parsed;
}

function parseOptionalText(
  value: string | null | undefined,
  maxLength: number,
  fieldLabel: string,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw new DomainError(400, 'VALIDATION_ERROR', `${fieldLabel} est invalide.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > maxLength) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `${fieldLabel} ne doit pas dépasser ${maxLength} caractères.`,
    );
  }
  return trimmed;
}

export function validateCreateEventInput(input: CreateEventInput): ValidatedEventData {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le titre de l’événement est obligatoire (max ${MAX_TITLE_LENGTH} caractères).`,
    );
  }
  if (typeof input.type !== 'string' || !isEventType(input.type)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le type d’événement doit être parmi : ${EVENT_TYPES.join(', ')}.`,
    );
  }

  const startsAt = parseRequiredDate(input.startsAt, 'La date de début');
  let endsAt: Date | null = null;
  if (input.endsAt !== null && input.endsAt !== undefined && input.endsAt !== '') {
    endsAt = parseRequiredDate(input.endsAt, 'La date de fin');
    if (endsAt.getTime() < startsAt.getTime()) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La date de fin doit être postérieure ou égale à la date de début.',
      );
    }
  }

  return {
    title,
    type: input.type,
    startsAt,
    endsAt,
    location: parseOptionalText(input.location, MAX_LOCATION_LENGTH, 'Le lieu'),
    description: parseOptionalText(input.description, MAX_DESCRIPTION_LENGTH, 'La description'),
  };
}

export function validateUpdateEventInput(
  current: ValidatedEventData,
  patch: UpdateEventInput,
): ValidatedEventData {
  return validateCreateEventInput({
    title: patch.title !== undefined ? patch.title : current.title,
    type: patch.type !== undefined ? patch.type : current.type,
    startsAt: patch.startsAt !== undefined ? patch.startsAt : current.startsAt,
    endsAt: patch.endsAt !== undefined ? patch.endsAt : current.endsAt,
    location: patch.location !== undefined ? patch.location : current.location,
    description: patch.description !== undefined ? patch.description : current.description,
  });
}

export function assertEventScheduled(
  status: EventStatus,
  options: { forCancellation?: boolean } = {},
): void {
  if (status !== 'cancelled') return;
  if (options.forCancellation) {
    throw new DomainError(409, 'EVENT_ALREADY_CANCELLED', 'Cet événement est déjà annulé.');
  }
  throw new DomainError(
    409,
    'EVENT_CANCELLED',
    'Cette opération est impossible sur un événement annulé.',
  );
}

export function assertCancellationReason(reason: unknown): string {
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  if (trimmed.length === 0 || trimmed.length > MAX_CANCELLATION_REASON_LENGTH) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le motif d’annulation est obligatoire (max ${MAX_CANCELLATION_REASON_LENGTH} caractères).`,
    );
  }
  return trimmed;
}

export function validateEventRsvpStatus(value: unknown): EventRsvpStatus {
  if (typeof value !== 'string' || !isEventRsvpStatus(value)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le statut RSVP doit être parmi : ${EVENT_RSVP_STATUSES.join(', ')}.`,
    );
  }
  return value;
}

export function validateEventAttendanceStatus(value: unknown): EventAttendanceStatus {
  if (typeof value !== 'string' || !isEventAttendanceStatus(value)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      `Le statut de présence doit être parmi : ${EVENT_ATTENDANCE_STATUSES.join(', ')}.`,
    );
  }
  return value;
}

export function computeEventAttendanceSummary(
  participants: readonly EventParticipantStatusRecord[],
): EventAttendanceSummary {
  let presentCount = 0;
  let absentCount = 0;
  let excusedCount = 0;
  let unmarkedCount = 0;
  let rsvpGoingCount = 0;
  let rsvpMaybeCount = 0;
  let rsvpNotGoingCount = 0;

  for (const p of participants) {
    if (p.attendanceStatus === 'present') presentCount += 1;
    else if (p.attendanceStatus === 'absent') absentCount += 1;
    else if (p.attendanceStatus === 'excused') excusedCount += 1;
    else unmarkedCount += 1;

    if (p.rsvpStatus === 'going') rsvpGoingCount += 1;
    else if (p.rsvpStatus === 'maybe') rsvpMaybeCount += 1;
    else if (p.rsvpStatus === 'not_going') rsvpNotGoingCount += 1;
  }

  const totalParticipants = participants.length;
  const attendanceRatePercent =
    totalParticipants === 0 ? 0 : Math.round((presentCount / totalParticipants) * 100);

  return {
    totalParticipants,
    presentCount,
    absentCount,
    excusedCount,
    unmarkedCount,
    attendanceRatePercent,
    rsvpGoingCount,
    rsvpMaybeCount,
    rsvpNotGoingCount,
  };
}

export function validateYearMonth(month: string): {
  year: number;
  month: number;
  startUtc: Date;
  endUtc: Date;
} {
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Le paramètre month doit respecter YYYY-MM.');
  }
  const year = Number(month.slice(0, 4));
  const monthNum = Number(month.slice(5, 7));
  return {
    year,
    month: monthNum,
    startUtc: new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0)),
    endUtc: new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0)),
  };
}
