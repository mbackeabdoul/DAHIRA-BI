import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase, runInitSuperAdminCli } from '../helpers/db';
import {
  createMemberApi,
  expectAllApiErrors,
  expectApiError,
  getDakarYearMonth,
  loginAndChangePassword,
  loginSuperAdminAndChangePassword,
} from '../helpers/lot3-ui';
import { loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 14 — Sécurité Lot 3 : 401, RM-03, RM-04 (Secrétaire/Trésorier/révocation), RM-15 (404), RM-16 et RM-18', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L3-14: matrice sécurité complète Lot 3 (401, RM-03, RM-04, RM-15, RM-16, RM-18)', async ({
    browser,
    page,
  }) => {
    const month = getDakarYearMonth();

    // 0. Non authentifié -> 401 (jamais 403) sur toutes les routes Lot 3
    const unauthCtx = await browser.newContext();
    try {
      for (const url of [
        '/api/v1/collections',
        '/api/v1/collections/me',
        '/api/v1/diayante/campaigns',
        '/api/v1/diayante/me',
        '/api/v1/diayante/donations',
        `/api/v1/cash/reports/monthly?month=${month}`,
        `/api/v1/cash/reports/monthly/export?month=${month}`,
        '/api/v1/members/me/card',
      ]) {
        expect((await unauthCtx.request.get(url)).status()).toBe(401);
      }
    } finally {
      await unauthCtx.close();
    }

    // 1. Setup Dahira A + ressources Lot 3 + rôles Trésorier / Secrétaire / Membre simple
    const regA = await registerDahiraViaUI(page, {
      name: 'Dahira Secu Lot3 A',
      city: 'Dakar',
      fullName: 'Chef Lot3 A',
      phone: '776400001',
      password: 'ChefAPassword2026!',
    });
    expect(regA.status()).toBe(201);
    const { dahira: dahiraA, member: chefA } = await regA.json();

    const roles = (await (await page.request.get('/api/v1/roles')).json()).roles as Array<{
      id: string;
      code: string | null;
    }>;
    const tresoRoleId = roles.find((r) => r.code === 'tresorier')!.id;
    const secRoleId = roles.find((r) => r.code === 'secretaire')!.id;

    const treso = await createMemberApi(page, { fullName: 'Treso Lot3', phone: '776400002' });
    const sec = await createMemberApi(page, { fullName: 'Secretaire Lot3', phone: '776400003' });
    const simple = await createMemberApi(page, { fullName: 'Membre RM03', phone: '776400004' });

    expect((await page.request.put(`/api/v1/roles/${tresoRoleId}/members/${treso.id}`)).status()).toBe(204);
    expect((await page.request.put(`/api/v1/roles/${secRoleId}/members/${sec.id}`)).status()).toBe(204);

    const colA = (await (await page.request.post('/api/v1/collections', {
      data: { name: 'Collecte A', amountPerMember: 2000, scope: 'all_active' },
    })).json()).collection;
    const campA = (await (await page.request.post('/api/v1/diayante/campaigns', {
      data: { name: 'Campagne A' },
    })).json()).campaign;
    expect((await page.request.post('/api/v1/diayante/donations', {
      data: { memberId: chefA.id, campaignId: campA.id, amount: 5000, receiptReference: 'REC-L3-SHARED-01' },
    })).status()).toBe(201);

    // 2. RM-03 : 403 PASSWORD_CHANGE_REQUIRED avant changement MDP puis 200 après
    const rm03Ctx = await browser.newContext();
    try {
      const rm03Page = await rm03Ctx.newPage();
      expect((await loginDahiraViaUI(rm03Page, { phone: simple.phone, password: simple.temporaryPassword })).status()).toBe(200);
      await expectAllApiErrors(
        [
          await rm03Page.request.get('/api/v1/collections/me'),
          await rm03Page.request.get('/api/v1/diayante/me'),
          await rm03Page.request.post('/api/v1/diayante/declarations', { data: { causeLabel: 'RM03', amount: 1000 } }),
          await rm03Page.request.get('/api/v1/members/me/card'),
          await rm03Page.request.get(`/api/v1/cash/reports/monthly?month=${month}`),
        ],
        403,
        'PASSWORD_CHANGE_REQUIRED',
      );
      await rm03Page.getByLabel('Mot de passe actuel').fill(simple.temporaryPassword);
      await rm03Page.getByLabel('Nouveau mot de passe (8 caractères minimum)').fill('SimpleNewPass2026!');
      await rm03Page.getByLabel('Confirmer le nouveau mot de passe').fill('SimpleNewPass2026!');
      const chPwd = rm03Page.waitForResponse((r) => r.url().includes('/api/v1/auth/password/change'));
      await rm03Page.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      expect((await chPwd).status()).toBe(204);

      expect((await rm03Page.request.get('/api/v1/collections/me')).status()).toBe(200);
      expect((await rm03Page.request.get('/api/v1/diayante/me')).status()).toBe(200);
      expect((await rm03Page.request.get('/api/v1/members/me/card')).status()).toBe(200);
    } finally {
      await rm03Ctx.close();
    }

    // 3. RM-04 : Secrétaire bloqué sur /collections, /diayante, /reports (nav masquée + API 403), OK carte autrui
    const secCtx = await browser.newContext();
    try {
      const secPage = await secCtx.newPage();
      await loginAndChangePassword(secPage, {
        phone: sec.phone,
        temporaryPassword: sec.temporaryPassword,
        newPassword: 'SecretairePass2026!',
      });
      await expect(secPage).toHaveURL(/\/dashboard$/);
      for (const hiddenLabel of ['Collectes', 'Diayante', 'Rapports']) {
        await expect(secPage.locator('aside').getByRole('link', { name: hiddenLabel })).toHaveCount(0);
      }
      for (const blockedPath of ['/collections', '/diayante', '/reports']) {
        await secPage.goto(blockedPath);
        await expect(secPage).toHaveURL(/\/dashboard$/);
      }
      await expectAllApiErrors(
        [
          await secPage.request.get('/api/v1/collections'),
          await secPage.request.post('/api/v1/collections', { data: { name: 'Non', amountPerMember: 1000, scope: 'all_active' } }),
          await secPage.request.get('/api/v1/diayante/donations'),
          await secPage.request.post('/api/v1/diayante/campaigns', { data: { name: 'Non' } }),
          await secPage.request.get(`/api/v1/cash/reports/monthly?month=${month}`),
          await secPage.request.get(`/api/v1/cash/reports/monthly/export?month=${month}`),
        ],
        403,
        'FORBIDDEN',
      );
      expect((await secPage.request.get(`/api/v1/members/${chefA.id}/card`)).status()).toBe(200);
    } finally {
      await secCtx.close();
    }

    // 4. RM-04 : Trésorier bloqué 403 sur carte d'autrui + révocation immédiate finances:manage
    const tresoCtx = await browser.newContext();
    try {
      const tresoPage = await tresoCtx.newPage();
      await loginAndChangePassword(tresoPage, {
        phone: treso.phone,
        temporaryPassword: treso.temporaryPassword,
        newPassword: 'TresorierPass2026!',
      });
      await expect(tresoPage).toHaveURL(/\/dashboard$/);
      expect((await tresoPage.request.get('/api/v1/collections')).status()).toBe(200);
      expect((await tresoPage.request.get(`/api/v1/cash/reports/monthly?month=${month}`)).status()).toBe(200);
      expect((await tresoPage.request.get('/api/v1/members/me/card')).status()).toBe(200);
      await expectApiError(await tresoPage.request.get(`/api/v1/members/${chefA.id}/card`), 403, 'FORBIDDEN');

      expect((await page.request.delete(`/api/v1/roles/${tresoRoleId}/members/${treso.id}`)).status()).toBe(204);
      await expectAllApiErrors(
        [
          await tresoPage.request.get('/api/v1/collections'),
          await tresoPage.request.get('/api/v1/diayante/donations'),
          await tresoPage.request.get(`/api/v1/cash/reports/monthly?month=${month}`),
        ],
        403,
        'FORBIDDEN',
      );
    } finally {
      await tresoCtx.close();
    }

    // 5. RM-15 : Isolation multi-dahiras (404 sans fuite) + RM-08 reçu par dahira
    const dahiraBCtx = await browser.newContext();
    let memberBId = '';
    let colBId = '';
    let campBId = '';
    let pendingBId = '';
    let cashEntryBId = '';
    try {
      const pageB = await dahiraBCtx.newPage();
      const regB = await registerDahiraViaUI(pageB, {
        name: 'Dahira Secu Lot3 B',
        city: 'Kaolack',
        fullName: 'Chef Confidentiel B',
        phone: '776410001',
        password: 'ChefBPassword2026!',
      });
      expect(regB.status()).toBe(201);
      memberBId = (await regB.json()).member.id as string;

      colBId = (await (await pageB.request.post('/api/v1/collections', {
        data: { name: 'Collecte Secrete B', amountPerMember: 3000, scope: 'all_active' },
      })).json()).collection.id as string;
      campBId = (await (await pageB.request.post('/api/v1/diayante/campaigns', {
        data: { name: 'Campagne B' },
      })).json()).campaign.id as string;
      pendingBId = (await (await pageB.request.post('/api/v1/diayante/declarations', {
        data: { campaignId: campBId, amount: 4000 },
      })).json()).donation.id as string;
      const donBRes = await pageB.request.post('/api/v1/diayante/donations', {
        data: { memberId: memberBId, campaignId: campBId, amount: 5000, receiptReference: 'REC-L3-SHARED-01' },
      });
      expect(donBRes.status()).toBe(201);
      cashEntryBId = (await donBRes.json()).cashEntry.id as string;
    } finally {
      await dahiraBCtx.close();
    }

    for (const res of [
      await page.request.get(`/api/v1/collections/${colBId}`),
      await page.request.post(`/api/v1/collections/${colBId}/payments`, {
        data: { memberId: chefA.id, amount: 1000, receiptReference: 'REC-X-1' },
      }),
      await page.request.post(`/api/v1/collections/${colBId}/close`),
      await page.request.post('/api/v1/collections', {
        data: { name: 'Cross', targetAmount: 5000, scope: 'selected', participantMemberIds: [memberBId] },
      }),
      await page.request.post(`/api/v1/diayante/campaigns/${campBId}/close`),
      await page.request.post('/api/v1/diayante/donations', {
        data: { memberId: memberBId, causeLabel: 'Cross', amount: 1000, receiptReference: 'REC-X-2' },
      }),
      await page.request.post(`/api/v1/diayante/donations/${pendingBId}/confirm`, {
        data: { receiptReference: 'REC-X-3' },
      }),
      await page.request.post(`/api/v1/cash/entries/${cashEntryBId}/cancel`, { data: { reason: 'Cross' } }),
      await page.request.get(`/api/v1/members/${memberBId}/card`),
    ]) {
      expect(res.status()).toBe(404);
      const raw = await res.text();
      expect(raw).not.toContain('Chef Confidentiel B');
      expect(raw).not.toContain('Collecte Secrete B');
    }

    // 6. RM-18 (Super admin 403 FORBIDDEN) + RM-16 (Dahira suspendue 403 DAHIRA_SUSPENDED)
    const superPhone = '+221779999997';
    const superInitPwd = 'SuperInitLot3_2026!';
    expect(runInitSuperAdminCli({
      SUPER_ADMIN_PHONE: superPhone,
      SUPER_ADMIN_INITIAL_PASSWORD: superInitPwd,
      SUPER_ADMIN_FULL_NAME: 'Super Admin Lot3',
    }).exitCode).toBe(0);

    const adminCtx = await browser.newContext();
    try {
      const adminPage = await adminCtx.newPage();
      await loginSuperAdminAndChangePassword(adminPage, {
        phone: superPhone,
        initialPassword: superInitPwd,
        newPassword: 'SuperNewLot3_2026!',
      });
      for (const hiddenLabel of ['Collectes', 'Diayante', 'Rapports']) {
        await expect(adminPage.locator('aside').getByRole('link', { name: hiddenLabel })).toHaveCount(0);
      }

      await expectAllApiErrors(
        [
          await adminPage.request.get('/api/v1/collections'),
          await adminPage.request.get(`/api/v1/collections/${colA.id}`),
          await adminPage.request.get('/api/v1/collections/me'),
          await adminPage.request.get('/api/v1/diayante/campaigns'),
          await adminPage.request.get('/api/v1/diayante/donations'),
          await adminPage.request.get('/api/v1/diayante/me'),
          await adminPage.request.get(`/api/v1/cash/reports/monthly?month=${month}`),
          await adminPage.request.get(`/api/v1/cash/reports/monthly/export?month=${month}`),
          await adminPage.request.get('/api/v1/members/me/card'),
          await adminPage.request.get(`/api/v1/members/${chefA.id}/card`),
        ],
        403,
        'FORBIDDEN',
      );

      expect((await adminPage.request.patch(`/api/v1/super-admin/dahiras/${dahiraA.id}/status`, {
        data: { status: 'suspended' },
      })).status()).toBe(200);

      await expectAllApiErrors(
        [
          await page.request.get('/api/v1/collections'),
          await page.request.post(`/api/v1/collections/${colA.id}/close`),
          await page.request.get('/api/v1/collections/me'),
          await page.request.get('/api/v1/diayante/campaigns'),
          await page.request.get('/api/v1/diayante/me'),
          await page.request.get(`/api/v1/cash/reports/monthly?month=${month}`),
          await page.request.get(`/api/v1/cash/reports/monthly/export?month=${month}`),
          await page.request.get('/api/v1/members/me/card'),
        ],
        403,
        'DAHIRA_SUSPENDED',
      );
    } finally {
      await adminCtx.close();
    }
  });
});
