import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, getCurrentYearMonthAndDay } from '../../src/domain/sass.js';
import {
  createActiveMember,
  createLot3TestContext,
  createRoleAndAssign,
  registerDahira,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Tableau de bord & Alertes (L4-06, L4-07, RM-24)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-06, L4-07, RM-24: computes server-side KPIs & 7-day alerts and strictly filters blocks by permissions', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'DashA',
      phonePrefix: '7761000',
      ip: '198.51.100.61',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'DashB',
      phonePrefix: '7762000',
      ip: '198.51.100.62',
    });

    // Give secretary events:manage (in addition to members:manage, still NO finances:manage)
    await createRoleAndAssign(
      dahira.chef.agent,
      'Sec Événements',
      ['events:manage'],
      dahira.secretary.memberId,
    );

    // Create a Responsable culturel (lessons:manage only) and a custom role (events:manage only)
    const cultural = await createActiveMember(app, dahira.chef.agent, {
      fullName: 'Resp Culturel',
      phone: '776100007',
    });
    await createRoleAndAssign(
      dahira.chef.agent,
      'Resp Culturel',
      ['lessons:manage'],
      cultural.memberId,
    );

    const customEvents = await createActiveMember(app, dahira.chef.agent, {
      fullName: 'Délégué Agenda',
      phone: '776100008',
    });
    await createRoleAndAssign(
      dahira.chef.agent,
      'Délégué Agenda',
      ['events:manage'],
      customEvents.memberId,
    );
    // Active members in dahira = 7 (chef, treasurer, secretary, member1, member2, cultural, customEvents), disabled = 1

    // Configure Sass and backdate start by 2 months so unpaid members are strictly late regardless of day of month
    const now = new Date();
    const { month: currentMonth } = getCurrentYearMonthAndDay(now);
    const twoMonthsAgo = addMonths(currentMonth, -2);
    const joinedBackdated = new Date(`${twoMonthsAgo}-01T08:00:00.000Z`);

    expect(
      (await dahira.treasurer.agent.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 5,
        lateThresholdMonths: 1,
      })).status,
    ).toBe(200);

    await ctx.prisma.sassConfig.update({
      where: { dahiraId: dahira.dahiraId },
      data: { firstConfiguredMonth: twoMonthsAgo },
    });
    await ctx.prisma.sassMonthlyRate.updateMany({
      where: { dahiraId: dahira.dahiraId },
      data: { effectiveFromMonth: twoMonthsAgo },
    });
    await ctx.prisma.member.updateMany({
      where: { dahiraId: dahira.dahiraId },
      data: { joinedAt: joinedBackdated },
    });

    // 4 of 7 active members pay 3 months (6 000 FCFA each = 24 000 FCFA); 3 active members remain late
    const paidMembers = [
      dahira.chef.memberId,
      dahira.treasurer.memberId,
      dahira.secretary.memberId,
      dahira.member1.memberId,
    ];
    for (let i = 0; i < paidMembers.length; i++) {
      const payRes = await dahira.treasurer.agent.post('/api/v1/sass/payments').send({
        memberId: paidMembers[i],
        amount: 6000,
        receiptReference: `REC-DASH-SASS-${i + 1}`,
      });
      expect(payRes.status).toBe(201);
    }

    // Add manual_in 21 000 FCFA -> total cashBalance = 45 000 FCFA
    expect(
      (await dahira.treasurer.agent.post('/api/v1/cash/entries/in').send({
        amount: 21000,
        label: 'Don ouverture',
        receiptReference: 'REC-DASH-IN-1',
      })).status,
    ).toBe(201);

    // Collections: 1 due in 4 days (alert), 1 due in 20 days (no alert), 1 closed due in 2 days (no alert)
    const dayMs = 24 * 60 * 60 * 1000;
    const dueSoonIso = new Date(now.getTime() + 4 * dayMs).toISOString();
    const dueFarIso = new Date(now.getTime() + 20 * dayMs).toISOString();
    const dueClosedIso = new Date(now.getTime() + 2 * dayMs).toISOString();

    const colSoon = (await dahira.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Urgente 4j',
      targetAmount: 50000,
      dueDate: dueSoonIso,
      scope: 'all_active',
    })).body.collection;
    const colFar = (await dahira.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Lointaine 20j',
      targetAmount: 50000,
      dueDate: dueFarIso,
      scope: 'all_active',
    })).body.collection;
    const colClosed = (await dahira.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Clôturée',
      targetAmount: 10000,
      dueDate: dueClosedIso,
      scope: 'all_active',
    })).body.collection;
    expect((await dahira.treasurer.agent.post(`/api/v1/collections/${colClosed.id}/close`)).status).toBe(200);

    // Events: 1 in 3 days (alert + nextEvent), 1 in 15 days (no alert), 1 cancelled in 1 day (excluded), 1 in Dahira B
    const evSoon = (await dahira.secretary.agent.post('/api/v1/events').send({
      title: 'Veillée Proche 3j',
      type: 'xassida',
      startsAt: new Date(now.getTime() + 3 * dayMs).toISOString(),
      location: 'Siège',
    })).body.event;
    const evFar = (await dahira.secretary.agent.post('/api/v1/events').send({
      title: 'Magal Lointain 15j',
      type: 'magal',
      startsAt: new Date(now.getTime() + 15 * dayMs).toISOString(),
    })).body.event;
    const evCancelled = (await dahira.secretary.agent.post('/api/v1/events').send({
      title: 'Réunion Annulée 1j',
      type: 'reunion',
      startsAt: new Date(now.getTime() + 1 * dayMs).toISOString(),
    })).body.event;
    expect(
      (await dahira.secretary.agent.post(`/api/v1/events/${evCancelled.id}/cancel`).send({
        reason: 'Reportée',
      })).status,
    ).toBe(200);
    await dahiraB.chef.agent.post('/api/v1/events').send({
      title: 'Événement Dahira B',
      type: 'gamou',
      startsAt: new Date(now.getTime() + 2 * dayMs).toISOString(),
    });

    // 1. Dieuwrigne -> complete dashboard + all 3 alert types (<= 7j only)
    const chefRes = await dahira.chef.agent.get('/api/v1/dashboard');
    expect(chefRes.status).toBe(200);
    expect(chefRes.headers['cache-control']).toBe('no-store');
    expect(chefRes.body.dahira).toMatchObject({
      id: dahira.dahiraId,
      name: 'Dahira DashA',
      city: 'Dakar',
      hasLogo: false,
      logoUpdatedAt: null,
    });
    expect(chefRes.body.members).toEqual({ activeCount: 7, disabledCount: 1, totalCount: 8 });
    expect(chefRes.body.finances).toMatchObject({
      cashBalance: 45000,
      currentMonth,
      sassConfigured: true,
      sassPaidMembersCount: 4,
      sassExpectedMembersCount: 7,
      sassLateMembersCount: 3,
      sassPaymentRatePercent: Math.round((4 * 100) / 7),
      openCollectionsCount: 2,
    });
    expect(chefRes.body.events.nextEvent).toMatchObject({
      id: evSoon.id,
      title: 'Veillée Proche 3j',
      type: 'xassida',
      location: 'Siège',
    });
    expect(chefRes.body.events.upcomingNext7DaysCount).toBe(1);
    expect(chefRes.body.alertsCount).toBe(3);
    expect(chefRes.body.alerts.map((a: { type: string }) => a.type)).toEqual([
      'sass_late',
      'collection_due_soon',
      'upcoming_event',
    ]);
    expect(chefRes.body.alerts[0]).toMatchObject({ type: 'sass_late', count: 3, severity: 'warning' });
    expect(chefRes.body.alerts[1]).toMatchObject({ type: 'collection_due_soon', entityId: colSoon.id });
    expect(chefRes.body.alerts[2]).toMatchObject({ type: 'upcoming_event', entityId: evSoon.id });
    const chefSerialized = JSON.stringify(chefRes.body);
    expect(chefSerialized).not.toContain(colFar.id);
    expect(chefSerialized).not.toContain(colClosed.id);
    expect(chefSerialized).not.toContain(evFar.id);
    expect(chefSerialized).not.toContain(evCancelled.id);
    expect(chefSerialized).not.toContain('Événement Dahira B');

    // 2. Treasurer (finances:manage only) -> finances + events + financial alerts, NO members block
    const treasRes = await dahira.treasurer.agent.get('/api/v1/dashboard');
    expect(treasRes.status).toBe(200);
    expect(treasRes.headers['cache-control']).toBe('no-store');
    expect('members' in treasRes.body).toBe(false);
    expect(treasRes.body.finances).toEqual(chefRes.body.finances);
    expect(treasRes.body.events.nextEvent.id).toBe(evSoon.id);
    expect(treasRes.body.alerts.map((a: { type: string }) => a.type)).toEqual([
      'sass_late',
      'collection_due_soon',
      'upcoming_event',
    ]);

    // 3. Secretary (members:manage + events:manage, NO finances:manage) -> members + events, ZERO finances/alerts
    const secRes = await dahira.secretary.agent.get('/api/v1/dashboard');
    expect(secRes.status).toBe(200);
    expect('finances' in secRes.body).toBe(false);
    expect(secRes.body.members).toEqual({ activeCount: 7, disabledCount: 1, totalCount: 8 });
    expect(secRes.body.events.nextEvent.id).toBe(evSoon.id);
    expect(secRes.body.alertsCount).toBe(1);
    expect(secRes.body.alerts.map((a: { type: string }) => a.type)).toEqual(['upcoming_event']);

    // 4. Responsable culturel (lessons:manage) & custom role (events:manage) -> events ONLY
    for (const agent of [cultural.agent, customEvents.agent]) {
      const r = await agent.get('/api/v1/dashboard');
      expect(r.status).toBe(200);
      expect('members' in r.body).toBe(false);
      expect('finances' in r.body).toBe(false);
      expect(r.body.events.nextEvent.id).toBe(evSoon.id);
      expect(r.body.alerts.map((a: { type: string }) => a.type)).toEqual(['upcoming_event']);
    }

    // 5. Simple member (0 permissions) -> 403 FORBIDDEN (RM-04, RM-24)
    const memRes = await dahira.member1.agent.get('/api/v1/dashboard');
    expect(memRes.status).toBe(403);
    expect(memRes.body.code).toBe('FORBIDDEN');
  });

  it('L4-06: handles unconfigured Sass and empty agenda cleanly on a fresh dahira', async () => {
    const app = ctx.getApp();
    const fresh = await registerDahira(app, {
      name: 'Dahira Fraîche',
      city: 'Thiès',
      fullName: 'Chef Fraîche',
      phone: '776300001',
      ip: '198.51.100.63',
    });

    const res = await fresh.agent.get('/api/v1/dashboard');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.members).toEqual({ activeCount: 1, disabledCount: 0, totalCount: 1 });
    expect(res.body.finances).toMatchObject({
      cashBalance: 0,
      sassConfigured: false,
      sassPaymentRatePercent: 0,
      sassPaidMembersCount: 0,
      sassExpectedMembersCount: 0,
      sassLateMembersCount: 0,
      openCollectionsCount: 0,
    });
    expect(res.body.events).toEqual({
      nextEvent: null,
      upcomingThisMonthCount: 0,
      upcomingNext7DaysCount: 0,
    });
    expect(res.body.alertsCount).toBe(0);
    expect(res.body.alerts).toEqual([]);
  });
});
