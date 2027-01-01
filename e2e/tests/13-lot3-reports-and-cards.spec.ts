import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  createMemberApi,
  disableMemberApi,
  expectApiError,
  getDakarYearMonth,
  getPreviousMonthMidDate,
  loginAndChangePassword,
  trackExternalRequests,
} from '../helpers/lot3-ui';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 13 — Rapport financier mensuel (CSV/PDF) et Cartes de membre avec QR local (Q5, Q6)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L3-10, L3-11: rapport financier mensuel /reports (ouverture, ventilation, dépenses, annulations, clôture), export CSV sécurisé et synthèse membre', async ({
    browser,
    page,
  }) => {
    const currentMonth = getDakarYearMonth();
    const prevDate = getPreviousMonthMidDate(currentMonth);

    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Rapports',
      city: 'Saint-Louis',
      fullName: 'Chef Rapports',
      phone: '776300001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const samba = await createMemberApi(page, { fullName: 'Samba Diallo', phone: '776300002' });

    // Solde d'ouverture (+10 000 FCFA le mois précédent) + écritures du mois courant
    const setupCalls = [
      page.request.post('/api/v1/cash/entries/in', {
        data: { amount: 10000, label: 'Report mois précédent', receiptReference: 'REC-PREV-001', occurredAt: prevDate },
      }),
      page.request.put('/api/v1/sass/config', {
        data: { monthlyAmount: 4000, dueDay: 10, lateThresholdMonths: 2 },
      }),
    ];
    for (const p of setupCalls) expect([200, 201]).toContain((await p).status());

    expect((await page.request.post('/api/v1/sass/payments', {
      data: { memberId: samba.id, amount: 4000, receiptReference: 'REC-REP-SASS' },
    })).status()).toBe(201);

    const col = (await (await page.request.post('/api/v1/collections', {
      data: { name: 'Collecte Rapport', amountPerMember: 5000, scope: 'all_active' },
    })).json()).collection;
    expect((await page.request.post(`/api/v1/collections/${col.id}/payments`, {
      data: { memberId: samba.id, amount: 5000, receiptReference: 'REC-REP-COL' },
    })).status()).toBe(201);

    expect((await page.request.post('/api/v1/diayante/donations', {
      data: { memberId: samba.id, causeLabel: 'Diayante Rapport', amount: 6000, receiptReference: 'REC-REP-DIA' },
    })).status()).toBe(201);

    expect((await page.request.post('/api/v1/cash/entries/in', {
      data: { amount: 2000, label: '=SUM(A1:A2) Don spécial', receiptReference: 'REC-REP-MAN1' },
    })).status()).toBe(201);

    const cancelable = (await (await page.request.post('/api/v1/cash/entries/in', {
      data: { amount: 1000, label: 'Entrée à annuler', receiptReference: 'REC-REP-MAN2' },
    })).json()).entry;
    expect((await page.request.post(`/api/v1/cash/entries/${cancelable.id}/cancel`, {
      data: { reason: 'Doublon rapport' },
    })).status()).toBe(201);

    expect((await page.request.post('/api/v1/cash/entries/out', {
      data: { amount: 3000, category: 'event_logistics', label: 'Logistique événement', receiptReference: 'DEP-REP-001' },
    })).status()).toBe(201);

    // Ouvrir /reports via la sidebar et vérifier le rendu comptable serveur
    const reportPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/cash/reports/monthly') && !r.url().includes('/export'),
    );
    await page.locator('aside').getByRole('link', { name: 'Rapports' }).click();
    await expect(page).toHaveURL(/\/reports$/);
    const reportRes = await reportPromise;
    expect(reportRes.status()).toBe(200);
    expect(reportRes.headers()['cache-control']).toContain('no-store');
    const reportJson = await reportRes.json();
    expect(reportJson).toMatchObject({
      openingBalance: 10000,
      entriesByType: { sassMonthly: 4000, collection: 5000, diayante: 6000, manualIn: 3000 },
      totalIn: 18000,
      totalOut: 3000,
      netVariation: 14000,
      closingBalance: 24000,
    });
    expect(reportJson.openingBalance + reportJson.netVariation).toBe(reportJson.closingBalance);

    const article = page.locator('article');
    for (const label of [
      'Solde d’ouverture',
      'Sass mensuel',
      'Collectes',
      'Diayante',
      'Autres entrées manuelles',
      'Total des dépenses',
      'Annulations et contre-écritures (1)',
      'Doublon rapport',
      'Solde de clôture',
    ]) {
      await expect(article.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(article.getByText(/10\s?000 FCFA/).first()).toBeVisible();
    await expect(article.getByText(/24\s?000 FCFA/).first()).toBeVisible();

    await expectApiError(
      await page.request.get('/api/v1/cash/reports/monthly?month=2026-13'),
      400,
      'VALIDATION_ERROR',
    );

    // Export CSV : 200, text/csv, Cache-Control: no-store, Content-Disposition, neutralisation anti-injection CSV
    const exportPromise = page.waitForResponse((r) => r.url().includes('/api/v1/cash/reports/monthly/export'));
    await page.getByRole('button', { name: 'Exporter CSV' }).click();
    const exportRes = await exportPromise;
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()['content-type']).toContain('text/csv');
    expect(exportRes.headers()['cache-control']).toContain('no-store');
    expect(exportRes.headers()['content-disposition']).toContain(`rapport-financier-${currentMonth}.csv`);
    const csvText = await exportRes.text();
    expect(csvText).toContain(';10000');
    expect(csvText).toContain(';24000');
    expect(csvText).toContain(`"'=SUM(A1:A2) Don spécial"`);
    expect(csvText).not.toContain(`"=SUM(A1:A2) Don spécial"`);

    // Synthèse membre /cash/summary inclut Collectes & Diayante sans donnée nominative (RM-05)
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginAndChangePassword(memberPage, {
        phone: samba.phone,
        temporaryPassword: samba.temporaryPassword,
        newPassword: 'SambaPassword2026!',
      });
      const summaryRes = await memberPage.request.get('/api/v1/cash/summary');
      expect(summaryRes.status()).toBe(200);
      const summaryRaw = await summaryRes.text();
      expect(JSON.parse(summaryRaw)).toMatchObject({ monthlyTotalIn: 17000, monthlyTotalOut: 3000, balance: 24000 });
      expect(summaryRaw).not.toContain('REC-REP-COL');
      expect(summaryRaw).not.toContain('Samba Diallo');
    } finally {
      await memberCtx.close();
    }
  });

  test('L3-12, L3-13: carte de membre & QR SVG local (zéro appel externe, zéro téléphone, no-store), blocage disabled (400 MEMBER_DISABLED) et onglet Ma carte', async ({
    browser,
    page,
  }) => {
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Cartes QR',
      city: 'Thiès',
      fullName: 'Chef Cartes',
      phone: '776300011',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const chefId = (await regRes.json()).member.id as string;

    const mariama = await createMemberApi(page, { fullName: 'Mariama Sow', phone: '776300012' });
    const disabled = await createMemberApi(page, { fullName: 'Moussa Desactive', phone: '776300013' });
    await disableMemberApi(page, disabled.id);

    const externalRequests = trackExternalRequests(page);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    // Ouvrir modale carte sur membre actif Mariama Sow
    const mariamaRow = page.locator('li', { hasText: mariama.fullName });
    externalRequests.length = 0;
    const cardPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/members/${mariama.id}/card`));
    await mariamaRow.getByRole('button', { name: 'Carte' }).click();
    const cardRes = await cardPromise;
    expect(cardRes.status()).toBe(200);
    expect(cardRes.headers()['cache-control']).toContain('no-store');
    const cardJson = (await cardRes.json()).card;
    expect(Object.keys(JSON.parse(cardJson.qrPayload as string)).sort()).toEqual([
      'dahira', 'fullName', 'joinedAt', 'memberNumber', 'v',
    ]);
    expect(cardJson.qrPayload).not.toContain('776300012');

    const cardDialog = page.getByRole('dialog', { name: /Carte de membre — Mariama Sow/ });
    await expect(cardDialog.locator('svg[role="img"]')).toBeVisible();
    await expect(cardDialog.getByText(mariama.memberNumber)).toBeVisible();
    await expect(cardDialog.getByText('Dahira Cartes QR')).toBeVisible();
    await expect(cardDialog.getByText(/776300012/)).toHaveCount(0);
    expect(externalRequests).toEqual([]);
    await cardDialog.getByRole('button', { name: 'Fermer' }).first().click();

    // Membre désactivé : bouton Carte absent + API 400 MEMBER_DISABLED sans qrPayload
    const disabledRow = page.locator('li', { hasText: disabled.fullName });
    await expect(disabledRow.getByText('Désactivé')).toBeVisible();
    await expect(disabledRow.getByRole('button', { name: 'Carte' })).toHaveCount(0);

    const disabledCardRes = await page.request.get(`/api/v1/members/${disabled.id}/card`);
    expect(disabledCardRes.status()).toBe(400);
    const disabledCardRaw = await disabledCardRes.text();
    expect(JSON.parse(disabledCardRaw).code).toBe('MEMBER_DISABLED');
    expect(disabledCardRaw).not.toContain('qrPayload');

    // Espace membre : onglet Ma carte sur /my-space + refus 403 sur carte d'autrui
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      const memberExternalReqs = trackExternalRequests(memberPage);
      await loginAndChangePassword(memberPage, {
        phone: mariama.phone,
        temporaryPassword: mariama.temporaryPassword,
        newPassword: 'MariamaPassword2026!',
      });
      await expect(memberPage).toHaveURL(/\/my-space$/);

      memberExternalReqs.length = 0;
      const myCardPromise = memberPage.waitForResponse((r) => r.url().endsWith('/api/v1/members/me/card'));
      await memberPage.getByRole('tab', { name: 'Ma carte' }).click();
      const myCardRes = await myCardPromise;
      expect(myCardRes.status()).toBe(200);
      expect(myCardRes.headers()['cache-control']).toContain('no-store');

      const panel = memberPage.getByRole('tabpanel');
      await expect(panel.getByRole('heading', { name: 'Ma carte de membre' })).toBeVisible();
      await expect(panel.locator('svg[role="img"]')).toBeVisible();
      await expect(panel.getByText(mariama.fullName)).toBeVisible();
      await expect(panel.getByText(mariama.memberNumber)).toBeVisible();
      await expect(panel.getByText(/776300012/)).toHaveCount(0);
      expect(memberExternalReqs).toEqual([]);

      await expectApiError(await memberPage.request.get(`/api/v1/members/${chefId}/card`), 403, 'FORBIDDEN');
    } finally {
      await memberCtx.close();
    }
  });
});
