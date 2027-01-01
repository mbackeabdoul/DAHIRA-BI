import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  buildDashboardAlerts,
  buildDashboardPayload,
  type DashboardDahiraInfo,
  type DashboardEventsStats,
  type DashboardFinancesStats,
} from '../../src/domain/dashboard.js';

const sampleDahira: DashboardDahiraInfo = {
  id: 'd-1',
  name: 'Dahira Touba Dakar',
  city: 'Dakar',
  hasLogo: true,
  logoUpdatedAt: '2027-02-01T10:00:00.000Z',
};

const sampleFinances: DashboardFinancesStats = {
  cashBalance: 45000,
  currentMonth: '2027-02',
  sassConfigured: true,
  sassPaymentRatePercent: 60,
  sassPaidMembersCount: 3,
  sassExpectedMembersCount: 5,
  sassLateMembersCount: 2,
  openCollectionsCount: 2,
};

const sampleEvents: DashboardEventsStats = {
  nextEvent: {
    id: 'ev-1',
    title: 'Grand Gamou annuel',
    type: 'gamou',
    startsAt: '2027-02-15T18:00:00.000Z',
    endsAt: '2027-02-15T22:00:00.000Z',
    location: 'Mosquée centrale',
  },
  upcomingThisMonthCount: 3,
  upcomingNext7DaysCount: 1,
};

describe('Domain: Dashboard payload & alerts permission filtering (RM-24, Q3)', () => {
  const now = new Date('2027-02-10T12:00:00.000Z');

  it('includes members, finances and events blocks for Dieuwrigne / Adjoint with all permissions', () => {
    const permissions = [
      'members:manage',
      'finances:manage',
      'events:manage',
      'lessons:manage',
    ] as const;

    const alerts = buildDashboardAlerts({
      now,
      permissions,
      sassLateMembersCount: 2,
      sassCurrentMonth: '2027-02',
      openCollectionsDue: [
        { id: 'c-1', name: 'Collecte Gamou', dueDate: '2027-02-14T12:00:00.000Z' },
      ],
      upcomingEvents: [
        {
          id: 'ev-1',
          title: 'Grand Gamou annuel',
          type: 'gamou',
          startsAt: '2027-02-15T18:00:00.000Z',
        },
      ],
    });

    const payload = buildDashboardPayload({
      generatedAt: now,
      accountType: 'dieuwrigne',
      permissions,
      dahira: sampleDahira,
      members: { activeCount: 5, disabledCount: 1 },
      finances: sampleFinances,
      events: sampleEvents,
      alerts,
    });

    expect(payload.generatedAt).toBe('2027-02-10T12:00:00.000Z');
    expect(payload.members).toEqual({ activeCount: 5, disabledCount: 1, totalCount: 6 });
    expect(payload.finances).toEqual(sampleFinances);
    expect(payload.events).toEqual(sampleEvents);
    expect(payload.alertsCount).toBe(3);
    expect(payload.alerts.map((a) => a.type)).toEqual([
      'sass_late',
      'collection_due_soon',
      'upcoming_event',
    ]);
  });

  it('structurally omits members block for Treasurer (finances:manage only) (RM-24)', () => {
    const permissions = ['finances:manage'] as const;
    const payload = buildDashboardPayload({
      generatedAt: now,
      accountType: 'member',
      permissions,
      dahira: sampleDahira,
      members: { activeCount: 5, disabledCount: 1 },
      finances: sampleFinances,
      events: sampleEvents,
      alerts: [],
    });

    expect('members' in payload).toBe(false);
    expect(payload.members).toBeUndefined();
    expect(payload.finances).toEqual(sampleFinances);
    expect(payload.events).toEqual(sampleEvents);
  });

  it('structurally omits finances block and financial alerts for Secretary (no finances:manage) (RM-24)', () => {
    const permissions = ['members:manage', 'events:manage'] as const;
    const rawAlerts = buildDashboardAlerts({
      now,
      permissions: ['finances:manage'],
      sassLateMembersCount: 4,
      sassCurrentMonth: '2027-02',
      openCollectionsDue: [
        { id: 'c-1', name: 'Collecte urgente', dueDate: '2027-02-12T12:00:00.000Z' },
      ],
      upcomingEvents: [
        { id: 'ev-1', title: 'Séance Xassida', type: 'xassida', startsAt: '2027-02-13T18:00:00.000Z' },
      ],
    });

    const payload = buildDashboardPayload({
      generatedAt: now,
      accountType: 'member',
      permissions,
      dahira: sampleDahira,
      members: { activeCount: 5, disabledCount: 1 },
      finances: sampleFinances,
      events: sampleEvents,
      alerts: rawAlerts,
    });

    expect('finances' in payload).toBe(false);
    expect(payload.finances).toBeUndefined();
    expect(payload.members).toEqual({ activeCount: 5, disabledCount: 1, totalCount: 6 });
    expect(payload.alerts.map((a) => a.type)).toEqual(['upcoming_event']);
    expect(payload.alertsCount).toBe(1);
  });

  it('returns only events block for Responsable culturel (lessons:manage only)', () => {
    const payload = buildDashboardPayload({
      generatedAt: now,
      accountType: 'member',
      permissions: ['lessons:manage'],
      dahira: sampleDahira,
      members: { activeCount: 5, disabledCount: 1 },
      finances: sampleFinances,
      events: sampleEvents,
      alerts: [],
    });

    expect('members' in payload).toBe(false);
    expect('finances' in payload).toBe(false);
    expect(payload.events).toEqual(sampleEvents);
  });

  it('rejects plain Member (no permissions) and super_admin with 403 FORBIDDEN (RM-04, RM-18)', () => {
    for (const accountType of ['member', 'super_admin'] as const) {
      try {
        buildDashboardPayload({
          generatedAt: now,
          accountType,
          permissions: [],
          dahira: sampleDahira,
          events: sampleEvents,
          alerts: [],
        });
        expect.fail(`Expected FORBIDDEN for ${accountType}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(403);
        expect(err.code).toBe('FORBIDDEN');
      }
    }
  });

  it('filters alerts to 7-day window, excludes distant items, and sorts by priority and date (Q3)', () => {
    const alerts = buildDashboardAlerts({
      now,
      permissions: ['finances:manage'],
      sassLateMembersCount: 2,
      sassCurrentMonth: '2027-02',
      openCollectionsDue: [
        { id: 'c-far', name: 'Collecte lointaine', dueDate: '2027-03-02T12:00:00.000Z' },
        { id: 'c-late', name: 'Collecte J+5', dueDate: '2027-02-15T12:00:00.000Z' },
        { id: 'c-soon', name: 'Collecte J+2', dueDate: '2027-02-12T12:00:00.000Z' },
        { id: 'c-past', name: 'Collecte expirée', dueDate: '2027-02-01T12:00:00.000Z' },
      ],
      upcomingEvents: [
        { id: 'ev-far', title: 'Événement J+15', type: 'magal', startsAt: '2027-02-25T18:00:00.000Z' },
        { id: 'ev-past', title: 'Événement passé', type: 'reunion', startsAt: '2027-02-09T18:00:00.000Z' },
        { id: 'ev-2', title: 'Événement J+6', type: 'ziar', startsAt: '2027-02-16T18:00:00.000Z' },
        { id: 'ev-1', title: 'Événement J+3', type: 'gamou', startsAt: '2027-02-13T18:00:00.000Z' },
      ],
    });

    expect(alerts.map((a) => `${a.type}:${a.entityId ?? 'sass'}`)).toEqual([
      'sass_late:sass',
      'collection_due_soon:c-soon',
      'collection_due_soon:c-late',
      'upcoming_event:ev-1',
      'upcoming_event:ev-2',
    ]);
    expect(alerts[0]?.severity).toBe('warning');
    expect(alerts[0]?.count).toBe(2);
    expect(alerts[1]?.severity).toBe('warning');
    expect(alerts[3]?.severity).toBe('info');

    const secretaryAlerts = buildDashboardAlerts({
      now,
      permissions: ['members:manage', 'events:manage'],
      sassLateMembersCount: 5,
      openCollectionsDue: [
        { id: 'c-soon', name: 'Collecte J+2', dueDate: '2027-02-12T12:00:00.000Z' },
      ],
      upcomingEvents: [
        { id: 'ev-1', title: 'Événement J+3', type: 'gamou', startsAt: '2027-02-13T18:00:00.000Z' },
      ],
    });
    expect(secretaryAlerts.map((a) => a.type)).toEqual(['upcoming_event']);
  });
});
