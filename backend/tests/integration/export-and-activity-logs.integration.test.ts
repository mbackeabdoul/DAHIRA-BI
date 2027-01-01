import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createActiveMember,
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

function makePng(size = 96): Buffer {
  const buf = Buffer.alloc(size);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  return buf;
}

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Export JSON & Journal d’activité (L4-09, L4-10, RM-22, RM-23)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-09, L4-10, RM-22, RM-23: Dieuwrigne downloads secret-free JSON backup, logs sensitive actions, filters activity logs, and blocks non-Dieuwrigne', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'ExpA',
      phonePrefix: '7766000',
      ip: '198.51.100.66',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'ExpB',
      phonePrefix: '7767000',
      ip: '198.51.100.67',
    });

    // Adjoint has all 4 delegated permissions -> still NOT Dieuwrigne (RM-22)
    const adjoint = await createActiveMember(app, dahiraA.chef.agent, {
      fullName: 'Adjoint ExpA',
      phone: '776600009',
    });
    await createRoleAndAssign(
      dahiraA.chef.agent,
      'Adjoint Exp',
      ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
      adjoint.memberId,
    );

    // Seed Dahira A sensitive actions & track temporary passwords to assert ZERO leakage
    const newMemRes = await dahiraA.chef.agent.post('/api/v1/members').send({
      fullName: 'Nouveau Export A',
      phone: '776600099',
    });
    expect(newMemRes.status).toBe(201);
    const createdTempPwd = newMemRes.body.temporaryPassword as string;
    const newMemId = newMemRes.body.member.id as string;

    const resetRes = await dahiraA.chef.agent.post(`/api/v1/members/${newMemId}/password-reset`);
    expect(resetRes.status).toBe(200);
    const resetTempPwd = resetRes.body.temporaryPassword as string;

    // Finances (performed by treasurer so we have 2 distinct actors in activity logs)
    expect((await dahiraA.treasurer.agent.put('/api/v1/sass/config').send({
      monthlyAmount: 2500, dueDay: 10, lateThresholdMonths: 2,
    })).status).toBe(200);
    expect((await dahiraA.treasurer.agent.post('/api/v1/sass/payments').send({
      memberId: dahiraA.member1.memberId, amount: 2500, receiptReference: 'REC-EXP-SASS-1',
    })).status).toBe(201);
    const cashIn = (await dahiraA.treasurer.agent.post('/api/v1/cash/entries/in').send({
      amount: 10000, label: 'Don Export', receiptReference: 'REC-EXP-IN-1',
    })).body.entry;
    expect((await dahiraA.treasurer.agent.post(`/api/v1/cash/entries/${cashIn.id}/cancel`).send({
      reason: 'Erreur de saisie',
    })).status).toBe(201);
    expect((await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Export A', targetAmount: 20000, scope: 'all_active',
    })).status).toBe(201);
    expect((await dahiraA.treasurer.agent.post('/api/v1/diayante/campaigns').send({
      name: 'Campagne Export A',
    })).status).toBe(201);

    // Events + Settings + Logo + Photo
    const evA = (await dahiraA.chef.agent.post('/api/v1/events').send({
      title: 'Gamou Export A', type: 'gamou', startsAt: '2028-07-10T20:00:00.000Z',
    })).body.event;
    expect((await dahiraA.chef.agent.post(`/api/v1/events/${evA.id}/cancel`).send({
      reason: 'Report',
    })).status).toBe(200);
    expect((await dahiraA.chef.agent.patch('/api/v1/dahira/settings').send({
      address: 'Rue 10 Dakar',
    })).status).toBe(200);
    expect((await dahiraA.chef.agent.put('/api/v1/dahira/logo').set('Content-Type', 'image/png').send(makePng())).status).toBe(200);
    expect((await dahiraA.chef.agent.put(`/api/v1/members/${dahiraA.member1.memberId}/photo`).set('Content-Type', 'image/png').send(makePng())).status).toBe(200);

    // Seed Dahira B data to prove strict isolation in export & logs
    expect((await dahiraB.chef.agent.post('/api/v1/events').send({
      title: 'Confidentiel Dahira B', type: 'ziar', startsAt: '2028-08-01T10:00:00.000Z',
    })).status).toBe(201);

    // 1. RM-22: Non-Dieuwrigne blocked on /dahira/export and /activity-logs
    for (const agent of [adjoint.agent, dahiraA.treasurer.agent, dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const rExp = await agent.get('/api/v1/dahira/export');
      expect(rExp.status).toBe(403);
      expect(rExp.body.code).toBe('FORBIDDEN');

      const rLogs = await agent.get('/api/v1/activity-logs');
      expect(rLogs.status).toBe(403);
      expect(rLogs.body.code).toBe('FORBIDDEN');
    }

    // 2. Dieuwrigne A downloads JSON export (RM-23)
    const expRes = await dahiraA.chef.agent.get('/api/v1/dahira/export');
    expect(expRes.status).toBe(200);
    expect(expRes.headers['cache-control']).toBe('no-store');
    expect(expRes.headers['content-type']).toMatch(/^application\/json;\s*charset=utf-8/i);
    expect(expRes.headers['content-disposition']).toMatch(
      /^attachment; filename="dahira-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );

    const payload = expRes.body;
    expect(payload.formatVersion).toBe(1);
    expect(payload.exportedAt).toBeTruthy();
    expect(payload.dahira).toMatchObject({
      id: dahiraA.dahiraId,
      name: 'Dahira ExpA',
      address: 'Rue 10 Dakar',
      hasLogo: true,
    });
    expect(payload.members.length).toBeGreaterThanOrEqual(7);
    expect(payload.roles.length).toBeGreaterThanOrEqual(5);
    expect(payload.sass.config).toMatchObject({ monthlyAmount: 2500 });
    expect(payload.sass.payments.length).toBeGreaterThanOrEqual(1);
    expect(payload.collections.length).toBeGreaterThanOrEqual(1);
    expect(payload.diayante.campaigns.length).toBeGreaterThanOrEqual(1);
    expect(payload.cashEntries.length).toBeGreaterThanOrEqual(3);
    expect(payload.events.length).toBe(1);
    expect(payload.activityLogs.length).toBeGreaterThan(0);

    // Zero secrets, zero binary bytes, zero sessions, zero Dahira B leakage
    const serializedExport = JSON.stringify(payload);
    for (const forbidden of [
      'passwordHash',
      'password_hash',
      'temporaryPassword',
      '$argon2',
      'tokenHash',
      'logoBytes',
      'photoBytes',
      createdTempPwd,
      resetTempPwd,
      'Dahira ExpB',
      'Confidentiel Dahira B',
      dahiraB.dahiraId,
      dahiraB.member1.phone,
    ]) {
      expect(serializedExport).not.toContain(forbidden);
    }

    // 3. Activity logs include sensitive actions & settings.export_downloaded, zero secrets, zero Dahira B
    const allLogsRes = await dahiraA.chef.agent.get('/api/v1/activity-logs?limit=200');
    expect(allLogsRes.status).toBe(200);
    expect(allLogsRes.headers['cache-control']).toBe('no-store');
    const items = allLogsRes.body.items as Array<{
      id: string;
      category: string;
      action: string;
      createdAt: string;
      actor: { id: string; fullName: string; accountType: string };
    }>;
    expect(allLogsRes.body.total).toBe(items.length);

    // Descending chronological order
    for (let i = 1; i < items.length; i++) {
      expect(new Date(items[i - 1]!.createdAt).getTime()).toBeGreaterThanOrEqual(
        new Date(items[i]!.createdAt).getTime(),
      );
    }

    const actions = new Set(items.map((x) => x.action));
    for (const expectedAction of [
      'member.created',
      'member.password_reset',
      'member.photo_updated',
      'role.created',
      'sass.config_updated',
      'sass.payment_recorded',
      'cash.entry_recorded',
      'cash.entry_cancelled',
      'collection.created',
      'diayante.campaign_created',
      'event.created',
      'event.cancelled',
      'settings.updated',
      'settings.logo_updated',
      'settings.export_downloaded',
    ]) {
      expect(actions.has(expectedAction)).toBe(true);
    }

    const serializedLogs = JSON.stringify(allLogsRes.body);
    for (const forbidden of [
      createdTempPwd,
      resetTempPwd,
      'passwordHash',
      'password_hash',
      'temporaryPassword',
      '$argon2',
      'Confidentiel Dahira B',
    ]) {
      expect(serializedLogs).not.toContain(forbidden);
    }

    // 4. Activity log filters: category, actorAccountId, from/to, pagination
    const evLogs = await dahiraA.chef.agent.get('/api/v1/activity-logs?category=events');
    expect(evLogs.status).toBe(200);
    expect(evLogs.body.items.length).toBeGreaterThanOrEqual(2);
    expect(evLogs.body.items.every((x: { category: string }) => x.category === 'events')).toBe(true);

    const chefLogs = await dahiraA.chef.agent.get(
      `/api/v1/activity-logs?actorAccountId=${dahiraA.chef.accountId}`,
    );
    expect(chefLogs.status).toBe(200);
    expect(chefLogs.body.items.length).toBeGreaterThan(0);
    expect(
      chefLogs.body.items.every((x: { actor: { id: string } }) => x.actor.id === dahiraA.chef.accountId),
    ).toBe(true);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayLogs = await dahiraA.chef.agent.get(
      `/api/v1/activity-logs?from=${todayStr}&to=${todayStr}&limit=5&offset=0`,
    );
    expect(todayLogs.status).toBe(200);
    expect(todayLogs.body.items.length).toBe(5);
    expect(todayLogs.body.limit).toBe(5);
    expect(todayLogs.body.offset).toBe(0);

    const futureLogs = await dahiraA.chef.agent.get(
      '/api/v1/activity-logs?from=2099-01-01&to=2099-01-02',
    );
    expect(futureLogs.status).toBe(200);
    expect(futureLogs.body.items).toEqual([]);

    // Invalid filters -> 400 VALIDATION_ERROR
    for (const badQuery of [
      'category=inconnue',
      'actorAccountId=not-a-uuid',
      'from=2027-02-20T00:00:00Z&to=2027-02-10T00:00:00Z',
      'from=date-invalide',
      'limit=0',
      'limit=201',
    ]) {
      const badRes = await dahiraA.chef.agent.get(`/api/v1/activity-logs?${badQuery}`);
      expect(badRes.status).toBe(400);
      expect(badRes.body.code).toBe('VALIDATION_ERROR');
    }
  });
});
