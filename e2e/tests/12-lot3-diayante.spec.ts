import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  cancelCashEntryViaUI,
  createMemberApi,
  disableMemberApi,
  expectAllApiErrors,
  expectApiError,
  loginAndChangePassword,
} from '../helpers/lot3-ui';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 12 — Diayante : campagnes, promesse membre, confirmation, don direct, clôture et annulation Q4', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L3-06..L3-09: campagne, promesse membre sans caisse, confirmation avec reçu, don direct, clôture CAMPAIGN_CLOSED et annulation Q4', async ({
    browser,
    page,
  }) => {
    // 1. Inscription dahira + 1 membre actif + 1 membre désactivé
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Diayante',
      city: 'Touba',
      fullName: 'Cheikh Diayante',
      phone: '776200001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);

    const khadija = await createMemberApi(page, { fullName: 'Khadija Diagne', phone: '776200002' });
    const disabled = await createMemberApi(page, { fullName: 'Modou Desactive', phone: '776200003' });
    await disableMemberApi(page, disabled.id);

    // 2. Créer une campagne Diayante sur /diayante
    await page.locator('aside').getByRole('link', { name: 'Diayante' }).click();
    await expect(page).toHaveURL(/\/diayante$/);

    await page.getByRole('button', { name: 'Nouvelle campagne' }).click();
    const campDialog = page.getByRole('dialog', { name: 'Nouvelle campagne Diayante' });
    await campDialog.getByLabel('Nom de la campagne').fill('Ziar Touba 2026');
    await campDialog.getByLabel('Description / cause (facultative)').fill('Frais de déplacement');
    await campDialog.getByLabel('Objectif indicatif en FCFA (facultatif)').fill('100000');
    const campPromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/diayante/campaigns') && r.request().method() === 'POST',
    );
    await campDialog.getByRole('button', { name: 'Créer la campagne' }).click();
    const campRes = await campPromise;
    expect(campRes.status()).toBe(201);
    const campaign = (await campRes.json()).campaign;
    await expect(page.getByText('Ziar Touba 2026', { exact: true })).toBeVisible();

    // 3. Membre simple déclare une promesse depuis /my-space -> onglet Diayante (En attente, zéro caisse)
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginAndChangePassword(memberPage, {
        phone: khadija.phone,
        temporaryPassword: khadija.temporaryPassword,
        newPassword: 'KhadijaPassword2026!',
      });
      await expect(memberPage).toHaveURL(/\/my-space$/);

      await memberPage.getByRole('tab', { name: 'Diayante' }).click();
      await memberPage.getByRole('button', { name: 'Faire un Diayante' }).click();
      const declDialog = memberPage.getByRole('dialog', { name: 'Déclarer un Diayante' });
      const campSelect = declDialog.getByLabel('Campagne ouverte (facultative)');
      await expect(campSelect.locator(`option[value="${campaign.id}"]`)).toBeAttached();
      await campSelect.selectOption(campaign.id);
      await declDialog.getByLabel('Montant (FCFA)').fill('10000');

      const declPromise = memberPage.waitForResponse(
        (r) => r.url().endsWith('/api/v1/diayante/declarations') && r.request().method() === 'POST',
      );
      await declDialog.getByRole('button', { name: 'Déclarer ma promesse' }).click();
      const declRes = await declPromise;
      expect(declRes.status()).toBe(201);
      const declBody = await declRes.json();
      expect(declBody.donation.status).toBe('pending');
      const promiseDonationId = declBody.donation.id as string;

      const tabPanel = memberPage.getByRole('tabpanel');
      await expect(tabPanel.getByText('Ziar Touba 2026', { exact: true })).toBeVisible();
      await expect(tabPanel.getByText('En attente', { exact: true })).toBeVisible();
      await expect(tabPanel.getByText(/10\s?000 FCFA/).first()).toBeVisible();

      // Zéro écriture en caisse tant que la promesse n'est pas confirmée (Q1)
      const cashBefore = await (await page.request.get('/api/v1/cash/entries')).json();
      expect(cashBefore.balance).toBe(0);
      expect(cashBefore.entries).toHaveLength(0);

      // Membre bloqué 403 sur liste globale et confirmation (RM-04 / RM-05)
      await expectAllApiErrors(
        [
          await memberPage.request.get('/api/v1/diayante/donations'),
          await memberPage.request.post(`/api/v1/diayante/donations/${promiseDonationId}/confirm`, {
            data: { receiptReference: 'REC-FORBIDDEN' },
          }),
        ],
        403,
        'FORBIDDEN',
      );

      // 4. Gestionnaire confirme la promesse sur /diayante -> Confirmé + entrée caisse Diayante
      await page.reload();
      const pendingRow = page.locator('table tbody tr', { hasText: khadija.fullName }).first();
      await expect(pendingRow.getByText('En attente')).toBeVisible();
      await pendingRow.getByRole('button', { name: 'Confirmer' }).click();

      const confirmDialog = page.getByRole('dialog', { name: 'Confirmer la promesse Diayante' });
      await confirmDialog.getByLabel('Référence de reçu unique').fill('REC-DIA-001');
      const confirmPromise = page.waitForResponse(
        (r) => r.url().includes(`/api/v1/diayante/donations/${promiseDonationId}/confirm`),
      );
      await confirmDialog.getByRole('button', { name: 'Confirmer l’encaissement' }).click();
      const confirmRes = await confirmPromise;
      expect(confirmRes.status()).toBe(200);
      const confirmBody = await confirmRes.json();
      expect(confirmBody.donation.status).toBe('confirmed');
      expect(confirmBody.cashEntry.entryType).toBe('diayante');
      const confirmedCashEntryId = confirmBody.cashEntry.id as string;

      await expect(pendingRow.getByText('Confirmé')).toBeVisible();
      await expect(pendingRow.getByText('REC-DIA-001')).toBeVisible();

      // Garde-fous : double confirmation (409), doublon reçu RM-08 (409), montant RM-07 (400), disabled RM-13 (400)
      await expectApiError(
        await page.request.post(`/api/v1/diayante/donations/${promiseDonationId}/confirm`, {
          data: { receiptReference: 'REC-DIA-DUP-CONF' },
        }),
        409,
        'ALREADY_CONFIRMED',
      );
      await expectApiError(
        await page.request.post('/api/v1/diayante/donations', {
          data: { memberId: khadija.id, causeLabel: 'Doublon', amount: 2000, receiptReference: 'REC-DIA-001' },
        }),
        409,
        'RECEIPT_REFERENCE_ALREADY_EXISTS',
      );
      await expectApiError(
        await page.request.post('/api/v1/diayante/donations', {
          data: { memberId: khadija.id, causeLabel: 'Zéro', amount: 0, receiptReference: 'REC-DIA-ZERO' },
        }),
        400,
        'VALIDATION_ERROR',
      );
      await expectApiError(
        await page.request.post('/api/v1/diayante/donations', {
          data: { memberId: disabled.id, causeLabel: 'Désactivé', amount: 3000, receiptReference: 'REC-DIA-DIS' },
        }),
        400,
        'MEMBER_DISABLED',
      );

      // 5. Saisie directe d'un don confirmé via modale UI (5000 FCFA, REC-DIA-002)
      await page.getByRole('button', { name: 'Enregistrer un don' }).click();
      const directDialog = page.getByRole('dialog', { name: 'Enregistrer un don Diayante' });
      const memberSelect = directDialog.getByLabel('Membre actif');
      await expect(memberSelect.locator(`option[value="${khadija.id}"]`)).toBeAttached();
      await memberSelect.selectOption(khadija.id);
      await directDialog.getByLabel('Cause libre').fill('Entraide sociale');
      await directDialog.getByLabel('Montant (FCFA)').fill('5000');
      await directDialog.getByLabel('Référence de reçu unique').fill('REC-DIA-002');
      const directPromise = page.waitForResponse(
        (r) => r.url().endsWith('/api/v1/diayante/donations') && r.request().method() === 'POST',
      );
      await directDialog.getByRole('button', { name: 'Enregistrer le don' }).click();
      const directRes = await directPromise;
      expect(directRes.status()).toBe(201);
      const directBody = await directRes.json();
      const directDonationId = directBody.donation.id as string;
      expect(directBody.donation.status).toBe('confirmed');

      await memberPage.reload();
      await memberPage.getByRole('tab', { name: 'Diayante' }).click();
      await expect(memberPage.getByRole('tabpanel').getByText(/15\s?000 FCFA/).first()).toBeVisible();
      await expect(memberPage.getByRole('tabpanel').getByText(/REC-DIA-001/)).toBeVisible();
      await expect(memberPage.getByRole('tabpanel').getByText(/REC-DIA-002/)).toBeVisible();

      // 6. Clôture de la campagne Diayante -> 409 CAMPAIGN_CLOSED / CAMPAIGN_ALREADY_CLOSED
      await page.getByRole('button', { name: 'Clôturer' }).click();
      const closeCampDialog = page.getByRole('dialog').filter({ hasText: 'Clôturer la campagne Diayante' });
      const closeCampPromise = page.waitForResponse(
        (r) => r.url().includes(`/api/v1/diayante/campaigns/${campaign.id}/close`),
      );
      await closeCampDialog.getByRole('button', { name: 'Confirmer la clôture' }).click();
      expect((await closeCampPromise).status()).toBe(200);
      await expect(page.getByText('Clôturée', { exact: true })).toBeVisible();

      await expectAllApiErrors(
        [
          await memberPage.request.post('/api/v1/diayante/declarations', {
            data: { campaignId: campaign.id, amount: 2000 },
          }),
          await page.request.post('/api/v1/diayante/donations', {
            data: { memberId: khadija.id, campaignId: campaign.id, amount: 2000, receiptReference: 'REC-DIA-CL' },
          }),
        ],
        409,
        'CAMPAIGN_CLOSED',
      );
      await expectApiError(
        await page.request.post(`/api/v1/diayante/campaigns/${campaign.id}/close`),
        409,
        'CAMPAIGN_ALREADY_CLOSED',
      );

      // 7. RM-09 immuabilité + Q4 annulation couplée depuis /cash + RM-11 solde insuffisant
      for (const method of ['put', 'patch', 'delete'] as const) {
        await expectApiError(
          await page.request[method](`/api/v1/cash/entries/${confirmedCashEntryId}`, { data: { amount: 1 } }),
          405,
          'METHOD_NOT_ALLOWED',
        );
      }

      await page.locator('aside').getByRole('link', { name: 'Caisse' }).click();
      await expect(page).toHaveURL(/\/cash$/);
      await page.getByLabel('Type d’écriture').selectOption('diayante');

      const cancelRes = await cancelCashEntryViaUI(page, 'REC-DIA-002', 'Erreur montant Diayante');
      expect(cancelRes.status).toBe(201);
      expect(cancelRes.body.cancelledDiayanteDonationId).toBe(directDonationId);
      expect(cancelRes.body.balance).toBe(10000);
      await expect(page.getByText(/Le don Diayante lié a été annulé et les totaux recalculés/i)).toBeVisible();

      await page.locator('aside').getByRole('link', { name: 'Diayante' }).click();
      const cancelledRow = page.locator('table tbody tr', { hasText: 'REC-DIA-002' });
      await expect(cancelledRow.getByText('Annulé', { exact: true })).toBeVisible();
      await expect(cancelledRow.getByText(/Erreur montant Diayante/)).toBeVisible();

      // RM-11 : dépense 8000 (solde 2000) -> annuler REC-DIA-001 (10000) refusé en 409 INSUFFICIENT_BALANCE
      const expRes = await page.request.post('/api/v1/cash/entries/out', {
        data: { amount: 8000, category: 'utilities', label: 'Dépense RM-11', receiptReference: 'DEP-DIA-RM11' },
      });
      expect(expRes.status()).toBe(201);
      await expectApiError(
        await page.request.post(`/api/v1/cash/entries/${confirmedCashEntryId}/cancel`, {
          data: { reason: 'Tenter solde négatif' },
        }),
        409,
        'INSUFFICIENT_BALANCE',
      );
    } finally {
      await memberCtx.close();
    }
  });
});
