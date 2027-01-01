import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  expectApiError,
  loginAndChangePassword,
  trackExternalRequests,
} from '../helpers/lot3-ui';
import {
  buildFutureEventWindow,
  createCollectionApi,
  createEventApi,
  createMemberWithRole,
  getSystemRolesMap,
  SVG_PAYLOAD_BUFFER,
  VALID_PNG_BUFFER,
} from '../helpers/lot4-ui';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 16 — Lot 4 Tableau de bord (Q6, RM-24), alertes/WhatsApp, paramètres, médias sécurisés, export JSON RM-23 et journal', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L4-06..L4-10: redirection Q6, filtrage dashboard RM-24, cloche/WhatsApp client, /settings, logo & photo sur carte, export JSON sans secret et journal filtré', async ({
    browser,
    page,
  }) => {
    const win3 = buildFutureEventWindow(3);
    const win15 = buildFutureEventWindow(15);
    const win20 = buildFutureEventWindow(20);
    const externalReqs = trackExternalRequests(page);

    // 1. Inscription Dieuwrigne (Q6 -> /dashboard) + Trésorier / Secrétaire / Membre simple
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Dashboard Initial',
      city: 'Thiès',
      fullName: 'Serigne Board',
      phone: '778200001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);

    const roles = await getSystemRolesMap(page);
    const treso = await createMemberWithRole(page, { fullName: 'Moussa Tresorier', phone: '778200002', roleId: roles.tresorier });
    const secretaire = await createMemberWithRole(page, { fullName: 'Awa Secretaire', phone: '778200003', roleId: roles.secretaire });
    const membre = await createMemberWithRole(page, { fullName: 'Cheikh Simple', phone: '778200004' });

    expect((await page.request.post('/api/v1/cash/entries/in', {
      data: { amount: 25000, label: 'Solde initial board', receiptReference: 'REC-DB-01' },
    })).status()).toBe(201);
    await createCollectionApi(page, { name: 'Collecte Urgente', targetAmount: 40000, dueDate: win3.dateOnly, scope: 'all_active' });
    await createCollectionApi(page, { name: 'Collecte Lointaine', targetAmount: 40000, dueDate: win20.dateOnly, scope: 'all_active' });
    await createEventApi(page, { title: 'Réunion Proche 3J', type: 'reunion', startsAt: win3.isoStart, endsAt: win3.isoEnd });
    await createEventApi(page, { title: 'Magal Lointain 15J', type: 'magal', startsAt: win15.isoStart, endsAt: win15.isoEnd });

    // 2. Dieuwrigne : dashboard complet + cloche AppShell + lien WhatsApp client sans secret
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    const chefDash = await (await page.request.get('/api/v1/dashboard')).json();
    expect(chefDash.members.activeCount).toBe(4);
    expect(chefDash.finances.cashBalance).toBe(25000);
    expect(chefDash.finances.openCollectionsCount).toBe(2);
    expect(chefDash.alerts.map((a: any) => a.type)).toEqual(expect.arrayContaining(['collection_due_soon', 'upcoming_event']));
    const chefAlertsRaw = JSON.stringify(chefDash.alerts);
    expect(chefAlertsRaw).toContain('Collecte Urgente');
    expect(chefAlertsRaw).toContain('Réunion Proche 3J');
    expect(chefAlertsRaw).not.toContain('Collecte Lointaine');
    expect(chefAlertsRaw).not.toContain('Magal Lointain 15J');

    await expect(page.getByText('Membres actifs')).toBeVisible();
    await expect(page.getByText('Solde de caisse')).toBeVisible();
    await expect(page.getByText(/25\s?000 FCFA/).first()).toBeVisible();

    externalReqs.length = 0;
    await page.getByRole('button', { name: 'Alertes' }).click();
    const bellDialog = page.getByRole('dialog', { name: 'Alertes de la dahira' });
    await expect(bellDialog).toBeVisible();
    const waHref = await bellDialog.getByRole('link', { name: 'WhatsApp' }).first().getAttribute('href');
    expect(waHref).toMatch(/^https:\/\/wa\.me\/\?text=/);
    const decodedWa = decodeURIComponent(waHref!.split('?text=')[1] ?? '');
    expect(decodedWa).toContain('Dahira Dashboard Initial');
    expect(decodedWa).not.toContain('passwordHash');
    expect(decodedWa).not.toContain('ChefPassword2026!');
    expect(decodedWa).not.toContain('dahira_bi_session');
    expect(externalReqs).toEqual([]);
    await bellDialog.getByRole('button', { name: 'Fermer les alertes' }).click();

    // 3. Filtrage RM-24 & redirection Q6 pour Secrétaire, Trésorier et Membre simple
    const secCtx = await browser.newContext();
    try {
      const secPage = await secCtx.newPage();
      await loginAndChangePassword(secPage, { phone: secretaire.phone, temporaryPassword: secretaire.temporaryPassword, newPassword: 'SecretairePass2026!' });
      await expect(secPage).toHaveURL(/\/dashboard$/);
      const secDash = await (await secPage.request.get('/api/v1/dashboard')).json();
      expect(secDash.members).toBeDefined();
      expect(secDash.finances).toBeUndefined();
      expect(secDash.alerts.every((a: any) => a.type === 'upcoming_event')).toBe(true);
      await expect(secPage.getByText('Membres actifs')).toBeVisible();
      await expect(secPage.getByText('Solde de caisse')).toHaveCount(0);
    } finally {
      await secCtx.close();
    }

    const tresoCtx = await browser.newContext();
    try {
      const tresoPage = await tresoCtx.newPage();
      await loginAndChangePassword(tresoPage, { phone: treso.phone, temporaryPassword: treso.temporaryPassword, newPassword: 'TresorierPass2026!' });
      await expect(tresoPage).toHaveURL(/\/dashboard$/);
      const tresoDash = await (await tresoPage.request.get('/api/v1/dashboard')).json();
      expect(tresoDash.members).toBeUndefined();
      expect(tresoDash.finances.cashBalance).toBe(25000);
      await expect(tresoPage.getByText('Solde de caisse')).toBeVisible();
      await expect(tresoPage.getByText('Membres actifs')).toHaveCount(0);
    } finally {
      await tresoCtx.close();
    }

    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginAndChangePassword(memberPage, { phone: membre.phone, temporaryPassword: membre.temporaryPassword, newPassword: 'MembrePass2026!' });
      await expect(memberPage).toHaveURL(/\/my-space$/);
      await expect(memberPage.getByRole('button', { name: 'Alertes' })).toHaveCount(0);
      await memberPage.goto('/dashboard');
      await expect(memberPage).toHaveURL(/\/my-space$/);
      await expectApiError(await memberPage.request.get('/api/v1/dashboard'), 403, 'FORBIDDEN');
    } finally {
      await memberCtx.close();
    }

    // 4. /settings Dieuwrigne : infos dahira + logo PNG valide + rejet SVG + en-têtes logo
    await page.locator('aside').getByRole('link', { name: 'Paramètres' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    await page.getByLabel('Nom de la dahira').fill('Dahira Touba Plateau');
    await page.getByLabel('Ville').fill('Dakar');
    await page.getByLabel('Adresse / Lieu de rencontre (facultatif)').fill('Avenue Cheikh Anta Diop');
    await page.getByLabel('Présentation / Description (facultatif)').fill('Dahira universitaire');
    const saveInfoPromise = page.waitForResponse((r) => r.url().endsWith('/api/v1/dahira/settings') && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Enregistrer les informations' }).click();
    expect((await saveInfoPromise).status()).toBe(200);
    await expect(page.locator('aside').getByText('Dahira Touba Plateau — Dakar')).toBeVisible();

    await expectApiError(await page.request.put('/api/v1/dahira/logo', { headers: { 'Content-Type': 'image/svg+xml' }, data: SVG_PAYLOAD_BUFFER }), 400, 'INVALID_IMAGE');
    await expectApiError(await page.request.put('/api/v1/dahira/logo', { headers: { 'Content-Type': 'image/png' }, data: SVG_PAYLOAD_BUFFER }), 400, 'INVALID_IMAGE');

    const logoUploadPromise = page.waitForResponse((r) => r.url().endsWith('/api/v1/dahira/logo') && r.request().method() === 'PUT');
    await page.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: VALID_PNG_BUFFER });
    expect((await logoUploadPromise).status()).toBe(200);
    await expect(page.getByText('Le logo de la dahira a été mis à jour.')).toBeVisible();

    const logoRes = await page.request.get('/api/v1/dahira/logo');
    expect(logoRes.status()).toBe(200);
    expect(logoRes.headers()['content-type']).toContain('image/png');
    expect(logoRes.headers()['cache-control']).toContain('private');
    expect(logoRes.headers()['cache-control']).toContain('no-store');
    expect(logoRes.headers()['x-content-type-options']).toBe('nosniff');

    // 5. Upload photo membre sur /members + affichage photo & logo dans la carte (qrPayload inchangé)
    const qrBefore = (await (await page.request.get(`/api/v1/members/${membre.id}/card`)).json()).card.qrPayload as string;

    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);
    await page.getByRole('button', { name: new RegExp(membre.fullName) }).click();
    const photoUploadPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/members/${membre.id}/photo`) && r.request().method() === 'PUT');
    await page.getByLabel('Photo du membre (PNG, JPEG ou WebP, max 512 Ko)').setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: VALID_PNG_BUFFER });
    expect((await photoUploadPromise).status()).toBe(200);
    await expect(page.getByText('Photo du membre mise à jour.')).toBeVisible();

    const memberPhotoRes = await page.request.get(`/api/v1/members/${membre.id}/photo`);
    expect(memberPhotoRes.status()).toBe(200);
    expect(memberPhotoRes.headers()['cache-control']).toContain('no-store');
    expect(memberPhotoRes.headers()['x-content-type-options']).toBe('nosniff');

    const cardPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/members/${membre.id}/card`));
    await page.locator('li', { hasText: membre.fullName }).getByRole('button', { name: 'Carte' }).click();
    const cardJson = (await (await cardPromise).json()).card;
    expect(cardJson.qrPayload).toBe(qrBefore);
    const cardDialog = page.getByRole('dialog', { name: new RegExp(`Carte de membre — ${membre.fullName}`) });
    await expect(cardDialog.locator(`img[alt="Photo de ${membre.fullName}"]`)).toBeVisible();
    await expect(cardDialog.locator('img[alt="Logo Dahira Touba Plateau"]')).toBeVisible();
    await cardDialog.getByRole('button', { name: 'Fermer' }).first().click();

    // 6. Sauvegarde JSON RM-23 (no-store, zéro secret) + Journal d'activité filtré
    await page.locator('aside').getByRole('link', { name: 'Paramètres' }).click();
    await page.getByRole('tab', { name: 'Sauvegarde JSON' }).click();
    const exportPromise = page.waitForResponse((r) => r.url().endsWith('/api/v1/dahira/export') && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Télécharger la sauvegarde JSON' }).click();
    const exportRes = await exportPromise;
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()['content-type']).toContain('application/json');
    expect(exportRes.headers()['cache-control']).toContain('no-store');
    const exportText = await exportRes.text();
    expect(exportText).toContain('Dahira Touba Plateau');
    for (const forbidden of ['passwordHash', 'password_hash', 'temporaryPassword', 'ChefPassword2026!', membre.temporaryPassword]) {
      expect(exportText).not.toContain(forbidden);
    }

    await page.getByRole('tab', { name: 'Journal d’activité' }).click();
    await expect(page.getByText('settings.export_downloaded').first()).toBeVisible();
    await expect(page.getByText('settings.logo_updated').first()).toBeVisible();

    const filteredLogsPromise = page.waitForResponse((r) => r.url().includes('/api/v1/activity-logs') && r.url().includes('category=events'));
    await page.getByLabel('Catégorie').selectOption('events');
    const filteredLogsRes = await filteredLogsPromise;
    expect(filteredLogsRes.status()).toBe(200);
    const filteredBody = await filteredLogsRes.json();
    expect(filteredBody.items.length).toBeGreaterThan(0);
    expect(filteredBody.items.every((it: any) => it.category === 'events')).toBe(true);
    expect(JSON.stringify(filteredBody)).not.toContain(membre.temporaryPassword);
  });
});
