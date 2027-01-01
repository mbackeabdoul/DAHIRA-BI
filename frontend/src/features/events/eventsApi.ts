import { ApiError, httpClient } from '../../api/httpClient';

export const EVENTS_QUERY_KEY = ['events'] as const;
export const EVENT_ACTIVE_MEMBERS_QUERY_KEY = ['events', 'active-members'] as const;

export interface EventActiveMemberDto {
  id: string;
  fullName: string;
  memberNumber: string;
}

export const EVENT_TYPES = ['reunion', 'gamou', 'magal', 'ziar', 'xassida', 'autre'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type EventStatus = 'scheduled' | 'cancelled';
export type EventRsvpStatus = 'going' | 'not_going' | 'maybe';
export type EventAttendanceStatus = 'present' | 'absent' | 'excused';
export type EventPeriodFilter = 'upcoming' | 'past' | 'all';

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  reunion: 'Réunion',
  gamou: 'Gamou',
  magal: 'Magal',
  ziar: 'Ziar',
  xassida: 'Xassida',
  autre: 'Autre',
};

export const EVENT_TYPE_BADGE_CLASSES: Record<EventType, string> = {
  reunion: 'bg-emerald-50 text-[#14532D] border-emerald-200',
  gamou: 'bg-amber-50 text-amber-900 border-amber-200',
  magal: 'bg-yellow-50 text-yellow-900 border-yellow-300',
  ziar: 'bg-teal-50 text-teal-900 border-teal-200',
  xassida: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  autre: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const RSVP_LABELS: Record<EventRsvpStatus, string> = {
  going: 'Participe',
  maybe: 'Peut-être',
  not_going: 'Absent',
};

export const ATTENDANCE_LABELS: Record<EventAttendanceStatus, string> = {
  present: 'Présent',
  absent: 'Absent',
  excused: 'Excusé',
};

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

export interface EventParticipantDto {
  memberId: string;
  fullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  rsvpStatus: EventRsvpStatus | null;
  rsvpUpdatedAt: string | null;
  attendanceStatus: EventAttendanceStatus | null;
  attendanceMarkedAt: string | null;
}

export interface EventLinkedCollectionPublicDto {
  id: string;
  name: string;
  status: 'open' | 'closed';
  dueDate: string | null;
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

export interface EventListItemDto {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancelledAt: string | null;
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
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  description: string | null;
  status: EventStatus;
  cancelledAt: string | null;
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
  startsAt: string;
  endsAt: string | null;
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
  rsvpUpdatedAt: string;
  attendanceStatus: EventAttendanceStatus | null;
}

export interface CreateEventPayload {
  title: string;
  type: EventType;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  description?: string | null;
}

export type UpdateEventPayload = Partial<CreateEventPayload>;

export interface ListEventsParams {
  period?: EventPeriodFilter;
  status?: EventStatus;
  type?: EventType;
  month?: string;
}

export function hasFinanceCollectionAmounts(
  col: EventLinkedCollectionDto,
): col is EventLinkedCollectionFinanceDto {
  return 'totalCollected' in col && typeof col.totalCollected === 'number';
}

export function formatEventDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getEventApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export const eventsApi = {
  async list(params?: ListEventsParams, signal?: AbortSignal): Promise<EventListItemDto[]> {
    const { data } = await httpClient.get<{ events: EventListItemDto[] }>('/events', {
      params,
      signal,
    });
    return data.events;
  },

  async getMe(
    params?: { period?: EventPeriodFilter },
    signal?: AbortSignal,
  ): Promise<MyEventItemDto[]> {
    const { data } = await httpClient.get<{ events: MyEventItemDto[] }>('/events/me', {
      params,
      signal,
    });
    return data.events;
  },

  async getDetail(eventId: string, signal?: AbortSignal): Promise<EventDetailDto> {
    const { data } = await httpClient.get<{ event: EventDetailDto }>(`/events/${eventId}`, {
      signal,
    });
    return data.event;
  },

  async getParticipants(eventId: string, signal?: AbortSignal): Promise<EventParticipantsSheetDto> {
    const { data } = await httpClient.get<EventParticipantsSheetDto>(
      `/events/${eventId}/participants`,
      { signal },
    );
    return data;
  },

  async create(payload: CreateEventPayload): Promise<EventDetailDto> {
    const { data } = await httpClient.post<{ event: EventDetailDto }>('/events', payload);
    return data.event;
  },

  async update(eventId: string, payload: UpdateEventPayload): Promise<EventDetailDto> {
    const { data } = await httpClient.patch<{ event: EventDetailDto }>(
      `/events/${eventId}`,
      payload,
    );
    return data.event;
  },

  async cancel(eventId: string, reason: string): Promise<EventDetailDto> {
    const { data } = await httpClient.post<{ event: EventDetailDto }>(
      `/events/${eventId}/cancel`,
      { reason },
    );
    return data.event;
  },

  async syncParticipants(
    eventId: string,
    payload: { mode: 'all_active' } | { mode: 'selected'; memberIds: string[] },
  ): Promise<EventParticipantsSheetDto> {
    const { data } = await httpClient.put<EventParticipantsSheetDto>(
      `/events/${eventId}/participants`,
      payload,
    );
    return data;
  },

  async markAttendance(
    eventId: string,
    entries: Array<{ memberId: string; status: EventAttendanceStatus }>,
  ): Promise<EventParticipantsSheetDto> {
    const { data } = await httpClient.put<EventParticipantsSheetDto>(
      `/events/${eventId}/attendance`,
      { entries },
    );
    return data;
  },

  async fetchActiveMembers(signal?: AbortSignal): Promise<EventActiveMemberDto[]> {
    const { data } = await httpClient.get<{ members: EventActiveMemberDto[] }>(
      '/events/active-members',
      { signal },
    );
    return data.members;
  },

  async upsertRsvp(eventId: string, status: EventRsvpStatus): Promise<EventRsvpResultDto> {
    const { data } = await httpClient.put<EventRsvpResultDto>(`/events/${eventId}/rsvp`, {
      status,
    });
    return data;
  },
};

export function fetchActiveEventMembers(signal?: AbortSignal): Promise<EventActiveMemberDto[]> {
  return eventsApi.fetchActiveMembers(signal);
}
