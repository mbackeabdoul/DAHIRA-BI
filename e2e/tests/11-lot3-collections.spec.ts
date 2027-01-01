import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  cancelCashEntryViaUI,
  createMemberApi,
  expectApiError,
  loginAndChangePassword,
} from '../helpers/lot3-ui';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 11 — Collectes : création, paiements, espace membre, clôture RM-12 et annulation couplée Q4', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L3-01..L3-05, L3-09: collectes all_active & selected, paiements partiel/complet, /my-space Collectes, clôture RM-12 et annulation couplée Q4', async ({
    browser,
    page,
  }) => {
    // 1. Inscription dahira + 2 membres actifs + 1 membre désactivé
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Collectes',
      city: 'Dakar',
      fullName: 'Serigne Modou',
      phone: '776100001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);

    const awa = await createMemberApi(page, { fullName: 'Awa Ndiaye', phone: '776100002' });
    const oumar = await createMemberApi(page, { fullName: 'Oumar Ba', phone: '776100003' });
    const disabledMember = await createMemberApi(page, {
      fullName: 'Ibrahima Desactive',
      phone: '776100004',
    });
    expect(
      (
        await page.request.patch(`/api/v1/members/${disabledMember.id}/status`, {
          data: { status: 'disabled' },
        })
      ).status(),
    ).toBe(200);

    // 2. Naviguer vers /collections et créer une collecte all_active (5000 FCFA x 3 actifs = 15000)
    await page.locator('aside').getByRole('link', { name: 'Collectes' }).click();
    await expect(page).toHaveURL(/\/collections$/);

    await page.getByRole('button', { name: 'Nouvelle collecte' }).click();
    const createDialog = page.getByRole('dialog', { name: 'Nouvelle collecte' });
    await createDialog.getByLabel('Nom de la collecte').fill('Collecte Magal 2026');
    await createDialog.getByLabel('Montant par participant (FCFA)').fill('5000');
    await createDialog.getByLabel('Collecte obligatoire').check();
    await createDialog.getByLabel('Portée des participants').selectOption('all_active');

    const col1Promise = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/collections') && r.request().method() === 'POST',
    );
    await createDialog.getByRole('button', { name: 'Créer la collecte' }).click();
    const col1Res = await col1Promise;
    expect(col1Res.status()).toBe(201);
    const col1 = (await col1Res.json()).collection;
    expect(col1.effectiveTargetAmount).toBe(15000);
    expect(col1.activeParticipantsCount).toBe(3);

    // 3. Créer une collecte libre sur sélection (selected : Awa uniquement)
    await page.getByRole('button', { name: 'Nouvelle collecte' }).click();
    const createDialog2 = page.getByRole('dialog', { name: 'Nouvelle collecte' });
    await createDialog2.getByLabel('Nom de la collecte').fill('Achat sono');
    await createDialog2.getByLabel('Objectif global (FCFA)').fill('50000');
    await createDialog2.getByLabel('Portée des participants').selectOption('selected');
    await createDialog2.getByLabel(new RegExp(awa.fullName)).check();

    const col2Promise = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/collections') && r.request().method() === 'POST',
    );
    await createDialog2.getByRole('button', { name: 'Créer la collecte' }).click();
    const col2Res = await col2Promise;
    expect(col2Res.status()).toBe(201);
    const col2 = (await col2Res.json()).collection;
    expect(col2.scope).toBe('selected');
    expect(col2.activeParticipantsCount).toBe(1);

    // 4. Ouvrir détail de Collecte Magal 2026 : paiement partiel (3000) puis complet (2000) pour Awa
    const col1Row = page.locator('table tbody tr', { hasText: 'Collecte Magal 2026' });
    await col1Row.getByRole('button', { name: 'Détails' }).click();
    const detail1 = page.getByRole('dialog', { name: 'Collecte Magal 2026' });
    await expect(detail1).toBeVisible();

    await detail1.getByRole('button', { name: 'Enregistrer un paiement' }).click();
    const payModal = page.getByRole('dialog', { name: 'Enregistrer un paiement' });
    await payModal.getByLabel('Membre actif').selectOption(awa.id);
    await payModal.getByLabel('Montant (FCFA)').fill('3000');
    await payModal.getByLabel('Référence de reçu unique').fill('REC-COL-001');

    const pay1Promise = page.waitForResponse(
      (r) => r.url().includes(`/api/v1/collections/${col1.id}/payments`) && r.request().method() === 'POST',
    );
    await payModal.getByRole('button', { name: 'Valider le paiement' }).click();
    const pay1Res = await pay1Promise;
    expect(pay1Res.status()).toBe(201);
    const pay1Body = await pay1Res.json();
    expect(pay1Body.collectionProgress.totalCollected).toBe(3000);
    expect(pay1Body.collectionProgress.progressPercent).toBe(20);
    const colCashEntry1Id = pay1Body.cashEntry.id as string;

    await expect(detail1.getByText(/3\s?000 FCFA/).first()).toBeVisible();
    await expect(detail1.getByText('20 %')).toBeVisible();
    await expect(detail1.locator('table tbody tr', { hasText: awa.fullName }).getByText('Partiel')).toBeVisible();

    // RM-08 doublon de reçu -> 409 RECEIPT_REFERENCE_ALREADY_EXISTS
    await expectApiError(
      await page.request.post(`/api/v1/collections/${col1.id}/payments`, {
        data: { memberId: oumar.id, amount: 5000, receiptReference: 'REC-COL-001' },
      }),
      409,
      'RECEIPT_REFERENCE_ALREADY_EXISTS',
    );
    // RM-07 montant invalide -> 400 VALIDATION_ERROR ; RM-13 membre désactivé -> 400 MEMBER_DISABLED
    for (const badAmount of [0, -500, 125.5]) {
      await expectApiError(
        await page.request.post(`/api/v1/collections/${col1.id}/payments`, {
          data: { memberId: awa.id, amount: badAmount, receiptReference: 'REC-BAD-COL' },
        }),
        400,
        'VALIDATION_ERROR',
      );
    }
    await expectApiError(
      await page.request.post(`/api/v1/collections/${col1.id}/payments`, {
        data: { memberId: disabledMember.id, amount: 5000, receiptReference: 'REC-DIS-COL' },
      }),
      400,
      'MEMBER_DISABLED',
    );

    // Second paiement (2000 FCFA) -> Awa passe "Payé" (5000/15000 = 33 %)
    await detail1.getByRole('button', { name: 'Enregistrer un paiement' }).click();
    const payModal2 = page.getByRole('dialog', { name: 'Enregistrer un paiement' });
    await payModal2.getByLabel('Membre actif').selectOption(awa.id);
    await payModal2.getByLabel('Montant (FCFA)').fill('2000');
    await payModal2.getByLabel('Référence de reçu unique').fill('REC-COL-002');
    const pay2Promise = page.waitForResponse(
      (r) => r.url().includes(`/api/v1/collections/${col1.id}/payments`) && r.request().method() === 'POST',
    );
    await payModal2.getByRole('button', { name: 'Valider le paiement' }).click();
    const pay2Res = await pay2Promise;
    expect(pay2Res.status()).toBe(201);
    const pay2Body = await pay2Res.json();
    const colPayment2Id = pay2Body.payment.id as string;
    await expect(detail1.locator('table tbody tr', { hasText: awa.fullName }).getByText('Payé', { exact: true })).toBeVisible();
    await expect(detail1.getByText('33 %')).toBeVisible();

    // Paiement pour Oumar via API pour vérifier l'isolation dans l'espace membre d'Awa
    expect(
      (
        await page.request.post(`/api/v1/collections/${col1.id}/payments`, {
          data: { memberId: oumar.id, amount: 5000, receiptReference: 'REC-COL-003' },
        })
      ).status(),
    ).toBe(201);
    await detail1.getByRole('button', { name: 'Fermer' }).click();

    // 5. Espace membre d'Awa (/my-space -> onglet Collectes) : uniquement ses propres données (L3-05 / RM-05)
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginAndChangePassword(memberPage, {
        phone: awa.phone,
        temporaryPassword: awa.temporaryPassword,
        newPassword: 'AwaPassword2026!',
      });
      await expect(memberPage).toHaveURL(/\/my-space$/);

      const meColPromise = memberPage.waitForResponse(
        (r) => r.url().endsWith('/api/v1/collections/me') && r.request().method() === 'GET',
      );
      await memberPage.getByRole('tab', { name: 'Collectes' }).click();
      const meColRes = await meColPromise;
      expect(meColRes.status()).toBe(200);
      const meColRaw = await meColRes.text();
      expect(meColRaw).toContain('REC-COL-001');
      expect(meColRaw).toContain('REC-COL-002');
      expect(meColRaw).not.toContain('REC-COL-003');
      expect(meColRaw).not.toContain(oumar.fullName);

      const panel = memberPage.getByRole('tabpanel');
      await expect(panel.getByText('Collecte Magal 2026')).toBeVisible();
      await expect(panel.getByText('Achat sono')).toBeVisible();
      await expect(panel.getByText('REC-COL-001')).toBeVisible();
      await expect(panel.getByText('REC-COL-003')).toHaveCount(0);

      await expectApiError(await memberPage.request.get('/api/v1/collections'), 403, 'FORBIDDEN');
      await expectApiError(
        await memberPage.request.get(`/api/v1/collections/${col1.id}`),
        403,
        'FORBIDDEN',
      );
    } finally {
      await memberCtx.close();
    }

    // 6. Clôture définitive RM-12 / Q3 sur "Achat sono"
    await page.locator('table tbody tr', { hasText: 'Achat sono' }).getByRole('button', { name: 'Détails' }).click();
    const detail2 = page.getByRole('dialog', { name: 'Achat sono' });
    await detail2.getByRole('button', { name: 'Clôturer la collecte' }).click();
    const closeDialog = page.getByRole('dialog', { name: 'Clôturer la collecte' });
    const closePromise = page.waitForResponse(
      (r) => r.url().includes(`/api/v1/collections/${col2.id}/close`) && r.request().method() === 'POST',
    );
    await closeDialog.getByRole('button', { name: 'Confirmer la clôture définitive' }).click();
    expect((await closePromise).status()).toBe(200);

    await expect(detail2.getByRole('button', { name: 'Enregistrer un paiement' })).toHaveCount(0);
    await expect(detail2.getByText(/aucun nouveau paiement/i)).toBeVisible();
    await detail2.getByRole('button', { name: 'Fermer' }).click();

    await expectApiError(
      await page.request.post(`/api/v1/collections/${col2.id}/payments`, {
        data: { memberId: awa.id, amount: 1000, receiptReference: 'REC-COL-CLOSED' },
      }),
      409,
      'COLLECTION_CLOSED',
    );
    await expectApiError(
      await page.request.post(`/api/v1/collections/${col2.id}/close`),
      409,
      'COLLECTION_ALREADY_CLOSED',
    );

    // 7. RM-09 immuabilité + Q4 annulation couplée depuis /cash -> progression recalculée
    for (const method of ['put', 'patch', 'delete'] as const) {
      await expectApiError(
        await page.request[method](`/api/v1/cash/entries/${colCashEntry1Id}`, { data: { amount: 1 } }),
        405,
        'METHOD_NOT_ALLOWED',
      );
    }

    await page.locator('aside').getByRole('link', { name: 'Caisse' }).click();
    await expect(page).toHaveURL(/\/cash$/);
    await page.getByLabel('Type d’écriture').selectOption('collection');

    const cancelRes = await cancelCashEntryViaUI(page, 'REC-COL-002', 'Erreur double encaissement');
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body.cancelledCollectionPaymentId).toBe(colPayment2Id);
    await expect(
      page.getByText(/Le paiement de collecte lié a été annulé et la progression recalculée/i),
    ).toBeVisible();

    // Vérifier recalcul côté serveur & UI sur Collecte Magal 2026 (10000 - 2000 = 8000 FCFA, Awa repasse Partiel)
    const afterDetail = await (await page.request.get(`/api/v1/collections/${col1.id}`)).json();
    expect(afterDetail.collection.totalCollected).toBe(8000);
    const awaPart = afterDetail.participants.find((p: any) => p.memberId === awa.id);
    expect(awaPart.status).toBe('partial');
    expect(awaPart.paidAmount).toBe(3000);
    const cancelledPay = afterDetail.payments.find((p: any) => p.id === colPayment2Id);
    expect(cancelledPay.status).toBe('cancelled');
    expect(cancelledPay.cancellationReason).toBe('Erreur double encaissement');

    await page.locator('aside').getByRole('link', { name: 'Collectes' }).click();
    await page.locator('table tbody tr', { hasText: 'Collecte Magal 2026' }).getByRole('button', { name: 'Détails' }).click();
    const reopened = page.getByRole('dialog', { name: 'Collecte Magal 2026' });
    await expect(reopened.getByText(/8\s?000 FCFA/).first()).toBeVisible();
    await expect(reopened.getByText(/Annulé : Erreur double encaissement/)).toBeVisible();
  });
});
