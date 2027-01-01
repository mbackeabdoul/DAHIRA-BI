import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { initializeSuperAdmin } from '../../src/scripts/init-super-admin.js';
import {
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

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Matrice Isolation & RBAC (RM-03/04/05/15/16/18)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-11, RM-03, RM-04: rejects unauthenticated calls (401 before 403) and enforces PASSWORD_CHANGE_REQUIRED on all Lot 4 routes', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'L4Auth',
      phonePrefix: '7771000',
      ip: '198.51.100.71',
    });
    const ev = (await dahira.chef.agent.post('/api/v1/events').send({
      title: 'Réunion Auth', type: 'reunion', startsAt: '2028-09-10T18:00:00.000Z',
    })).body.event;

    const unauthRoutes = [
      '/api/v1/events',
      '/api/v1/events/me',
      `/api/v1/events/${ev.id}`,
      `/api/v1/events/${ev.id}/participants`,
      '/api/v1/dashboard',
      '/api/v1/dahira/settings',
      '/api/v1/dahira/logo',
      '/api/v1/dahira/export',
      `/api/v1/members/${dahira.member1.memberId}/photo`,
      '/api/v1/activity-logs',
    ];
    for (const path of unauthRoutes) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }

    // RM-03: member with temporary password blocked with 403 PASSWORD_CHANGE_REQUIRED
    const created = await dahira.chef.agent.post('/api/v1/members').send({
      fullName: 'Temp Lot4',
      phone: '777100099',
    });
    expect(created.status).toBe(201);
    const tempPassword = created.body.temporaryPassword as string;
    const tempMemberId = created.body.member.id as string;

    const tempAgent = request.agent(app);
    expect((await tempAgent.post('/api/v1/auth/sessions').send({
      phone: '777100099', password: tempPassword,
    })).status).toBe(200);

    const blocked = [
      await tempAgent.get('/api/v1/events'),
      await tempAgent.get('/api/v1/events/me'),
      await tempAgent.put(`/api/v1/events/${ev.id}/rsvp`).send({ status: 'going' }),
      await tempAgent.get('/api/v1/dashboard'),
      await tempAgent.get('/api/v1/dahira/settings'),
      await tempAgent.get('/api/v1/dahira/logo'),
      await tempAgent.get('/api/v1/dahira/export'),
      await tempAgent.get(`/api/v1/members/${tempMemberId}/photo`),
      await tempAgent.get('/api/v1/activity-logs'),
    ];
    for (const res of blocked) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }

    // After password change -> can access allowed member routes
    expect((await tempAgent.post('/api/v1/auth/password/change').send({
      currentPassword: tempPassword, newPassword: 'ChangedLot4Pass!',
    })).status).toBe(204);
    expect((await tempAgent.get('/api/v1/events/me')).status).toBe(200);
    expect((await tempAgent.put(`/api/v1/events/${ev.id}/rsvp`).send({ status: 'going' })).status).toBe(200);
  });

  it('L4-11, RM-04, RM-05: revokes events:manage immediately and enforces 403 before DB on /members/:otherId/photo', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'L4RbacA',
      phonePrefix: '7772000',
      ip: '198.51.100.72',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'L4RbacB',
      phonePrefix: '7773000',
      ip: '198.51.100.73',
    });

    const png = makePng();
    expect((await dahiraA.chef.agent.put(`/api/v1/members/${dahiraA.member2.memberId}/photo`).set('Content-Type', 'image/png').send(png)).status).toBe(200);
    expect((await dahiraB.chef.agent.put(`/api/v1/members/${dahiraB.member1.memberId}/photo`).set('Content-Type', 'image/png').send(png)).status).toBe(200);

    // RM-05: Simple member & Treasurer get 403 FORBIDDEN BEFORE DB on another member's photo (same dahira AND cross-dahira!)
    for (const agent of [dahiraA.member1.agent, dahiraA.treasurer.agent]) {
      const sameOther = await agent.get(`/api/v1/members/${dahiraA.member2.memberId}/photo`);
      expect(sameOther.status).toBe(403);
      expect(sameOther.body.code).toBe('FORBIDDEN');

      const crossOther = await agent.get(`/api/v1/members/${dahiraB.member1.memberId}/photo`);
      expect(crossOther.status).toBe(403);
      expect(crossOther.body.code).toBe('FORBIDDEN');
    }

    // RM-04: Grant events:manage to member2 -> succeeds -> revoke -> immediately 403
    const roleId = await createRoleAndAssign(
      dahiraA.chef.agent,
      'Délégué Events Temp',
      ['events:manage'],
      dahiraA.member2.memberId,
    );

    const createdEv = await dahiraA.member2.agent.post('/api/v1/events').send({
      title: 'Événement Temp', type: 'reunion', startsAt: '2028-10-01T18:00:00.000Z',
    });
    expect(createdEv.status).toBe(201);
    const evId = createdEv.body.event.id as string;
    expect((await dahiraA.member2.agent.get('/api/v1/dashboard')).status).toBe(200);
    expect((await dahiraA.member2.agent.get(`/api/v1/events/${evId}/participants`)).status).toBe(200);

    expect((await dahiraA.chef.agent.delete(`/api/v1/roles/${roleId}/members/${dahiraA.member2.memberId}`)).status).toBe(204);

    for (const res of [
      await dahiraA.member2.agent.post('/api/v1/events').send({ title: 'Bloqué', type: 'reunion', startsAt: '2028-10-02T18:00:00.000Z' }),
      await dahiraA.member2.agent.get(`/api/v1/events/${evId}/participants`),
      await dahiraA.member2.agent.put(`/api/v1/events/${evId}/attendance`).send({ entries: [{ memberId: dahiraA.member1.memberId, status: 'present' }] }),
      await dahiraA.member2.agent.get('/api/v1/dashboard'),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  it('L4-11, RM-15: enforces 404 cross-dahira isolation on events, participants, RSVP, collection link, logo and member photos', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'L4IsoA',
      phonePrefix: '7774000',
      ip: '198.51.100.74',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'L4IsoB',
      phonePrefix: '7775000',
      ip: '198.51.100.75',
    });

    const png = makePng();
    const evB = (await dahiraB.chef.agent.post('/api/v1/events').send({
      title: 'Événement Privé B', type: 'gamou', startsAt: '2028-11-10T20:00:00.000Z',
    })).body.event;
    expect((await dahiraB.chef.agent.put('/api/v1/dahira/logo').set('Content-Type', 'image/png').send(png)).status).toBe(200);
    expect((await dahiraB.chef.agent.put(`/api/v1/members/${dahiraB.member1.memberId}/photo`).set('Content-Type', 'image/png').send(png)).status).toBe(200);

    const colA = (await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte A', targetAmount: 10000, scope: 'all_active',
    })).body.collection;

    const crossAttempts = [
      await dahiraA.chef.agent.get(`/api/v1/events/${evB.id}`),
      await dahiraA.chef.agent.patch(`/api/v1/events/${evB.id}`).send({ title: 'Hack' }),
      await dahiraA.chef.agent.post(`/api/v1/events/${evB.id}/cancel`).send({ reason: 'Hack' }),
      await dahiraA.chef.agent.get(`/api/v1/events/${evB.id}/participants`),
      await dahiraA.chef.agent.put(`/api/v1/events/${evB.id}/participants`).send({ mode: 'all_active' }),
      await dahiraA.chef.agent.put(`/api/v1/events/${evB.id}/attendance`).send({ entries: [{ memberId: dahiraA.member1.memberId, status: 'present' }] }),
      await dahiraA.member1.agent.put(`/api/v1/events/${evB.id}/rsvp`).send({ status: 'going' }),
      await dahiraA.treasurer.agent.patch(`/api/v1/collections/${colA.id}/event`).send({ eventId: evB.id }),
      await dahiraA.chef.agent.get(`/api/v1/members/${dahiraB.member1.memberId}/photo`),
      await dahiraA.chef.agent.put(`/api/v1/members/${dahiraB.member1.memberId}/photo`).set('Content-Type', 'image/png').send(png),
      await dahiraA.chef.agent.delete(`/api/v1/members/${dahiraB.member1.memberId}/photo`),
      // Dahira A has no logo even though Dahira B does -> 404
      await dahiraA.chef.agent.get('/api/v1/dahira/logo'),
    ];
    for (const res of crossAttempts) {
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    }
  });

  it('L4-11, RM-16, RM-18: blocks super admin (403 FORBIDDEN) and suspended dahira (403 DAHIRA_SUSPENDED) on all Lot 4 routes', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'L4Susp',
      phonePrefix: '7776000',
      ip: '198.51.100.76',
    });
    const ev = (await dahira.chef.agent.post('/api/v1/events').send({
      title: 'Événement Susp', type: 'reunion', startsAt: '2028-12-01T18:00:00.000Z',
    })).body.event;

    await initializeSuperAdmin(ctx.prisma, {
      SUPER_ADMIN_PHONE: '+221779999977',
      SUPER_ADMIN_INITIAL_PASSWORD: 'InitSuperLot4!',
      SUPER_ADMIN_FULL_NAME: 'Super Admin Lot4',
    } as NodeJS.ProcessEnv);

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/v1/super-admin/auth/sessions').send({
      phone: '+221779999977', password: 'InitSuperLot4!',
    });
    await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
      currentPassword: 'InitSuperLot4!', newPassword: 'StrongSuperLot4!',
    });

    const adminChecks = [
      await adminAgent.get('/api/v1/events'),
      await adminAgent.get('/api/v1/events/me'),
      await adminAgent.get(`/api/v1/events/${ev.id}`),
      await adminAgent.get('/api/v1/dashboard'),
      await adminAgent.get('/api/v1/dahira/settings'),
      await adminAgent.get('/api/v1/dahira/logo'),
      await adminAgent.get('/api/v1/dahira/export'),
      await adminAgent.get(`/api/v1/members/${dahira.member1.memberId}/photo`),
      await adminAgent.get('/api/v1/activity-logs'),
    ];
    for (const res of adminChecks) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    // Suspend dahira -> 403 DAHIRA_SUSPENDED across all Lot 4 routes
    expect((await adminAgent.patch(`/api/v1/super-admin/dahiras/${dahira.dahiraId}/status`).send({
      status: 'suspended',
    })).status).toBe(200);

    const suspendedChecks = [
      await dahira.chef.agent.get('/api/v1/events'),
      await dahira.member1.agent.get('/api/v1/events/me'),
      await dahira.member1.agent.put(`/api/v1/events/${ev.id}/rsvp`).send({ status: 'going' }),
      await dahira.chef.agent.get('/api/v1/dashboard'),
      await dahira.chef.agent.get('/api/v1/dahira/settings'),
      await dahira.chef.agent.get('/api/v1/dahira/logo'),
      await dahira.chef.agent.get('/api/v1/dahira/export'),
      await dahira.chef.agent.get(`/api/v1/members/${dahira.member1.memberId}/photo`),
      await dahira.chef.agent.get('/api/v1/activity-logs'),
    ];
    for (const res of suspendedChecks) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('DAHIRA_SUSPENDED');
    }
  });
});
