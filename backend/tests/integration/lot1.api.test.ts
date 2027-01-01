import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/infrastructure/config.js';
import { createPrismaClient } from '../../src/infrastructure/prisma.js';
import { initializeSuperAdmin } from '../../src/scripts/init-super-admin.js';

const testDbUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

describe.skipIf(!testDbUrl)('Integration PostgreSQL — Lot 1 API (RM-01..RM-06, RM-14..RM-19)', () => {
  const prisma = createPrismaClient(testDbUrl);
  const config = {
    ...loadConfig(),
    cookieSecure: false,
  };
  let app: Express;

  async function resetDatabase() {
    await prisma.$transaction([
      prisma.activityLog.deleteMany(),
      prisma.eventParticipant.deleteMany(),
      prisma.collectionPayment.deleteMany(),
      prisma.collectionParticipant.deleteMany(),
      prisma.collection.deleteMany(),
      prisma.event.deleteMany(),
      prisma.diayanteDonation.deleteMany(),
      prisma.diayanteCampaign.deleteMany(),
      prisma.sassPaymentAllocation.deleteMany(),
      prisma.sassPayment.deleteMany(),
      prisma.sassExemption.deleteMany(),
      prisma.cashEntry.deleteMany(),
      prisma.sassMonthlyRate.deleteMany(),
      prisma.sassConfig.deleteMany(),
      prisma.roleAssignment.deleteMany(),
      prisma.rolePermission.deleteMany(),
      prisma.role.deleteMany(),
      prisma.dahiraStatusEvent.deleteMany(),
      prisma.session.deleteMany(),
      prisma.member.deleteMany(),
      prisma.account.deleteMany(),
      prisma.dahira.deleteMany(),
      prisma.registrationRateRecord.deleteMany(),
      prisma.loginAttempt.deleteMany(),
      prisma.loginBlock.deleteMany(),
    ]);
  }

  beforeAll(async () => {
    await prisma.$connect();
    app = createApp(prisma, config);
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  async function registerAndAgent(opts: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password?: string;
    ip?: string;
  }) {
    const agent = request.agent(app);
    const req = agent.post('/api/v1/auth/registrations');
    if (opts.ip) {
      req.set('X-Forwarded-For', opts.ip);
    }
    const res = await req.send({
      name: opts.name,
      city: opts.city,
      fullName: opts.fullName,
      phone: opts.phone,
      password: opts.password ?? 'Secret2026!',
    });
    return { agent, res };
  }

  it('RM-06 & L1-01: registers an active dahira with Dieuwrigne member, opens session, enforces global unique phone (409) and never exposes password_hash', async () => {
    const { agent, res } = await registerAndAgent({
      name: 'Dahira Touba Darou Salam',
      city: 'Dakar',
      fullName: 'Modou Diop',
      phone: '77 100 00 01',
    });

    expect(res.status).toBe(201);
    expect(res.body.dahira.status).toBe('active');
    expect(res.body.member.memberNumber).toBe('DH-001');
    expect(res.body.member.joinedAt).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('password_hash');

    // Auto-opened session allows GET /members/me immediately
    const meRes = await agent.get('/api/v1/members/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.member.fullName).toBe('Modou Diop');
    expect(meRes.body.member.memberNumber).toBe('DH-001');

    // Duplicate phone in another dahira -> 409 (RM-06)
    const dup = await registerAndAgent({
      name: 'Autre Dahira',
      city: 'Thiès',
      fullName: 'Autre Dieuwrigne',
      phone: '771000001',
    });
    expect(dup.res.status).toBe(409);
    expect(dup.res.body.code).toBe('PHONE_ALREADY_EXISTS');
  });

  it('RM-19: allows 5 registrations per IP in 60 minutes, rejects 6th with 429 + Retry-After, allows again after window slides', async () => {
    const ip = '203.0.113.10';
    for (let i = 1; i <= 5; i++) {
      const { res } = await registerAndAgent({
        name: `Dahira ${i}`,
        city: 'Dakar',
        fullName: `Chef ${i}`,
        phone: `77100010${i}`,
        ip,
      });
      expect(res.status).toBe(201);
    }

    const sixth = await registerAndAgent({
      name: 'Dahira 6',
      city: 'Dakar',
      fullName: 'Chef 6',
      phone: '771000106',
      ip,
    });
    expect(sixth.res.status).toBe(429);
    expect(Number(sixth.res.headers['retry-after'])).toBeGreaterThan(0);

    // Move oldest registration record 61 minutes into the past
    const oldest = await prisma.registrationRateRecord.findFirst({
      where: { ipKey: ip },
      orderBy: { createdAt: 'asc' },
    });
    await prisma.registrationRateRecord.update({
      where: { id: oldest!.id },
      data: { createdAt: new Date(Date.now() - 61 * 60 * 1000) },
    });

    const seventh = await registerAndAgent({
      name: 'Dahira 7',
      city: 'Dakar',
      fullName: 'Chef 7',
      phone: '771000107',
      ip,
    });
    expect(seventh.res.status).toBe(201);
  });

  it('RM-01, RM-02, RM-03, L1-04 & US-14: temporary password no-store, mandatory change (403 PASSWORD_CHANGE_REQUIRED), voluntary change, reset closes sessions, and login lockout (429 Retry-After)', async () => {
    const { agent: dieuwrigne } = await registerAndAgent({
      name: 'Dahira Alpha',
      city: 'Dakar',
      fullName: 'Modou Diop',
      phone: '772000001',
    });

    // Create member -> 201 + Cache-Control: no-store + temporaryPassword once
    const createRes = await dieuwrigne.post('/api/v1/members').send({
      fullName: 'Aminata Ndiaye',
      phone: '772000002',
    });
    expect(createRes.status).toBe(201);
    expect(createRes.headers['cache-control']).toContain('no-store');
    expect(typeof createRes.body.temporaryPassword).toBe('string');
    expect(createRes.body.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect(createRes.body.member.memberNumber).toBe('DH-002');
    const tempPwd = createRes.body.temporaryPassword as string;
    const memberId = createRes.body.member.id as string;

    // Member cannot reread temporary password
    const reread = await dieuwrigne.get(`/api/v1/members/${memberId}`);
    expect(reread.status).toBe(200);
    expect(JSON.stringify(reread.body)).not.toContain(tempPwd);

    // Member logs in with temporary password
    const memberAgent = request.agent(app);
    const loginRes = await memberAgent.post('/api/v1/auth/sessions').send({
      phone: '772000002',
      password: tempPwd,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.account.mustChangePassword).toBe(true);

    // RM-03: blocked on other endpoints until password changed -> 403 PASSWORD_CHANGE_REQUIRED
    const blockedMe = await memberAgent.get('/api/v1/members/me');
    expect(blockedMe.status).toBe(403);
    expect(blockedMe.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Mandatory password change -> 204
    const change1 = await memberAgent.post('/api/v1/auth/password/change').send({
      currentPassword: tempPwd,
      newPassword: 'NewPassword2026!',
    });
    expect(change1.status).toBe(204);

    // Now access works -> 200
    const okMe = await memberAgent.get('/api/v1/members/me');
    expect(okMe.status).toBe(200);

    // US-14: Voluntary password change with wrong current password -> 401
    const badChange = await memberAgent.post('/api/v1/auth/password/change').send({
      currentPassword: 'WrongCurrentPassword!',
      newPassword: 'AnotherPassword2026!',
    });
    expect(badChange.status).toBe(401);

    // US-14: Voluntary password change with invalid new password -> 400
    const weakChange = await memberAgent.post('/api/v1/auth/password/change').send({
      currentPassword: 'NewPassword2026!',
      newPassword: '123',
    });
    expect(weakChange.status).toBe(400);

    // US-14: Valid voluntary password change -> 204
    const goodChange = await memberAgent.post('/api/v1/auth/password/change').send({
      currentPassword: 'NewPassword2026!',
      newPassword: 'Voluntary2026!',
    });
    expect(goodChange.status).toBe(204);

    // Password reset by Dieuwrigne closes existing member sessions
    const resetRes = await dieuwrigne.post(`/api/v1/members/${memberId}/password-reset`);
    expect(resetRes.status).toBe(200);
    expect(resetRes.headers['cache-control']).toContain('no-store');
    expect(typeof resetRes.body.temporaryPassword).toBe('string');

    const revokedSessionRes = await memberAgent.get('/api/v1/members/me');
    expect(revokedSessionRes.status).toBe(401);

    // RM-02: 5 failed login attempts -> 5th returns 401, 6th returns 429 with Retry-After
    for (let i = 1; i <= 5; i++) {
      const failRes = await request(app).post('/api/v1/auth/sessions').send({
        phone: '772000002',
        password: 'BadPassword!',
      });
      expect(failRes.status).toBe(401);
    }
    const lockedRes = await request(app).post('/api/v1/auth/sessions').send({
      phone: '772000002',
      password: resetRes.body.temporaryPassword,
    });
    expect(lockedRes.status).toBe(429);
    expect(Number(lockedRes.headers['retry-after'])).toBeGreaterThan(0);

    // After 15 min block expires, login succeeds -> 200
    await prisma.loginBlock.update({
      where: { phone: '772000002' },
      data: { blockedUntil: new Date(Date.now() - 1000) },
    });
    const unlockedRes = await request(app).post('/api/v1/auth/sessions').send({
      phone: '772000002',
      password: resetRes.body.temporaryPassword,
    });
    expect(unlockedRes.status).toBe(200);
  });

  it('RM-04, RM-05, RM-14 & L1-06: roles matrix, custom 4-permission catalog, immediate revocation, Adjoint cannot reset password, member disable/reactivate, Dieuwrigne non-disableable (409)', async () => {
    const { agent: dieuwrigne, res: regRes } = await registerAndAgent({
      name: 'Dahira Beta',
      city: 'Touba',
      fullName: 'Cheikh Diop',
      phone: '773000001',
    });
    const dieuwrigneMemberId = regRes.body.member.id as string;

    // Unauthenticated -> 401 (never 403)
    const unauth = await request(app).get('/api/v1/members');
    expect(unauth.status).toBe(401);

    // Cannot disable Dieuwrigne -> 409 CANNOT_DISABLE_DIEUWRIGNE
    const disableChef = await dieuwrigne
      .patch(`/api/v1/members/${dieuwrigneMemberId}/status`)
      .send({ status: 'disabled' });
    expect(disableChef.status).toBe(409);
    expect(disableChef.body.code).toBe('CANNOT_DISABLE_DIEUWRIGNE');

    // Create two members
    const m1Create = await dieuwrigne.post('/api/v1/members').send({
      fullName: 'Adjoint User',
      phone: '773000002',
    });
    const m2Create = await dieuwrigne.post('/api/v1/members').send({
      fullName: 'Simple Membre',
      phone: '773000003',
    });
    const m1Id = m1Create.body.member.id as string;
    const m2Id = m2Create.body.member.id as string;

    // Log in m1 and change temp password
    const m1Agent = request.agent(app);
    await m1Agent.post('/api/v1/auth/sessions').send({
      phone: '773000002',
      password: m1Create.body.temporaryPassword,
    });
    await m1Agent.post('/api/v1/auth/password/change').send({
      currentPassword: m1Create.body.temporaryPassword,
      newPassword: 'MemberPass2026!',
    });

    // RM-05: Simple member cannot view another member's profile -> 403 FORBIDDEN
    const otherProfile = await m1Agent.get(`/api/v1/members/${m2Id}`);
    expect(otherProfile.status).toBe(403);
    expect(otherProfile.body.code).toBe('FORBIDDEN');

    // Check 4 fixed permissions catalog
    const permsRes = await dieuwrigne.get('/api/v1/roles/permissions');
    expect(permsRes.status).toBe(200);
    expect(permsRes.body.permissions.map((p: { id: string }) => p.id)).toEqual([
      'members:manage',
      'finances:manage',
      'events:manage',
      'lessons:manage',
    ]);

    // Custom role with reserved permission -> 400
    const badRole = await dieuwrigne.post('/api/v1/roles').send({
      name: 'SuperRole',
      permissions: ['roles:manage'],
    });
    expect(badRole.status).toBe(400);

    // Custom role with valid fixed permissions -> 201
    const customRole = await dieuwrigne.post('/api/v1/roles').send({
      name: 'Délégué Terrain',
      permissions: ['members:manage', 'events:manage'],
    });
    expect(customRole.status).toBe(201);

    // Assign Adjoint system role to m1 -> 204
    const rolesRes = await dieuwrigne.get('/api/v1/roles');
    const adjointRole = rolesRes.body.roles.find((r: { code: string }) => r.code === 'adjoint');
    const assignRes = await dieuwrigne.put(`/api/v1/roles/${adjointRole.id}/members/${m1Id}`);
    expect(assignRes.status).toBe(204);

    // Now m1 can read m2's profile -> 200
    expect((await m1Agent.get(`/api/v1/members/${m2Id}`)).status).toBe(200);

    // Adjoint cannot manage roles (RM-14) or reset member password (L1-04) -> 403
    expect(
      (await m1Agent.put(`/api/v1/roles/${adjointRole.id}/members/${m2Id}`)).status,
    ).toBe(403);
    expect(
      (await m1Agent.post(`/api/v1/members/${m2Id}/password-reset`)).status,
    ).toBe(403);

    // Immediate revocation of role -> next request fails with 403
    const revokeRes = await dieuwrigne.delete(`/api/v1/roles/${adjointRole.id}/members/${m1Id}`);
    expect(revokeRes.status).toBe(204);
    expect((await m1Agent.get(`/api/v1/members/${m2Id}`)).status).toBe(403);

    // Disable then reactivate m1 (L1-06)
    const disableRes = await dieuwrigne
      .patch(`/api/v1/members/${m1Id}/status`)
      .send({ status: 'disabled' });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.member.status).toBe('disabled');
    expect((await m1Agent.get('/api/v1/members/me')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/auth/sessions')
          .send({ phone: '773000002', password: 'MemberPass2026!' })
      ).status,
    ).toBe(401);

    const reactivateRes = await dieuwrigne
      .patch(`/api/v1/members/${m1Id}/status`)
      .send({ status: 'active' });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.member.status).toBe('active');
    expect(
      (
        await request(app)
          .post('/api/v1/auth/sessions')
          .send({ phone: '773000002', password: 'MemberPass2026!' })
      ).status,
    ).toBe(200);
  });

  it('RM-15: strict cross-dahira isolation returns 404 on ALL 6 protected member and role endpoints', async () => {
    const { agent: agentA } = await registerAndAgent({
      name: 'Dahira A',
      city: 'Dakar',
      fullName: 'Chef A',
      phone: '774000001',
    });
    const { agent: agentB } = await registerAndAgent({
      name: 'Dahira B',
      city: 'Thiès',
      fullName: 'Chef B',
      phone: '774000002',
    });

    const memberBRes = await agentB.post('/api/v1/members').send({
      fullName: 'Membre Secret B',
      phone: '774000003',
    });
    const memberBId = memberBRes.body.member.id as string;

    const rolesARes = await agentA.get('/api/v1/roles');
    const roleAId = rolesARes.body.roles[0].id as string;

    const r1 = await agentA.get(`/api/v1/members/${memberBId}`);
    expect(r1.status).toBe(404);
    expect(JSON.stringify(r1.body)).not.toContain('Membre Secret B');

    const r2 = await agentA
      .patch(`/api/v1/members/${memberBId}`)
      .send({ fullName: 'Hacked' });
    expect(r2.status).toBe(404);

    const r3 = await agentA
      .patch(`/api/v1/members/${memberBId}/status`)
      .send({ status: 'disabled' });
    expect(r3.status).toBe(404);

    const r4 = await agentA.post(`/api/v1/members/${memberBId}/password-reset`);
    expect(r4.status).toBe(404);
    expect(r4.body.temporaryPassword).toBeUndefined();

    const r5 = await agentA.put(`/api/v1/roles/${roleAId}/members/${memberBId}`);
    expect(r5.status).toBe(404);

    const r6 = await agentA.delete(`/api/v1/roles/${roleAId}/members/${memberBId}`);
    expect(r6.status).toBe(404);
  });

  it('RM-16, RM-17, RM-18 & super-admin-init: super admin init once, mandatory change, profile/logout, suspend/reactivate with DB history, priority 429->401->403, and 403 on business routes', async () => {
    // Super admin init script succeeds once and fails on second run
    const env = {
      SUPER_ADMIN_PHONE: '+221779999999',
      SUPER_ADMIN_INITIAL_PASSWORD: 'InitSuperPass2026!',
      SUPER_ADMIN_FULL_NAME: 'Admin Plateforme',
    } as NodeJS.ProcessEnv;

    const init1 = await initializeSuperAdmin(prisma, env);
    expect(init1.phone).toBe('+221779999999');
    await expect(initializeSuperAdmin(prisma, env)).rejects.toThrow();

    // Register a dahira + 1 member (1 disabled)
    const { agent: dieuwrigne, res: regRes } = await registerAndAgent({
      name: 'Dahira Gamma',
      city: 'Saint-Louis',
      fullName: 'Serigne Fall',
      phone: '775000001',
    });
    const dahiraId = regRes.body.dahira.id as string;
    const mRes = await dieuwrigne.post('/api/v1/members').send({
      fullName: 'Membre Gamma',
      phone: '775000002',
    });
    const memberId = mRes.body.member.id as string;
    await dieuwrigne.patch(`/api/v1/members/${memberId}/status`).send({ status: 'disabled' });

    // Dieuwrigne cannot suspend own dahira -> 403 FORBIDDEN (RM-17)
    const chefSuspend = await dieuwrigne
      .patch(`/api/v1/super-admin/dahiras/${dahiraId}/status`)
      .send({ status: 'suspended' });
    expect(chefSuspend.status).toBe(403);
    expect(chefSuspend.body.code).toBe('FORBIDDEN');

    // Super admin logs in -> must change password first
    const adminAgent = request.agent(app);
    const adminLogin = await adminAgent.post('/api/v1/super-admin/auth/sessions').send({
      phone: '+221779999999',
      password: 'InitSuperPass2026!',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.account.mustChangePassword).toBe(true);

    const beforeChange = await adminAgent.get('/api/v1/super-admin/dahiras');
    expect(beforeChange.status).toBe(403);
    expect(beforeChange.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const beforeMe = await adminAgent.get('/api/v1/super-admin/auth/me');
    expect(beforeMe.status).toBe(403);
    expect(beforeMe.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change super admin password -> 204
    const adminChange = await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
      currentPassword: 'InitSuperPass2026!',
      newPassword: 'StrongSuperPass2026!',
    });
    expect(adminChange.status).toBe(204);

    // Super admin profile -> 200
    const adminMe = await adminAgent.get('/api/v1/super-admin/auth/me');
    expect(adminMe.status).toBe(200);
    expect(adminMe.body.account.phone).toBe('+221779999999');

    // Super admin lists dahiras -> exact allowed fields, Dieuwrigne counted in activeMemberCount
    const listRes = await adminAgent.get('/api/v1/super-admin/dahiras');
    expect(listRes.status).toBe(200);
    expect(listRes.body.dahiras).toHaveLength(1);
    expect(listRes.body.dahiras[0]).toMatchObject({
      dahiraId,
      name: 'Dahira Gamma',
      city: 'Saint-Louis',
      status: 'active',
      dieuwrigneName: 'Serigne Fall',
      dieuwrignePhone: '775000001',
      activeMemberCount: 1,
      disabledMemberCount: 1,
    });
    expect(JSON.stringify(listRes.body)).not.toContain('Membre Gamma');

    // RM-18: Super admin calling business route -> 403 FORBIDDEN (NOT 401)
    const adminBiz = await adminAgent.get(`/api/v1/members/${memberId}`);
    expect(adminBiz.status).toBe(403);
    expect(adminBiz.body.code).toBe('FORBIDDEN');
    expect(JSON.stringify(adminBiz.body)).not.toContain('Membre Gamma');

    // RM-17: Suspend dahira -> 200 + DahiraStatusEvent recorded in DB
    const suspendRes = await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahiraId}/status`)
      .send({ status: 'suspended' });
    expect(suspendRes.status).toBe(200);

    // RM-16: Open session blocked with 403 DAHIRA_SUSPENDED
    const openBlocked = await dieuwrigne.get('/api/v1/members');
    expect(openBlocked.status).toBe(403);
    expect(openBlocked.body.code).toBe('DAHIRA_SUSPENDED');

    // RM-16: Login with valid credentials on suspended dahira -> 403 DAHIRA_SUSPENDED
    const loginSuspended = await request(app).post('/api/v1/auth/sessions').send({
      phone: '775000001',
      password: 'Secret2026!',
    });
    expect(loginSuspended.status).toBe(403);
    expect(loginSuspended.body.code).toBe('DAHIRA_SUSPENDED');

    // Priority 429 -> 401 -> 403: wrong password on suspended dahira -> 401 (NOT 403)
    const wrongPwdSuspended = await request(app).post('/api/v1/auth/sessions').send({
      phone: '775000001',
      password: 'WrongPassword!',
    });
    expect(wrongPwdSuspended.status).toBe(401);

    // Logout remains allowed when dahira is suspended -> 204
    const logoutSuspended = await dieuwrigne.delete('/api/v1/auth/sessions/current');
    expect(logoutSuspended.status).toBe(204);

    // Reactivate dahira -> 200 + 2 events recorded in DahiraStatusEvent
    const reactivateRes = await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahiraId}/status`)
      .send({ status: 'active' });
    expect(reactivateRes.status).toBe(200);

    const events = await prisma.dahiraStatusEvent.findMany({
      where: { dahiraId },
      orderBy: { createdAt: 'asc' },
    });
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      previousStatus: 'active',
      newStatus: 'suspended',
      actorAccountId: init1.accountId,
    });
    expect(events[1]).toMatchObject({
      previousStatus: 'suspended',
      newStatus: 'active',
      actorAccountId: init1.accountId,
    });

    // Super admin logout -> 204, then GET /super-admin/auth/me -> 401
    const adminLogout = await adminAgent.delete('/api/v1/super-admin/auth/sessions/current');
    expect(adminLogout.status).toBe(204);
    expect((await adminAgent.get('/api/v1/super-admin/auth/me')).status).toBe(401);
  });

  it('Security hardening: delegate cannot edit Dieuwrigne (403), password reuse rejected (400) & 401->400 order, concurrent RM-19 anti-TOCTOU, CSRF guard, malformed JSON 400, simple member 403, idempotent super-admin status', async () => {
    // 1. Register Dahira A + delegate with members:manage + simple member
    const { agent: chefA, res: regA } = await registerAndAgent({
      name: 'Dahira Hardening A',
      city: 'Dakar',
      fullName: 'Chef A',
      phone: '778000001',
    });
    const chefAMemberId = regA.body.member.id as string;
    const dahiraAId = regA.body.dahira.id as string;

    const delCreate = await chefA.post('/api/v1/members').send({
      fullName: 'Délégué A',
      phone: '778000002',
    });
    const delId = delCreate.body.member.id as string;
    const delTempPwd = delCreate.body.temporaryPassword as string;

    const simpleCreate = await chefA.post('/api/v1/members').send({
      fullName: 'Simple A',
      phone: '778000003',
    });
    const simpleId = simpleCreate.body.member.id as string;
    const simpleTempPwd = simpleCreate.body.temporaryPassword as string;

    // Assign Adjoint role to delegate
    const rolesRes = await chefA.get('/api/v1/roles');
    const adjointRole = rolesRes.body.roles.find((r: { code: string }) => r.code === 'adjoint');
    await chefA.put(`/api/v1/roles/${adjointRole.id}/members/${delId}`);

    // Log in delegate -> test RM-03 password reuse rejection & 401->400 order
    const delAgent = request.agent(app);
    await delAgent.post('/api/v1/auth/sessions').send({
      phone: '778000002',
      password: delTempPwd,
    });

    // Wrong currentPassword + weak newPassword -> 401 FIRST (401 -> 400)
    const wrongThenWeak = await delAgent.post('/api/v1/auth/password/change').send({
      currentPassword: 'WrongPassword!',
      newPassword: '123',
    });
    expect(wrongThenWeak.status).toBe(401);

    // Reusing exact temporary password -> 400 VALIDATION_ERROR
    const reuseMandatory = await delAgent.post('/api/v1/auth/password/change').send({
      currentPassword: delTempPwd,
      newPassword: delTempPwd,
    });
    expect(reuseMandatory.status).toBe(400);
    expect(reuseMandatory.body.code).toBe('VALIDATION_ERROR');

    // Change to a distinct password -> 204
    const okMandatory = await delAgent.post('/api/v1/auth/password/change').send({
      currentPassword: delTempPwd,
      newPassword: 'DelegatePass2026!',
    });
    expect(okMandatory.status).toBe(204);

    // Voluntary password reuse -> 400 VALIDATION_ERROR
    const reuseVoluntary = await delAgent.post('/api/v1/auth/password/change').send({
      currentPassword: 'DelegatePass2026!',
      newPassword: 'DelegatePass2026!',
    });
    expect(reuseVoluntary.status).toBe(400);
    expect(reuseVoluntary.body.code).toBe('VALIDATION_ERROR');

    // Majeur 1 (RM-04): Delegate with members:manage CANNOT edit Dieuwrigne's profile -> 403 FORBIDDEN
    const editChefByDelegate = await delAgent
      .patch(`/api/v1/members/${chefAMemberId}`)
      .send({ fullName: 'Hijacked Chef' });
    expect(editChefByDelegate.status).toBe(403);
    expect(editChefByDelegate.body.code).toBe('FORBIDDEN');

    // Delegate CAN still edit a normal member -> 200
    const editSimpleByDelegate = await delAgent
      .patch(`/api/v1/members/${simpleId}`)
      .send({ fullName: 'Simple A Modifié' });
    expect(editSimpleByDelegate.status).toBe(200);

    // Dieuwrigne CAN still edit own profile -> 200
    const editChefBySelf = await chefA
      .patch(`/api/v1/members/${chefAMemberId}`)
      .send({ fullName: 'Chef A Modifié' });
    expect(editChefBySelf.status).toBe(200);

    // Simple member calling GET /members/<otherDahiraId> -> 403 FORBIDDEN (not 404)
    const { res: regB } = await registerAndAgent({
      name: 'Dahira Hardening B',
      city: 'Thiès',
      fullName: 'Chef B',
      phone: '778000010',
    });
    const chefBMemberId = regB.body.member.id as string;

    const simpleAgent = request.agent(app);
    await simpleAgent.post('/api/v1/auth/sessions').send({
      phone: '778000003',
      password: simpleTempPwd,
    });
    await simpleAgent.post('/api/v1/auth/password/change').send({
      currentPassword: simpleTempPwd,
      newPassword: 'SimplePass2026!',
    });
    const simpleOtherDahira = await simpleAgent.get(`/api/v1/members/${chefBMemberId}`);
    expect(simpleOtherDahira.status).toBe(403);
    expect(simpleOtherDahira.body.code).toBe('FORBIDDEN');

    // Majeur 4: CSRF Origin/Referer check on mutating routes
    const badOriginRes = await chefA
      .patch(`/api/v1/members/${simpleId}`)
      .set('Origin', 'https://evil.example')
      .send({ fullName: 'CSRF Attempt' });
    expect(badOriginRes.status).toBe(403);
    expect(badOriginRes.body.code).toBe('FORBIDDEN');

    const badRefererRes = await chefA
      .patch(`/api/v1/members/${simpleId}`)
      .set('Referer', 'https://evil.example/attack')
      .send({ fullName: 'CSRF Referer Attempt' });
    expect(badRefererRes.status).toBe(403);
    expect(badRefererRes.body.code).toBe('FORBIDDEN');

    const goodOriginRes = await chefA
      .patch(`/api/v1/members/${simpleId}`)
      .set('Origin', config.frontendOrigin)
      .send({ fullName: 'Legit Origin Update' });
    expect(goodOriginRes.status).toBe(200);

    // Mineur: Malformed JSON returns 400 VALIDATION_ERROR (not 500)
    const malformedJsonRes = await chefA
      .post('/api/v1/members')
      .set('Content-Type', 'application/json')
      .send('{"fullName": "Broken"');
    expect(malformedJsonRes.status).toBe(400);
    expect(malformedJsonRes.body.code).toBe('VALIDATION_ERROR');

    // Mineur: Idempotent super-admin status change does not create duplicate DahiraStatusEvent
    const initAdmin = await initializeSuperAdmin(prisma, {
      SUPER_ADMIN_PHONE: '+221779999998',
      SUPER_ADMIN_INITIAL_PASSWORD: 'InitSuperPass2026!',
      SUPER_ADMIN_FULL_NAME: 'Super Admin Test',
    } as NodeJS.ProcessEnv);
    const adminAgent = request.agent(app);
    await adminAgent.post('/api/v1/super-admin/auth/sessions').send({
      phone: '+221779999998',
      password: 'InitSuperPass2026!',
    });
    // Super admin also cannot reuse initial password -> 400
    const adminReuse = await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
      currentPassword: 'InitSuperPass2026!',
      newPassword: 'InitSuperPass2026!',
    });
    expect(adminReuse.status).toBe(400);
    await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
      currentPassword: 'InitSuperPass2026!',
      newPassword: 'StrongSuperPass2026!',
    });

    // Setting active -> active creates 0 events
    const sameActive = await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahiraAId}/status`)
      .send({ status: 'active' });
    expect(sameActive.status).toBe(200);
    expect(await prisma.dahiraStatusEvent.count({ where: { dahiraId: dahiraAId } })).toBe(0);

    // Setting active -> suspended creates 1 event, repeating suspended -> suspended stays 1 event
    await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahiraAId}/status`)
      .send({ status: 'suspended' });
    await adminAgent
      .patch(`/api/v1/super-admin/dahiras/${dahiraAId}/status`)
      .send({ status: 'suspended' });
    const eventsAfterRepeat = await prisma.dahiraStatusEvent.findMany({
      where: { dahiraId: dahiraAId },
    });
    expect(eventsAfterRepeat).toHaveLength(1);
    expect(eventsAfterRepeat[0]?.actorAccountId).toBe(initAdmin.accountId);

    // Majeur 3 (RM-19 anti-TOCTOU): 7 concurrent registrations from same IP -> strictly 5 x 201 and 2 x 429
    const burstIp = '198.51.100.77';
    const burstResults = await Promise.all(
      Array.from({ length: 7 }, (_, idx) =>
        registerAndAgent({
          name: `Burst Dahira ${idx + 1}`,
          city: 'Dakar',
          fullName: `Burst Chef ${idx + 1}`,
          phone: `77890000${idx + 1}`,
          ip: burstIp,
        }),
      ),
    );
    const statuses = burstResults.map((r) => r.res.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(2);
  });
});
