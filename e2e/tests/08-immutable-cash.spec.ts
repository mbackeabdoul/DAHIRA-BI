import { test, expect } from '@playwright/test';
import { disconnectDb, getCashEntryById, resetTestDatabase } from '../helpers/db';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 08 — Caisse immuable, dépenses, contre-écritures et annulation couplée Sass (RM-07..11, Q1, Q3)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L2-06..L2-09: solde & totaux agrégés, entrée manuelle, dépense catégorisée & RM-11/Q1, immuabilité RM-09 (405 + absence Modifier/Supprimer), annulation RM-10 et annulation couplée Sass Q3', async ({
    page,
  }) => {
    // 1. Inscription dahira (Dieuwrigne)
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Caisse Immuable',
      city: 'Dakar',
      fullName: 'Cheikh Diop',
      phone: '772000001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);

    // Créer un membre actif + configurer Sass + enregistrer un paiement Sass de 2000 FCFA
    const mRes = await page.request.post('/api/v1/members', {
      data: { fullName: 'Mame Diarra', phone: '772000002' },
    });
    expect(mRes.status()).toBe(201);
    const memberId = (await mRes.json()).member.id as string;

    const cfgRes = await page.request.put('/api/v1/sass/config', {
      data: { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 2 },
    });
    expect(cfgRes.status()).toBe(200);

    const sassPayRes = await page.request.post('/api/v1/sass/payments', {
      data: {
        memberId,
        amount: 2000,
        receiptReference: 'REC-SASS-COUPLE-01',
      },
    });
    expect(sassPayRes.status()).toBe(201);
    const sassPayBody = await sassPayRes.json();
    const sassPaymentId = sassPayBody.payment.id as string;
    const sassCashEntryId = sassPayBody.cashEntry.id as string;

    // 2. Aller sur /cash via la sidebar
    await page.locator('aside').getByRole('link', { name: 'Caisse' }).click();
    await expect(page).toHaveURL(/\/cash$/);
    await expect(page.getByText(/Journal immuable/i).first()).toBeVisible();

    // Solde initial = 2 000 FCFA (Sass mensuel = 2 000 FCFA)
    await expect(page.getByText(/2\s?000 FCFA/).first()).toBeVisible();

    // 3. Enregistrer une entrée manuelle de 15000 FCFA via la modale à la demande -> 201
    await page.getByRole('button', { name: 'Entrée manuelle' }).click();
    const manualDialog = page.getByRole('dialog');
    await expect(
      manualDialog.getByRole('heading', { name: 'Enregistrer une entrée manuelle' }),
    ).toBeVisible();
    await manualDialog.getByLabel('Montant (FCFA)').fill('15000');
    await manualDialog.getByLabel('Libellé').fill('Don libre de soutien');
    await manualDialog.getByLabel('Référence de reçu unique').fill('REC-MAN-001');

    const manInPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/cash/entries/in') && r.request().method() === 'POST',
    );
    await manualDialog.getByRole('button', { name: 'Enregistrer l’entrée' }).click();
    const manInRes = await manInPromise;
    expect(manInRes.status()).toBe(201);
    const manInBody = await manInRes.json();
    const manualEntryId = manInBody.entry.id as string;
    expect(manInBody.balance).toBe(17000);
    await expect(page.getByText(/17\s?000 FCFA/).first()).toBeVisible();

    // RM-08 doublon reçu sur entrée manuelle -> 409 RECEIPT_REFERENCE_ALREADY_EXISTS
    const dupManRes = await page.request.post('/api/v1/cash/entries/in', {
      data: { amount: 1000, label: 'Doublon', receiptReference: 'REC-MAN-001' },
    });
    expect(dupManRes.status()).toBe(409);
    expect((await dupManRes.json()).code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');

    // RM-07 montant invalide -> 400 VALIDATION_ERROR
    for (const badAmount of [0, -1000, 500.25, 'mille']) {
      const badIn = await page.request.post('/api/v1/cash/entries/in', {
        data: { amount: badAmount, label: 'Test', receiptReference: 'REC-BAD-IN' },
      });
      expect(badIn.status()).toBe(400);
      expect((await badIn.json()).code).toBe('VALIDATION_ERROR');
    }

    // 4. Dépense > solde via la modale UI -> 409 INSUFFICIENT_BALANCE (RM-11 / Q1)
    await page.getByRole('button', { name: 'Enregistrer une dépense' }).click();
    const expDialog = page.getByRole('dialog');
    await expect(expDialog.getByRole('heading', { name: 'Enregistrer une dépense' })).toBeVisible();
    await expDialog.getByLabel('Montant (FCFA)').fill('17001');
    await expDialog.getByLabel('Catégorie de dépense').selectOption('event_logistics');
    await expDialog.getByLabel('Libellé / motif').fill('Dépense excessive');
    await expDialog.getByLabel('Référence de reçu / pièce unique').fill('DEP-TOO-HIGH');

    const tooHighPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/cash/entries/out') && r.request().method() === 'POST',
    );
    await expDialog.getByRole('button', { name: 'Enregistrer la dépense' }).click();
    const tooHighRes = await tooHighPromise;
    expect(tooHighRes.status()).toBe(409);
    expect((await tooHighRes.json()).code).toBe('INSUFFICIENT_BALANCE');
    await expect(expDialog.locator('.bg-red-50')).toBeVisible();

    // 5. Corriger le montant dans la même modale : dépense valide de 7000 FCFA -> 201, solde = 10000 FCFA
    await expDialog.getByLabel('Montant (FCFA)').fill('7000');
    await expDialog.getByLabel('Libellé / motif').fill('Location sonorisation');
    await expDialog.getByLabel('Référence de reçu / pièce unique').fill('DEP-2026-001');

    const expPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/cash/entries/out') && r.request().method() === 'POST',
    );
    await expDialog.getByRole('button', { name: 'Enregistrer la dépense' }).click();
    const expRes = await expPromise;
    expect(expRes.status()).toBe(201);
    expect((await expRes.json()).balance).toBe(10000);
    await expect(page.getByText(/10\s?000 FCFA/).first()).toBeVisible();

    // Vérifier les totaux agrégés côté API : sassMonthlyIn=2000, manualIn=15000, expensesOut=7000, balance=10000
    const ledgerRes = await page.request.get('/api/v1/cash/entries');
    expect(ledgerRes.status()).toBe(200);
    const ledgerBody = await ledgerRes.json();
    expect(ledgerBody.balance).toBe(10000);
    expect(ledgerBody.totals).toMatchObject({
      sassMonthlyIn: 2000,
      manualIn: 15000,
      totalIn: 17000,
      expensesOut: 7000,
    });

    // 6. RM-09 : Aucune action Modifier / Supprimer dans l'UI + 405 METHOD_NOT_ALLOWED sur PUT/PATCH/DELETE
    const table = page.locator('table');
    await expect(table.getByRole('button', { name: /modifier|éditer|supprimer/i })).toHaveCount(0);

    const beforeEntry = await getCashEntryById(manualEntryId);
    for (const method of ['put', 'patch', 'delete'] as const) {
      const mRes405 = await page.request[method](`/api/v1/cash/entries/${manualEntryId}`, {
        data: { amount: 1, label: 'Tampered' },
      });
      expect(mRes405.status()).toBe(405);
      expect((await mRes405.json()).code).toBe('METHOD_NOT_ALLOWED');
    }
    const afterEntry = await getCashEntryById(manualEntryId);
    expect(afterEntry).toEqual(beforeEntry);

    // 7. RM-10 : Annulation sans motif refusée (400 VALIDATION_ERROR) + annulation motivée via modale UI (201)
    const noReasonRes = await page.request.post(`/api/v1/cash/entries/${manualEntryId}/cancel`, {
      data: { reason: '   ' },
    });
    expect(noReasonRes.status()).toBe(400);
    expect((await noReasonRes.json()).code).toBe('VALIDATION_ERROR');

    // Ouvrir la modale d'annulation sur la dépense DEP-2026-001 (pour garder un solde suffisant avant d'annuler Sass)
    const depRow = table.locator('tbody tr', { hasText: 'DEP-2026-001' });
    await expect(depRow).toBeVisible();
    await depRow.getByRole('button', { name: 'Annuler' }).click();

    const cancelDialog = page.getByRole('dialog');
    await expect(
      cancelDialog.getByRole('heading', { name: 'Annuler par contre-écriture' }),
    ).toBeVisible();

    // Tenter de soumettre motif vide dans la modale -> bloqué avec message explicite
    await cancelDialog.getByRole('button', { name: 'Confirmer l’annulation' }).click();
    await expect(cancelDialog.getByText('Le motif d’annulation est obligatoire.')).toBeVisible();

    // Saisir un motif valide -> 201 + contre-écriture + solde remonte à 17 000 FCFA
    await cancelDialog
      .getByLabel('Motif d’annulation (obligatoire)')
      .fill('Facture annulée par le prestataire');
    const cancelDepPromise = page.waitForResponse(
      (r) => r.url().includes('/cancel') && r.request().method() === 'POST',
    );
    await cancelDialog.getByRole('button', { name: 'Confirmer l’annulation' }).click();
    const cancelDepRes = await cancelDepPromise;
    expect(cancelDepRes.status()).toBe(201);
    const cancelDepBody = await cancelDepRes.json();
    expect(cancelDepBody.balance).toBe(17000);
    const depEntryId = cancelDepBody.cancelledEntryId as string;
    const reversalEntryId = cancelDepBody.reversalEntry.id as string;
    expect(cancelDepBody.reversalEntry.entryType).toBe('reversal');
    expect(cancelDepBody.reversalEntry.receiptReference).toContain('ANN-DEP-2026-001');

    // Double annulation -> 409 ALREADY_CANCELLED (RM-10)
    const doubleCancel = await page.request.post(`/api/v1/cash/entries/${depEntryId}/cancel`, {
      data: { reason: 'Deuxième tentative' },
    });
    expect(doubleCancel.status()).toBe(409);
    expect((await doubleCancel.json()).code).toBe('ALREADY_CANCELLED');

    // Annulation d'une contre-écriture -> 409 CANNOT_CANCEL_REVERSAL (RM-10)
    const cancelReversal = await page.request.post(
      `/api/v1/cash/entries/${reversalEntryId}/cancel`,
      { data: { reason: 'Tentative sur contre-écriture' } },
    );
    expect(cancelReversal.status()).toBe(409);
    expect((await cancelReversal.json()).code).toBe('CANNOT_CANCEL_REVERSAL');

    // Vérifier dans la table que l'écriture originale porte "Annulée" et la contre-écriture n'a pas de bouton "Annuler"
    await expect(depRow.getByText('Annulée', { exact: true })).toBeVisible();
    const revRow = table.locator('tbody tr', { hasText: 'ANN-DEP-2026-001' });
    await expect(revRow).toBeVisible();
    await expect(revRow.getByRole('button', { name: 'Annuler' })).toHaveCount(0);

    // 8. Q3 : Annulation couplée d'une entrée Sass mensuel -> annule le SassPayment lié et recalcule immédiatement le statut Sass
    // Avant annulation, Mame Diarra est "up_to_date"
    const sassBefore = await page.request.get(`/api/v1/sass/members/${memberId}`);
    expect(sassBefore.status()).toBe(200);
    const sassBeforeBody = await sassBefore.json();
    expect(sassBeforeBody.sassStatus).toBe('up_to_date');

    // Ouvrir la modale Annuler sur REC-SASS-COUPLE-01
    const sassEntryRow = table.locator('tbody tr', { hasText: 'REC-SASS-COUPLE-01' });
    await expect(sassEntryRow).toBeVisible();
    await sassEntryRow.getByRole('button', { name: 'Annuler' }).click();

    const cancelSassDialog = page.getByRole('dialog');
    await expect(
      cancelSassDialog.getByText(/écriture liée à un paiement Sass/i),
    ).toBeVisible();
    await cancelSassDialog
      .getByLabel('Motif d’annulation (obligatoire)')
      .fill('Erreur de membre sélectionné');

    const cancelSassPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/v1/cash/entries/${sassCashEntryId}/cancel`) &&
        r.request().method() === 'POST',
    );
    await cancelSassDialog.getByRole('button', { name: 'Confirmer l’annulation' }).click();
    const cancelSassRes = await cancelSassPromise;
    expect(cancelSassRes.status()).toBe(201);
    const cancelSassBody = await cancelSassRes.json();
    expect(cancelSassBody.cancelledSassPaymentId).toBe(sassPaymentId);
    expect(cancelSassBody.balance).toBe(15000);

    await expect(
      page.getByText(/Le paiement Sass lié a été annulé et les échéances recalculées/i),
    ).toBeVisible();

    // Vérifier immédiatement côté serveur que le statut Sass du membre a été recalculé (n'est plus "up_to_date")
    const sassAfter = await page.request.get(`/api/v1/sass/members/${memberId}`);
    expect(sassAfter.status()).toBe(200);
    const sassAfterBody = await sassAfter.json();
    expect(sassAfterBody.sassStatus).not.toBe('up_to_date');
    expect(sassAfterBody.payments[0].status).toBe('cancelled');
    expect(sassAfterBody.payments[0].cancellationReason).toBe('Erreur de membre sélectionné');

    // Vérifier également dans l'UI /sass que Mame Diarra n'est plus "À jour"
    await page.locator('aside').getByRole('link', { name: 'Sass mensuel' }).click();
    const mameRow = page.getByTestId(`sass-row-${memberId}`);
    await expect(mameRow).toBeVisible();
    await expect(mameRow.getByText('À jour')).toHaveCount(0);
    await expect(mameRow.getByText(/0 FCFA/).first()).toBeVisible();
  });
});
