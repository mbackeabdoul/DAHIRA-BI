import { describe, expect, it } from 'vitest';
import {
  assertCanAccessDashboard,
  assertIsDieuwrigne,
  DomainError,
  type ErrorCode,
} from '../../src/domain/access-control.js';
import {
  assertCancellationReason,
  assertEventScheduled,
  computeEventAttendanceSummary,
  EVENT_ATTENDANCE_STATUSES,
  EVENT_RSVP_STATUSES,
  EVENT_STATUSES,
  EVENT_TYPES,
  validateCreateEventInput,
  validateEventAttendanceStatus,
  validateEventRsvpStatus,
  validateUpdateEventInput,
  validateYearMonth,
} from '../../src/domain/events.js';

describe('Domain: Events validation & lifecycle (RM-20, RM-21, Q1, Q2)', () => {
  it('exposes the 6 closed event types, 2 statuses, 3 RSVP statuses and 3 attendance statuses', () => {
    expect(EVENT_TYPES).toEqual(['reunion', 'gamou', 'magal', 'ziar', 'xassida', 'autre']);
    expect(EVENT_STATUSES).toEqual(['scheduled', 'cancelled']);
    expect(EVENT_RSVP_STATUSES).toEqual(['going', 'not_going', 'maybe']);
    expect(EVENT_ATTENDANCE_STATUSES).toEqual(['present', 'absent', 'excused']);
  });

  it('accepts valid creation payloads for all 6 event types with or without endsAt (RM-20)', () => {
    for (const type of EVENT_TYPES) {
      const result = validateCreateEventInput({
        title: `  Événement ${type}  `,
        type,
        startsAt: '2027-02-15T18:00:00.000Z',
        endsAt: '2027-02-15T21:00:00.000Z',
        location: '  Siège de la dahira  ',
        description: '  Description facultative  ',
      });
      expect(result.title).toBe(`Événement ${type}`);
      expect(result.type).toBe(type);
      expect(result.startsAt).toBeInstanceOf(Date);
      expect(result.endsAt).toBeInstanceOf(Date);
      expect(result.location).toBe('Siège de la dahira');
      expect(result.description).toBe('Description facultative');
    }

    const withoutEnd = validateCreateEventInput({
      title: 'Veillée Xassida',
      type: 'xassida',
      startsAt: '2027-02-20T22:00:00.000Z',
      endsAt: null,
      location: '   ',
      description: '',
    });
    expect(withoutEnd.endsAt).toBeNull();
    expect(withoutEnd.location).toBeNull();
    expect(withoutEnd.description).toBeNull();

    const equalDates = validateCreateEventInput({
      title: 'Point rapide',
      type: 'reunion',
      startsAt: '2027-02-20T18:00:00.000Z',
      endsAt: '2027-02-20T18:00:00.000Z',
    });
    expect(equalDates.endsAt?.toISOString()).toBe('2027-02-20T18:00:00.000Z');
  });

  it('rejects empty title, unknown type, invalid startsAt or endsAt < startsAt with 400 (RM-20)', () => {
    const invalidInputs = [
      { title: '', type: 'reunion', startsAt: '2027-02-15T18:00:00Z' },
      { title: '   ', type: 'gamou', startsAt: '2027-02-15T18:00:00Z' },
      { title: 'Soirée', type: 'concert', startsAt: '2027-02-15T18:00:00Z' },
      { title: 'Soirée', type: '', startsAt: '2027-02-15T18:00:00Z' },
      { title: 'Réunion', type: 'reunion', startsAt: '' },
      { title: 'Réunion', type: 'reunion', startsAt: 'not-a-date' },
      {
        title: 'Réunion',
        type: 'reunion',
        startsAt: '2027-02-15T20:00:00Z',
        endsAt: '2027-02-15T18:00:00Z',
      },
      {
        title: 'Réunion',
        type: 'reunion',
        startsAt: '2027-02-15T20:00:00Z',
        endsAt: 'invalid-end',
      },
    ];

    for (const bad of invalidInputs) {
      try {
        validateCreateEventInput(bad);
        expect.fail(`Expected VALIDATION_ERROR for ${JSON.stringify(bad)}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('validates partial updates against existing startsAt/endsAt coherence (RM-20)', () => {
    const current = validateCreateEventInput({
      title: 'Réunion mensuelle',
      type: 'reunion',
      startsAt: '2027-02-15T18:00:00.000Z',
      endsAt: '2027-02-15T20:00:00.000Z',
      location: 'Siège',
      description: 'Ordre du jour',
    });

    const updated = validateUpdateEventInput(current, {
      title: 'Réunion extraordinaire',
      type: 'xassida',
      location: 'Mosquée centrale',
    });
    expect(updated.title).toBe('Réunion extraordinaire');
    expect(updated.type).toBe('xassida');
    expect(updated.location).toBe('Mosquée centrale');
    expect(updated.endsAt?.toISOString()).toBe('2027-02-15T20:00:00.000Z');

    expect(() =>
      validateUpdateEventInput(current, { startsAt: '2027-02-15T22:00:00.000Z' }),
    ).toThrowError(DomainError);

    const clearedEnd = validateUpdateEventInput(current, { endsAt: null });
    expect(clearedEnd.endsAt).toBeNull();
  });

  it('enforces RM-21 guards on cancelled events and cancellation reason', () => {
    expect(() => assertEventScheduled('scheduled')).not.toThrow();
    expect(() => assertEventScheduled('scheduled', { forCancellation: true })).not.toThrow();

    try {
      assertEventScheduled('cancelled');
      expect.fail('Expected EVENT_CANCELLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('EVENT_CANCELLED');
    }

    try {
      assertEventScheduled('cancelled', { forCancellation: true });
      expect.fail('Expected EVENT_ALREADY_CANCELLED');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('EVENT_ALREADY_CANCELLED');
    }

    expect(assertCancellationReason('  Report pour intempéries  ')).toBe(
      'Report pour intempéries',
    );
    for (const bad of ['', '   ', null, undefined]) {
      try {
        assertCancellationReason(bad);
        expect.fail('Expected VALIDATION_ERROR');
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('strictly separates RSVP statuses from official attendance statuses (Q2)', () => {
    expect(validateEventRsvpStatus('going')).toBe('going');
    expect(validateEventRsvpStatus('not_going')).toBe('not_going');
    expect(validateEventRsvpStatus('maybe')).toBe('maybe');
    for (const bad of ['present', 'absent', 'excused', 'oui', '', null]) {
      expect(() => validateEventRsvpStatus(bad)).toThrowError(DomainError);
    }

    expect(validateEventAttendanceStatus('present')).toBe('present');
    expect(validateEventAttendanceStatus('absent')).toBe('absent');
    expect(validateEventAttendanceStatus('excused')).toBe('excused');
    for (const bad of ['going', 'maybe', 'late', 'pending', '', null]) {
      expect(() => validateEventAttendanceStatus(bad)).toThrowError(DomainError);
    }
  });

  it('computes pure attendance and RSVP summary independently', () => {
    expect(computeEventAttendanceSummary([])).toEqual({
      totalParticipants: 0,
      presentCount: 0,
      absentCount: 0,
      excusedCount: 0,
      unmarkedCount: 0,
      attendanceRatePercent: 0,
      rsvpGoingCount: 0,
      rsvpMaybeCount: 0,
      rsvpNotGoingCount: 0,
    });

    const summary = computeEventAttendanceSummary([
      { attendanceStatus: 'present', rsvpStatus: 'going' },
      { attendanceStatus: 'absent', rsvpStatus: 'going' },
      { attendanceStatus: 'excused', rsvpStatus: 'maybe' },
      { attendanceStatus: null, rsvpStatus: 'not_going' },
    ]);
    expect(summary).toEqual({
      totalParticipants: 4,
      presentCount: 1,
      absentCount: 1,
      excusedCount: 1,
      unmarkedCount: 1,
      attendanceRatePercent: 25,
      rsvpGoingCount: 2,
      rsvpMaybeCount: 1,
      rsvpNotGoingCount: 1,
    });
  });

  it('validates YYYY-MM calendar filters and rejects invalid months', () => {
    const feb = validateYearMonth('2027-02');
    expect(feb.year).toBe(2027);
    expect(feb.month).toBe(2);
    expect(feb.startUtc.toISOString()).toBe('2027-02-01T00:00:00.000Z');
    expect(feb.endUtc.toISOString()).toBe('2027-03-01T00:00:00.000Z');

    for (const bad of ['2027-00', '2027-13', 'fev2027', '2027-2', '']) {
      expect(() => validateYearMonth(bad)).toThrowError(DomainError);
    }
  });

  it('exposes Lot 4 access-control guards and error codes (RM-22, RM-24)', () => {
    expect(() => assertCanAccessDashboard('dieuwrigne', [])).not.toThrow();
    expect(() => assertCanAccessDashboard('member', ['finances:manage'])).not.toThrow();
    expect(() => assertCanAccessDashboard('member', ['lessons:manage'])).not.toThrow();

    for (const args of [
      ['member', []] as const,
      ['super_admin', ['members:manage']] as const,
    ]) {
      try {
        assertCanAccessDashboard(args[0], args[1]);
        expect.fail('Expected FORBIDDEN');
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(403);
        expect(err.code).toBe('FORBIDDEN');
      }
    }

    expect(() => assertIsDieuwrigne('dieuwrigne')).not.toThrow();
    for (const type of ['member', 'super_admin'] as const) {
      expect(() => assertIsDieuwrigne(type)).toThrowError(DomainError);
    }

    const lot4Codes: ErrorCode[] = [
      'EVENT_CANCELLED',
      'EVENT_ALREADY_CANCELLED',
      'INVALID_IMAGE',
      'IMAGE_TOO_LARGE',
    ];
    expect(lot4Codes).toHaveLength(4);
  });
});
