import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { initializeSuperAdmin } from '../../src/scripts/init-super-admin.js';
import {
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 3 Matrice Isolation & RBAC (RM-03/04/05/15/16/18)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => {
    await ctx.init();
  });

  beforeEach(async () => {
    await ctx.reset();
  });

  afterAll(async () => {
    await ctx.teardown();
  });

  it('L3-14, RM-03, RM-04: rejects unauthenticated calls (401) and enforces PASSWORD_CHANGE_REQUIRED before allowing Lot 3 access', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'AuthA',
      phonePrefix: '7747000',
      ip: '198.51.100.47',
    });

    // Unauthenticated -> 401 UNAUTHORIZED on all Lot 3 routes
    const unauthPaths = [
      '/api/v1/collections',
      '/api/v1/collections/me',
      '/api/v1/diayante/campaigns',
      '/api/v1/diayante/me',
      '/api/v1/cash/reports/monthly',
      '/api/v1/cash/reports/monthly/export',
      '/api/v1/members/me/card',
      `/api/v1/members/${dahira.member1.memberId}/card`,
    ];
    for (const path of unauthPaths) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    }

    // RM-03: member logged in with temporary password blocked with 403 PASSWORD_CHANGE_REQUIRED
    const created = await dahira.chef.agent.post('/api/v1/members').send({
      fullName: 'Nouveau Temp',
      phone: '774700099',
    });
    expect(created.status).toBe(201);
    const tempPassword = created.body.temporaryPassword as string;

    const tempAgent = request.agent(app);
    const loginRes = await tempAgent.post('/api/v1/auth/sessions').send({
      phone: '774700099',
      password: tempPassword,
    });
    expect(loginRes.status).toBe(200);

    const blockedChecks = [
      await tempAgent.get('/api/v1/collections/me'),
      await tempAgent.get('/api/v1/diayante/me'),
      await tempAgent.post('/api/v1/diayante/declarations').send({ amount: 2000, causeLabel: 'Test' }),
      await tempAgent.get('/api/v1/cash/reports/monthly'),
      await tempAgent.get('/api/v1/cash/reports/monthly/export'),
      await tempAgent.get('/api/v1/members/me/card'),
    ];
    for (const res of blockedChecks) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }

    // After changing password (204) -> member accesses own Lot 3 routes (200)
    const chg = await tempAgent.post('/api/v1/auth/password/change').send({
      currentPassword: tempPassword,
      newPassword: 'ChangedPass2026!',
    });
    expect(chg.status).toBe(204);

    expect((await tempAgent.get('/api/v1/collections/me')).status).toBe(200);
    expect((await tempAgent.get('/api/v1/diayante/me')).status).toBe(200);
    expect((await tempAgent.get('/api/v1/members/me/card')).status).toBe(200);
  });

  it('L3-14, RM-04, RM-05: blocks Secretary/Member on management routes and revokes finances:manage immediately', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'RbacA',
      phonePrefix: '7748000',
      ip: '198.51.100.48',
    });

    // Secretary & simple member blocked on management routes
    for (const agent of [dahira.secretary.agent, dahira.member1.agent]) {
      expect((await agent.get('/api/v1/collections')).status).toBe(403);
      expect((await agent.post('/api/v1/collections').send({ name: 'X', targetAmount: 1000, scope: 'all_active' })).status).toBe(403);
      expect((await agent.get('/api/v1/diayante/donations')).status).toBe(403);
      expect((await agent.post('/api/v1/diayante/campaigns').send({ name: 'X' })).status).toBe(403);
      expect((await agent.get('/api/v1/cash/reports/monthly')).status).toBe(403);
      expect((await agent.get('/api/v1/cash/reports/monthly/export')).status).toBe(403);
    }

    // Grant temporary finances:manage role to member2 -> succeeds -> revoke -> immediately 403
    const roleId = await createRoleAndAssign(
      dahira.chef.agent,
      'Délégué Finances Temp',
      ['finances:manage'],
      dahira.member2.memberId,
    );

    expect((await dahira.member2.agent.get('/api/v1/collections')).status).toBe(200);
    expect((await dahira.member2.agent.get('/api/v1/diayante/donations')).status).toBe(200);
    expect((await dahira.member2.agent.get('/api/v1/cash/reports/monthly')).status).toBe(200);

    const revokeRes = await dahira.chef.agent.delete(
      `/api/v1/roles/${roleId}/members/${dahira.member2.memberId}`,
    );
    expect(revokeRes.status).toBe(204);

    for (const res of [
      await dahira.member2.agent.get('/api/v1/collections'),
      await dahira.member2.agent.get('/api/v1/diayante/donations'),
      await dahira.member2.agent.get('/api/v1/cash/reports/monthly'),
      await dahira.member2.agent.get('/api/v1/cash/reports/monthly/export'),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }
  });

  it('L3-14, RM-15: enforces strict 404 multi-dahira isolation across Collections, Diayante, coupled Cash cancel, and Member cards', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'IsoA',
      phonePrefix: '7749000',
      ip: '198.51.100.49',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'IsoB',
      phonePrefix: '7750000',
      ip: '198.51.100.50',
    });

    // Seed resources in Dahira B
    const colB = (
      await dahiraB.treasurer.agent.post('/api/v1/collections').send({
        name: 'Collecte B',
        amountPerMember: 5000,
        scope: 'all_active',
      })
    ).body.collection;
    const colPayB = (
      await dahiraB.treasurer.agent.post(`/api/v1/collections/${colB.id}/payments`).send({
        memberId: dahiraB.member1.memberId,
        amount: 5000,
        receiptReference: 'REC-ISO-COL-B',
      })
    ).body;

    const campB = (
      await dahiraB.treasurer.agent.post('/api/v1/diayante/campaigns').send({
        name: 'Campagne B',
      })
    ).body.campaign;
    const pendingB = (
      await dahiraB.member1.agent.post('/api/v1/diayante/declarations').send({
        amount: 3000,
        campaignId: campB.id,
      })
    ).body.donation;
    const directB = (
      await dahiraB.treasurer.agent.post('/api/v1/diayante/donations').send({
        memberId: dahiraB.member1.memberId,
        amount: 4000,
        campaignId: campB.id,
        receiptReference: 'REC-ISO-DIA-B',
      })
    ).body;

    // Dahira A Dieuwrigne (has ALL permissions) attempts to access/mutate Dahira B resources -> ALL 404 NOT_FOUND
    const attempts = [
      await dahiraA.chef.agent.get(`/api/v1/collections/${colB.id}`),
      await dahiraA.chef.agent.post(`/api/v1/collections/${colB.id}/payments`).send({
        memberId: dahiraA.member1.memberId,
        amount: 1000,
        receiptReference: 'REC-CROSS-1',
      }),
      await dahiraA.chef.agent.post(`/api/v1/collections/${colB.id}/close`),
      await dahiraA.chef.agent.post(`/api/v1/diayante/campaigns/${campB.id}/close`),
      await dahiraA.chef.agent.post('/api/v1/diayante/donations').send({
        memberId: dahiraB.member1.memberId,
        amount: 1000,
        causeLabel: 'Cross',
        receiptReference: 'REC-CROSS-2',
      }),
      await dahiraA.chef.agent.post(`/api/v1/diayante/donations/${pendingB.id}/confirm`).send({
        receiptReference: 'REC-CROSS-3',
      }),
      await dahiraA.chef.agent.post(`/api/v1/cash/entries/${colPayB.cashEntry.id}/cancel`).send({
        reason: 'Cross cancel col',
      }),
      await dahiraA.chef.agent.post(`/api/v1/cash/entries/${directB.cashEntry.id}/cancel`).send({
        reason: 'Cross cancel dia',
      }),
      await dahiraA.chef.agent.get(`/api/v1/members/${dahiraB.member1.memberId}/card`),
    ];

    for (const res of attempts) {
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('NOT_FOUND');
    }
  });

  it('L3-14, RM-16, RM-18: blocks super admin (403 FORBIDDEN) and suspended dahira (403 DAHIRA_SUSPENDED) on all Lot 3 routes', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'SuspA',
      phonePrefix: '7751000',
      ip: '198.51.100.51',
    });

    await initializeSuperAdmin(ctx.prisma, {
      SUPER_ADMIN_PHONE: '+221779999988',
      SUPER_ADMIN_INITIAL_PASSWORD: 'InitSuperLot3!',
      SUPER_ADMIN_FULL_NAME: 'Super Admin Lot3',
    } as NodeJS.ProcessEnv);

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/v1/super-admin/auth/sessions').send({
      phone: '+221779999988',
      password: 'InitSuperLot3!',
    });
    await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
      currentPassword: 'InitSuperLot3!',
      newPassword: 'StrongSuperLot3!',
    });

    // RM-18: super admin forbidden on all Lot 3 endpoints
    const adminChecks = [
      await adminAgent.get('/api/v1/collections'),
      await adminAgent.get('/api/v1/collections/me'),
      await adminAgent.get('/api/v1/diayante/campaigns'),
      await adminAgent.get('/api/v1/diayante/me'),
      await adminAgent.get('/api/v1/cash/reports/monthly'),
      await adminAgent.get('/api/v1/cash/reports/monthly/export'),
      await adminAgent.get('/api/v1/members/me/card'),
      await adminAgent.get(`/api/v1/members/${dahira.member1.memberId}/card`),
    ];
    for (const res of adminChecks) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    // Suspend dahira -> RM-16: all Lot 3 routes return 403 DAHIRA_SUSPENDED
    const suspendRes = await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahira.dahiraId}/status`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);

    const suspendedChecks = [
      await dahira.treasurer.agent.get('/api/v1/collections'),
      await dahira.member1.agent.get('/api/v1/collections/me'),
      await dahira.treasurer.agent.post('/api/v1/diayante/campaigns').send({ name: 'Bloqué' }),
      await dahira.member1.agent.post('/api/v1/diayante/declarations').send({ amount: 1000, causeLabel: 'Bloqué' }),
      await dahira.member1.agent.get('/api/v1/diayante/me'),
      await dahira.treasurer.agent.get('/api/v1/cash/reports/monthly'),
      await dahira.treasurer.agent.get('/api/v1/cash/reports/monthly/export'),
      await dahira.member1.agent.get('/api/v1/members/me/card'),
      await dahira.chef.agent.get(`/api/v1/members/${dahira.member1.memberId}/card`),
    ];
    for (const res of suspendedChecks) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('DAHIRA_SUSPENDED');
    }
  });
});
