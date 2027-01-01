import { test, expect } from '@playwright/test';
import { backdateSassConfig, disconnectDb, resetTestDatabase } from '../helpers/db';
import { createMemberViaUI, loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

function getDakarYearMonth(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Dakar',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  if (y && m) return `${y}-${m}`;
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function addMonths(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const total = Number.parseInt(yStr, 10) * 12 + (Number.parseInt(mStr, 10) - 1) + delta;
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}`;
}

test.describe('E2E 07 — Sass mensuel : config, paiements, exonérations, RM-07, RM-08, RM-13 & Q5', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L2-01..L2-04: configuration non-rétroactive, validation RM-07, paiements complet/partiel/anticipé, doublon reçu RM-08, exonération + levée, membre désactivé RM-13 vs retard Q5', async ({
    browser,
    page,
  }) => {
    const currentMonth = getDakarYearMonth();
    const nextMonth = addMonths(currentMonth, 1);
    const mMinus1 = addMonths(currentMonth, -1);
    const mMinus3 = addMonths(currentMonth, -3);

    // 1. Inscription d'une dahira (Dieuwrigne)
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Sass Mensuel',
      city: 'Touba',
      fullName: 'Serigne Modou',
      phone: '771000001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    const dahiraId = regBody.dahira.id as string;
    const chefMemberId = regBody.member.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);

    // Aller sur /sass via la sidebar
    await page.locator('aside').getByRole('link', { name: 'Sass mensuel' }).click();
    await expect(page).toHaveURL(/\/sass$/);

    // Bannière non configuré + bouton paiement désactivé
    await expect(page.getByText('Sass mensuel non configuré')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enregistrer un paiement' })).toBeDisabled();

    // Paiement avant configuration -> 400 SASS_NOT_CONFIGURED
    const preCfgPay = await page.request.post('/api/v1/sass/payments', {
      data: {
        memberId: chefMemberId,
        amount: 2000,
        receiptReference: 'REC-PRE-CFG',
      },
    });
    expect(preCfgPay.status()).toBe(400);
    expect((await preCfgPay.json()).code).toBe('SASS_NOT_CONFIGURED');

    // Validation serveur RM-07 et bornes sur PUT /sass/config
    for (const badPayload of [
      { monthlyAmount: 0, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: -2000, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: 1500.5, dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: 'deux mille', dueDay: 10, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 0, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 29, lateThresholdMonths: 2 },
      { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 0 },
    ]) {
      const badCfg = await page.request.put('/api/v1/sass/config', { data: badPayload });
      expect(badCfg.status()).toBe(400);
      expect((await badCfg.json()).code).toBe('VALIDATION_ERROR');
    }

    // 2. Configuration initiale du Sass mensuel via la modale à la demande
    await page.getByRole('button', { name: 'Configurer le Sass' }).click();
    const cfgDialog = page.getByRole('dialog');
    await expect(cfgDialog.getByRole('heading', { name: 'Configurer le Sass mensuel' })).toBeVisible();
    await cfgDialog.getByLabel('Montant mensuel (FCFA)').fill('2000');
    await cfgDialog.getByLabel('Jour limite (1 à 28)').fill('10');
    await cfgDialog.getByLabel('Seuil de retard (mois)').fill('2');

    const cfgPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/config') && r.request().method() === 'PUT',
    );
    await cfgDialog.getByRole('button', { name: 'Enregistrer' }).click();
    const cfgRes = await cfgPromise;
    expect(cfgRes.status()).toBe(200);
    const cfgBody = await cfgRes.json();
    expect(cfgBody.config).toMatchObject({
      monthlyAmount: 2000,
      currentMonthAmount: 2000,
      dueDay: 10,
      lateThresholdMonths: 2,
    });
    await expect(page.getByText('Configuration du Sass mensuel enregistrée.')).toBeVisible();
    await expect(page.getByText(/2\s?000 FCFA/).first()).toBeVisible();

    // 3. Créer un membre actif pour tester paiement partiel + non-rétroactivité
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    const partialMember = await createMemberViaUI(page, {
      fullName: 'Moussa Partiel',
      phone: '771000011',
      joinedAt: `${currentMonth}-01`,
    });
    expect(partialMember.status).toBe(201);
    const partialMemberId = partialMember.body.member.id as string;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    // Retour sur /sass et paiement partiel (1200 FCFA sur 2000 FCFA)
    await page.locator('aside').getByRole('link', { name: 'Sass mensuel' }).click();
    await expect(page).toHaveURL(/\/sass$/);
    // Note QA (ANO-QA-01) : useCreateMember n'invalide pas ['sass'] malgré staleTime=15s -> reload nécessaire pour poursuivre le parcours
    await page.reload();
    const partialRow = page.getByTestId(`sass-row-${partialMemberId}`);
    await expect(partialRow).toBeVisible();
    await partialRow.getByRole('button', { name: 'Encaisser' }).click();

    const payDialog = page.getByRole('dialog');
    await expect(payDialog.getByRole('heading', { name: 'Enregistrer un paiement Sass' })).toBeVisible();
    await payDialog.getByLabel('Montant (FCFA)').fill('1200');
    await payDialog.getByLabel('Référence de reçu unique').fill('REC-SASS-PART-1');

    const p1Promise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/payments') && r.request().method() === 'POST',
    );
    await payDialog.getByRole('button', { name: 'Valider le paiement' }).click();
    const p1Res = await p1Promise;
    expect(p1Res.status()).toBe(201);
    const p1Body = await p1Res.json();
    expect(p1Body.allocations).toEqual([
      { month: currentMonth, expectedAmount: 2000, allocatedAmount: 1200 },
    ]);
    expect(p1Body.cashEntry.entryType).toBe('sass_monthly');
    expect(p1Body.cashEntry.amount).toBe(1200);
    expect(p1Body.cashEntry.receiptReference).toBe('REC-SASS-PART-1');

    await expect(partialRow.getByText('Partiel')).toBeVisible();
    await expect(partialRow.getByText(/1\s?200 FCFA/)).toBeVisible();
    await expect(partialRow.getByText(/800 FCFA/)).toBeVisible();

    // 4. Modifier le montant mensuel à 3000 FCFA -> non-rétroactif (s'applique uniquement dès nextMonth)
    await page.getByRole('button', { name: 'Configurer le Sass' }).click();
    const cfgDialog2 = page.getByRole('dialog');
    await cfgDialog2.getByLabel('Montant mensuel (FCFA)').fill('3000');
    const cfg2Promise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/config') && r.request().method() === 'PUT',
    );
    await cfgDialog2.getByRole('button', { name: 'Enregistrer' }).click();
    const cfg2Res = await cfg2Promise;
    expect(cfg2Res.status()).toBe(200);
    const cfg2Body = await cfg2Res.json();
    expect(cfg2Body.config).toMatchObject({
      monthlyAmount: 3000,
      currentMonthAmount: 2000,
      nextMonthAmount: 3000,
      nextEffectiveFromMonth: nextMonth,
    });

    // Compléter le paiement de Moussa Partiel avec 800 FCFA -> mois courant passe "À jour" (tarif figé à 2000, pas 3000)
    await partialRow.getByRole('button', { name: 'Encaisser' }).click();
    const payDialog2 = page.getByRole('dialog');
    await expect(payDialog2.getByLabel('Montant (FCFA)')).toHaveValue('800');
    await payDialog2.getByLabel('Référence de reçu unique').fill('REC-SASS-PART-2');
    const p2Promise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/payments') && r.request().method() === 'POST',
    );
    await payDialog2.getByRole('button', { name: 'Valider le paiement' }).click();
    const p2Res = await p2Promise;
    expect(p2Res.status()).toBe(201);
    expect((await p2Res.json()).allocations).toEqual([
      { month: currentMonth, expectedAmount: 2000, allocatedAmount: 800 },
    ]);
    await expect(partialRow.getByText('À jour')).toBeVisible();

    // 5. Backdater la config à M-3 pour tester arriérés + anticipation + retard Q5 + membre désactivé RM-13
    await backdateSassConfig(dahiraId, currentMonth, mMinus3);

    // Créer 4 membres via API (rapide et propre, tout en vérifiant les parcours UI sur /sass)
    const createViaApi = async (fullName: string, phone: string, joinedAt: string) => {
      const r = await page.request.post('/api/v1/members', {
        data: { fullName, phone, joinedAt },
      });
      expect(r.status()).toBe(201);
      return r.json();
    };

    const advMember = await createViaApi('Awa Imputation', '771000012', `${mMinus1}-01T00:00:00.000Z`);
    const lateMember = await createViaApi('Ousmane EnRetard', '771000013', `${mMinus3}-01T00:00:00.000Z`);
    const exemptMember = await createViaApi('Ibrahima Exonere', '771000014', `${currentMonth}-01T00:00:00.000Z`);
    const disabledMember = await createViaApi('Cheikh Desactive', '771000015', `${mMinus3}-01T00:00:00.000Z`);

    // Désactiver Cheikh Desactive
    const disableRes = await page.request.patch(
      `/api/v1/members/${disabledMember.member.id}/status`,
      { data: { status: 'disabled' } },
    );
    expect(disableRes.status()).toBe(200);

    await page.reload();
    await expect(page.getByTestId(`sass-row-${advMember.member.id}`)).toBeVisible();

    // 6. Paiement excédentaire / anticipé pour Awa Imputation : 5500 FCFA
    // Attendu : 2000 sur M-1 + 2000 sur M + 1500 par anticipation sur M+1 (au nouveau tarif 3000)
    const advRow = page.getByTestId(`sass-row-${advMember.member.id}`);
    await advRow.getByRole('button', { name: 'Encaisser' }).click();
    const advDialog = page.getByRole('dialog');
    await advDialog.getByLabel('Montant (FCFA)').fill('5500');
    await advDialog.getByLabel('Référence de reçu unique').fill('REC-SASS-ADV-1');
    const advPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/payments') && r.request().method() === 'POST',
    );
    await advDialog.getByRole('button', { name: 'Valider le paiement' }).click();
    const advRes = await advPromise;
    expect(advRes.status()).toBe(201);
    const advBody = await advRes.json();
    expect(advBody.allocations).toEqual([
      { month: mMinus1, expectedAmount: 2000, allocatedAmount: 2000 },
      { month: currentMonth, expectedAmount: 2000, allocatedAmount: 2000 },
      { month: nextMonth, expectedAmount: 3000, allocatedAmount: 1500 },
    ]);
    expect(advBody.cashEntry.amount).toBe(5500);
    expect(advBody.cashEntry.entryType).toBe('sass_monthly');
    await expect(advRow.getByText('À jour')).toBeVisible();

    // RM-08 : Doublon de reçu via la modale UI -> 409 RECEIPT_REFERENCE_ALREADY_EXISTS
    await page.getByTestId(`sass-row-${lateMember.member.id}`).getByRole('button', { name: 'Encaisser' }).click();
    const dupDialog = page.getByRole('dialog');
    await dupDialog.getByLabel('Montant (FCFA)').fill('2000');
    await dupDialog.getByLabel('Référence de reçu unique').fill('REC-SASS-ADV-1');
    const dupPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/payments') && r.request().method() === 'POST',
    );
    await dupDialog.getByRole('button', { name: 'Valider le paiement' }).click();
    const dupRes = await dupPromise;
    expect(dupRes.status()).toBe(409);
    expect((await dupRes.json()).code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');
    await expect(dupDialog.locator('.bg-red-50')).toBeVisible();
    await dupDialog.getByRole('button', { name: 'Annuler' }).click();

    // RM-07 : Montants invalides sur POST /sass/payments -> 400 VALIDATION_ERROR
    for (const badAmount of [0, -500, 1250.75, 'mille']) {
      const badPay = await page.request.post('/api/v1/sass/payments', {
        data: {
          memberId: lateMember.member.id,
          amount: badAmount,
          receiptReference: 'REC-BAD-AMT',
        },
      });
      expect(badPay.status()).toBe(400);
      expect((await badPay.json()).code).toBe('VALIDATION_ERROR');
    }

    // 7. Vérifier création automatique en caisse des 3 paiements (1200 + 800 + 5500 = 7500 FCFA)
    const cashCheck = await page.request.get('/api/v1/cash/entries?type=sass_monthly');
    expect(cashCheck.status()).toBe(200);
    const cashCheckBody = await cashCheck.json();
    expect(cashCheckBody.balance).toBe(7500);
    expect(cashCheckBody.totals.sassMonthlyIn).toBe(7500);
    expect(cashCheckBody.entries.map((e: any) => e.receiptReference)).toEqual(
      expect.arrayContaining(['REC-SASS-PART-1', 'REC-SASS-PART-2', 'REC-SASS-ADV-1']),
    );

    // 8. Exonération + levée via UI (L2-03)
    const exemptRow = page.getByTestId(`sass-row-${exemptMember.member.id}`);
    await exemptRow.getByRole('button', { name: 'Exonérer' }).click();
    const exDialog = page.getByRole('dialog');
    await expect(exDialog.getByRole('heading', { name: 'Exonérer du Sass mensuel' })).toBeVisible();
    await exDialog.getByLabel('Nombre de mois').fill('2');
    await exDialog.getByLabel('Motif (facultatif)').fill('Situation sociale temporaire');

    const exPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/exemptions') && r.request().method() === 'POST',
    );
    await exDialog.getByRole('button', { name: 'Confirmer l’exonération' }).click();
    const exRes = await exPromise;
    expect(exRes.status()).toBe(201);
    const exBody = await exRes.json();
    expect(exBody.exemptions).toHaveLength(2);

    await expect(exemptRow.getByText('Exonéré')).toBeVisible();
    await expect(exemptRow.getByText(/Situation sociale temporaire/)).toBeVisible();

    // Filtre Exonérés
    await page.getByRole('group', { name: 'Filtrer par statut' }).getByRole('button', { name: 'Exonérés' }).click();
    await expect(page.getByTestId(`sass-row-${exemptMember.member.id}`)).toBeVisible();
    await expect(page.getByTestId(`sass-row-${partialMemberId}`)).toHaveCount(0);

    // Lever l'exonération via UI -> 204
    await page.getByTestId(`sass-row-${exemptMember.member.id}`).getByRole('button', { name: 'Lever' }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog.getByRole('heading', { name: 'Lever l’exonération' })).toBeVisible();
    const delExPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/exemptions/') && r.request().method() === 'DELETE',
    );
    await confirmDialog.getByRole('button', { name: 'Lever l’exonération' }).click();
    expect((await delExPromise).status()).toBe(204);
    await expect(page.getByText('Exonération levée et calcul normal restauré.')).toBeVisible();

    // Revenir au filtre "Tous"
    await page.getByRole('group', { name: 'Filtrer par statut' }).getByRole('button', { name: 'Tous' }).click();

    // 9. RM-13 vs Q5 : Membre désactivé bloqué UI + API (400 MEMBER_DISABLED), membre actif en retard autorisé
    const disabledRow = page.getByTestId(`sass-row-${disabledMember.member.id}`);
    await expect(disabledRow.getByText('Compte désactivé')).toBeVisible();
    await expect(disabledRow.getByRole('button', { name: 'Encaisser' })).toBeDisabled();
    await expect(disabledRow.getByRole('button', { name: 'Exonérer' })).toBeDisabled();

    const disabledPayApi = await page.request.post('/api/v1/sass/payments', {
      data: {
        memberId: disabledMember.member.id,
        amount: 2000,
        receiptReference: 'REC-DISABLED-BLOCK',
      },
    });
    expect(disabledPayApi.status()).toBe(400);
    expect((await disabledPayApi.json()).code).toBe('MEMBER_DISABLED');

    const disabledExApi = await page.request.post('/api/v1/sass/exemptions', {
      data: {
        memberId: disabledMember.member.id,
        months: [currentMonth],
      },
    });
    expect(disabledExApi.status()).toBe(400);
    expect((await disabledExApi.json()).code).toBe('MEMBER_DISABLED');

    // Membre actif en retard (Q5) : badge "En retard de cotisation", peut se connecter ET recevoir un paiement
    const lateRow = page.getByTestId(`sass-row-${lateMember.member.id}`);
    await expect(lateRow.getByText('En retard de cotisation')).toBeVisible();
    await expect(lateRow.getByRole('button', { name: 'Encaisser' })).toBeEnabled();

    // Vérifier qu'Ousmane EnRetard peut toujours se connecter (compte actif, jamais auto-désactivé)
    const lateCtx = await browser.newContext();
    try {
      const latePage = await lateCtx.newPage();
      const lateLoginRes = await loginDahiraViaUI(latePage, {
        phone: '771000013',
        password: lateMember.temporaryPassword,
      });
      expect(lateLoginRes.status()).toBe(200);
    } finally {
      await lateCtx.close();
    }

    // Encaisser un paiement pour le membre en retard -> 201
    await lateRow.getByRole('button', { name: 'Encaisser' }).click();
    const latePayDialog = page.getByRole('dialog');
    await latePayDialog.getByLabel('Montant (FCFA)').fill('2000');
    await latePayDialog.getByLabel('Référence de reçu unique').fill('REC-LATE-OK-1');
    const latePayPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/sass/payments') && r.request().method() === 'POST',
    );
    await latePayDialog.getByRole('button', { name: 'Valider le paiement' }).click();
    expect((await latePayPromise).status()).toBe(201);
  });

  test('Cohérence SPA /members -> /sass : un membre créé sur /members apparaît immédiatement dans le suivi Sass sans rechargement manuel', async ({
    page,
  }) => {
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Fraicheur SPA',
      city: 'Dakar',
      fullName: 'Serigne SPA',
      phone: '771009001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);

    // 1. Visiter /sass une première fois (met en cache TanStack Query ['sass', 'overview'])
    await page.locator('aside').getByRole('link', { name: 'Sass mensuel' }).click();
    await expect(page).toHaveURL(/\/sass$/);
    await expect(page.locator('table').getByText('Serigne SPA')).toBeVisible();

    // 2. Aller sur /members et créer un nouveau membre via l'UI
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    const created = await createMemberViaUI(page, {
      fullName: 'Membre Nouveau SPA',
      phone: '771009002',
    });
    expect(created.status).toBe(201);
    const newMemberId = created.body.member.id as string;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    // 3. Retourner sur /sass par la navigation SPA (sans page.reload()) -> le nouveau membre doit apparaître immédiatement
    await page.locator('aside').getByRole('link', { name: 'Sass mensuel' }).click();
    await expect(page).toHaveURL(/\/sass$/);
    await expect(page.getByTestId(`sass-row-${newMemberId}`)).toBeVisible({ timeout: 10_000 });
  });
});
