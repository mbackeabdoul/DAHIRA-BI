import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase, runInitSuperAdminCli } from '../helpers/db';
import {
  expectAllApiErrors,
  expectApiError,
  loginAndChangePassword,
  loginSuperAdminAndChangePassword,
} from '../helpers/lot3-ui';
import {
  assertRm22NonDieuwrigneBlocked,
  buildFutureEventWindow,
  createCollectionApi,
  createEventApi,
  createMemberWithRole,
  fetchLot4ProtectedGets,
  getSystemRolesMap,
  uploadPngApi,
  VALID_PNG_BUFFER,
} from '../helpers/lot4-ui';
import { loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 17 — Sécurité Lot 4 : 401, RM-03, RM-22, RM-04 révocation, RM-05 photo, RM-15 404, RM-16 et RM-18', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L4-11: matrice sécurité complète Lot 4 (401, RM-03, RM-22, RM-04, RM-05, RM-15, RM-16, RM-18)', async ({
    browser,
    page,
  }) => {
    const win = buildFutureEventWindow(4);

    // 0. Non authentifié -> 401 (jamais 403) sur toutes les routes Lot 4
    const unauthCtx = await browser.newContext();
    try {
      for (const url of [
        '/api/v1/events',
        '/api/v1/events/me',
        '/api/v1/dashboard',
        '/api/v1/dahira/settings',
        '/api/v1/dahira/logo',
        '/api/v1/dahira/export',
        '/api/v1/activity-logs',
      ]) {
        expect((await unauthCtx.request.get(url)).status()).toBe(401);
      }
    } finally {
      await unauthCtx.close();
    }

    // 1. Setup Dahira A + événement + collecte + logo + photos + profils
    const regA = await registerDahiraViaUI(page, {
      name: 'Dahira Secu Lot4 A',
      city: 'Dakar',
      fullName: 'Chef Lot4 A',
      phone: '778300001',
      password: 'ChefAPassword2026!',
    });
    expect(regA.status()).toBe(201);
    const { dahira: dahiraA, member: chefA } = await regA.json();

    const roles = await getSystemRolesMap(page);
    const customEvRoleRes = await page.request.post('/api/v1/roles', {
      data: { name: 'Coord Evenements', permissions: ['events:manage'] },
    });
    expect(customEvRoleRes.status()).toBe(201);
    const customEvRoleId = (await customEvRoleRes.json()).role.id as string;

    const adjoint = await createMemberWithRole(page, { fullName: 'Adjoint Lot4', phone: '778300002', roleId: roles.adjoint });
    const treso = await createMemberWithRole(page, { fullName: 'Treso Lot4', phone: '778300003', roleId: roles.tresorier });
    const sec = await createMemberWithRole(page, { fullName: 'Secretaire Lot4', phone: '778300004', roleId: roles.secretaire });
    const simple = await createMemberWithRole(page, { fullName: 'Membre Simple Lot4', phone: '778300005' });
    const evCoord = await createMemberWithRole(page, { fullName: 'Coord Events Lot4', phone: '778300006', roleId: customEvRoleId });

    const eventA = await createEventApi(page, { title: 'Événement A', startsAt: win.isoStart, endsAt: win.isoEnd });
    const colA = await createCollectionApi(page, { name: 'Collecte A', targetAmount: 10000, scope: 'all_active' });
    await uploadPngApi(page, '/api/v1/dahira/logo');
    await uploadPngApi(page, `/api/v1/members/${chefA.id}/photo`);
    await uploadPngApi(page, `/api/v1/members/${simple.id}/photo`);

    // 2. RM-03 (403 PASSWORD_CHANGE_REQUIRED), puis RM-22 & RM-05 sur Membre simple
    const simpleCtx = await browser.newContext();
    try {
      const simplePage = await simpleCtx.newPage();
      expect((await loginDahiraViaUI(simplePage, { phone: simple.phone, password: simple.temporaryPassword })).status()).toBe(200);

      await expectAllApiErrors(
        [
          ...(await fetchLot4ProtectedGets(simplePage, eventA.id, simple.id)),
          await simplePage.request.put(`/api/v1/events/${eventA.id}/rsvp`, { data: { status: 'going' } }),
        ],
        403,
        'PASSWORD_CHANGE_REQUIRED',
      );

      await simplePage.getByLabel('Mot de passe actuel').fill(simple.temporaryPassword);
      await simplePage.getByLabel('Nouveau mot de passe (8 caractères minimum)').fill('SimplePass2026!');
      await simplePage.getByLabel('Confirmer le nouveau mot de passe').fill('SimplePass2026!');
      const chPwd = simplePage.waitForResponse((r) => r.url().includes('/api/v1/auth/password/change'));
      await simplePage.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      expect((await chPwd).status()).toBe(204);

      expect((await simplePage.request.get('/api/v1/events/me')).status()).toBe(200);
      expect((await simplePage.request.get('/api/v1/dahira/logo')).status()).toBe(200);
      expect((await simplePage.request.get(`/api/v1/members/${simple.id}/photo`)).status()).toBe(200);
      await expectApiError(await simplePage.request.get(`/api/v1/members/${chefA.id}/photo`), 403, 'FORBIDDEN');
      await assertRm22NonDieuwrigneBlocked(simplePage);
    } finally {
      await simpleCtx.close();
    }

    // 3. RM-22 : Adjoint, Trésorier et Secrétaire bloqués en 403 sur /settings, /logo (PUT/DELETE), /export, /activity-logs
    for (const [profile, newPwd] of [
      [adjoint, 'AdjointPass2026!'],
      [treso, 'TresoPass2026!'],
      [sec, 'SecretairePass2026!'],
    ] as const) {
      const ctx = await browser.newContext();
      try {
        const p = await ctx.newPage();
        await loginAndChangePassword(p, { phone: profile.phone, temporaryPassword: profile.temporaryPassword, newPassword: newPwd });
        await assertRm22NonDieuwrigneBlocked(p);
      } finally {
        await ctx.close();
      }
    }

    // 4. RM-04 : Révocation immédiate de events:manage (sans déconnexion)
    const coordCtx = await browser.newContext();
    try {
      const coordPage = await coordCtx.newPage();
      await loginAndChangePassword(coordPage, { phone: evCoord.phone, temporaryPassword: evCoord.temporaryPassword, newPassword: 'CoordPass2026!' });
      await expect(coordPage).toHaveURL(/\/dashboard$/);
      expect((await coordPage.request.get('/api/v1/dashboard')).status()).toBe(200);
      expect((await coordPage.request.get(`/api/v1/events/${eventA.id}/participants`)).status()).toBe(200);

      expect((await page.request.delete(`/api/v1/roles/${customEvRoleId}/members/${evCoord.id}`)).status()).toBe(204);

      await expectAllApiErrors(
        [
          await coordPage.request.post('/api/v1/events', { data: { title: 'Refusé', type: 'reunion', startsAt: win.isoStart } }),
          await coordPage.request.get(`/api/v1/events/${eventA.id}/participants`),
          await coordPage.request.put(`/api/v1/events/${eventA.id}/attendance`, { data: { entries: [{ memberId: chefA.id, status: 'present' }] } }),
          await coordPage.request.get('/api/v1/dashboard'),
        ],
        403,
        'FORBIDDEN',
      );
    } finally {
      await coordCtx.close();
    }

    // 5. RM-15 : Isolation multi-dahiras 404 sans fuite
    const ctxB = await browser.newContext();
    let memberBId = '';
    let eventBId = '';
    try {
      const pageB = await ctxB.newPage();
      const regB = await registerDahiraViaUI(pageB, {
        name: 'Dahira Secu Lot4 B',
        city: 'Kaolack',
        fullName: 'Chef Confidentiel B',
        phone: '778310001',
        password: 'ChefBPassword2026!',
      });
      expect(regB.status()).toBe(201);
      memberBId = (await regB.json()).member.id as string;
      eventBId = (await createEventApi(pageB, { title: 'Événement Secret B', startsAt: win.isoStart, endsAt: win.isoEnd })).id;
      await uploadPngApi(pageB, `/api/v1/members/${memberBId}/photo`);
    } finally {
      await ctxB.close();
    }

    for (const res of [
      await page.request.get(`/api/v1/events/${eventBId}`),
      await page.request.patch(`/api/v1/events/${eventBId}`, { data: { title: 'Cross' } }),
      await page.request.post(`/api/v1/events/${eventBId}/cancel`, { data: { reason: 'Cross' } }),
      await page.request.get(`/api/v1/events/${eventBId}/participants`),
      await page.request.put(`/api/v1/events/${eventA.id}/participants`, { data: { mode: 'selected', memberIds: [memberBId] } }),
      await page.request.put(`/api/v1/events/${eventBId}/rsvp`, { data: { status: 'going' } }),
      await page.request.patch(`/api/v1/collections/${colA.id}/event`, { data: { eventId: eventBId } }),
      await page.request.get(`/api/v1/members/${memberBId}/photo`),
      await page.request.put(`/api/v1/members/${memberBId}/photo`, { headers: { 'Content-Type': 'image/png' }, data: VALID_PNG_BUFFER }),
    ]) {
      expect(res.status()).toBe(404);
      const raw = await res.text();
      expect(raw).not.toContain('Chef Confidentiel B');
      expect(raw).not.toContain('Événement Secret B');
    }

    const exportAText = await (await page.request.get('/api/v1/dahira/export')).text();
    expect(exportAText).not.toContain('Chef Confidentiel B');
    expect(exportAText).not.toContain('Événement Secret B');

    // 6. RM-18 (Super admin 403 FORBIDDEN) + RM-16 (Dahira suspendue 403 DAHIRA_SUSPENDED)
    const superPhone = '+221779999996';
    const superInitPwd = 'SuperInitLot4_2026!';
    expect(runInitSuperAdminCli({
      SUPER_ADMIN_PHONE: superPhone,
      SUPER_ADMIN_INITIAL_PASSWORD: superInitPwd,
      SUPER_ADMIN_FULL_NAME: 'Super Admin Lot4',
    }).exitCode).toBe(0);

    const adminCtx = await browser.newContext();
    try {
      const adminPage = await adminCtx.newPage();
      await loginSuperAdminAndChangePassword(adminPage, {
        phone: superPhone,
        initialPassword: superInitPwd,
        newPassword: 'SuperNewLot4_2026!',
      });

      await expectAllApiErrors(await fetchLot4ProtectedGets(adminPage, eventA.id, chefA.id), 403, 'FORBIDDEN');

      expect((await adminPage.request.patch(`/api/v1/super-admin/dahiras/${dahiraA.id}/status`, {
        data: { status: 'suspended' },
      })).status()).toBe(200);

      await expectAllApiErrors(
        [
          ...(await fetchLot4ProtectedGets(page, eventA.id, chefA.id)),
          await page.request.post('/api/v1/events', { data: { title: 'Susp', type: 'reunion', startsAt: win.isoStart } }),
          await page.request.put(`/api/v1/events/${eventA.id}/rsvp`, { data: { status: 'going' } }),
        ],
        403,
        'DAHIRA_SUSPENDED',
      );
    } finally {
      await adminCtx.close();
    }
  });
});
