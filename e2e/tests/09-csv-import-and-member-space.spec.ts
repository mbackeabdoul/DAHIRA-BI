import { test, expect } from '@playwright/test';
import { countMembersByDahira, disconnectDb, resetTestDatabase } from '../helpers/db';
import { loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 09 — Import CSV 3 étapes, remise unique secrets et Espace membre 3 onglets (RM-03, RM-05, RM-06, Q2, Q4)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L2-10..L2-12: modèle CSV, aperçu sans écriture DB, confirmation partielle Q4 en no-store, changement MDP obligatoire RM-03 et 3 onglets /my-space sans fuite nominative RM-05', async ({
    browser,
    page,
  }) => {
    // 0. Créer une autre dahira B dont le numéro 773999999 existe déjà sur la plateforme (test RM-06 cross-dahira)
    const otherCtx = await browser.newContext();
    try {
      const otherPage = await otherCtx.newPage();
      const regB = await registerDahiraViaUI(otherPage, {
        name: 'Dahira Externe RM06',
        city: 'Saint-Louis',
        fullName: 'Chef Externe',
        phone: '773999999',
        password: 'OtherPassword2026!',
      });
      expect(regB.status()).toBe(201);
    } finally {
      await otherCtx.close();
    }

    // 1. Inscription dahira principale A (Dieuwrigne)
    const regA = await registerDahiraViaUI(page, {
      name: 'Dahira Import & Espace',
      city: 'Thiès',
      fullName: 'Serigne Fallou',
      phone: '773000001',
      password: 'ChefPassword2026!',
    });
    expect(regA.status()).toBe(201);
    const regABody = await regA.json();
    const dahiraAId = regABody.dahira.id as string;
    const chefMemberId = regABody.member.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    // Configurer Sass et créer une écriture nominative confidentielle + dépense pour vérifier la synthèse Q2 plus tard
    const cfgRes = await page.request.put('/api/v1/sass/config', {
      data: { monthlyAmount: 2500, dueDay: 10, lateThresholdMonths: 2 },
    });
    expect(cfgRes.status()).toBe(200);

    const manInRes = await page.request.post('/api/v1/cash/entries/in', {
      data: {
        amount: 20000,
        label: 'Don confidentiel nominatif Serigne Fallou',
        receiptReference: 'REC-SECRET-999',
      },
    });
    expect(manInRes.status()).toBe(201);

    const expRes = await page.request.post('/api/v1/cash/entries/out', {
      data: {
        amount: 5000,
        category: 'utilities',
        label: 'Facture confidentielle eau',
        receiptReference: 'DEP-SECRET-888',
      },
    });
    expect(expRes.status()).toBe(201);

    // 2. Téléchargement du modèle CSV (GET /api/v1/members/import/template -> 200)
    const tplRes = await page.request.get('/api/v1/members/import/template');
    expect(tplRes.status()).toBe(200);
    expect(tplRes.headers()['content-type']).toContain('text/csv');
    const tplText = await tplRes.text();
    expect(tplText).toContain('nom_complet,telephone,date_adhesion');

    // Rejet d'un CSV sans colonne obligatoire -> 400 INVALID_CSV
    const invalidCsvRes = await page.request.post('/api/v1/members/import/preview', {
      data: { csvContent: 'nom_complet,date_adhesion\nTest,2026-01-01' },
    });
    expect(invalidCsvRes.status()).toBe(400);
    expect((await invalidCsvRes.json()).code).toBe('INVALID_CSV');

    // 3. Ouvrir la modale Import CSV 3 étapes sur /members
    const countBeforePreview = await countMembersByDahira(dahiraAId);
    expect(countBeforePreview).toBe(1);

    await page.getByRole('button', { name: 'Importer CSV' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('heading', { name: 'Importer des membres (CSV)' })).toBeVisible();
    await expect(modal.getByText(/Étape 1 sur 3/)).toBeVisible();

    // Déclencher le bouton "Télécharger le modèle CSV" dans l'UI -> 200
    const tplUiPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/members/import/template') && r.request().method() === 'GET',
    );
    await modal.getByRole('button', { name: 'Télécharger le modèle CSV' }).click();
    expect((await tplUiPromise).status()).toBe(200);

    // Saisir un CSV mixte : 2 valides (dont 1 sans date_adhesion) + 1 erreur format + 1 doublon interne + 1 doublon RM-06 autre dahira
    const csvPayload = [
      'nom_complet,telephone,date_adhesion',
      'Aminata Importee,773000101,2026-01-15',
      'Mamadou SansDate,773000102,',
      'Format Invalide,123,2026-01-15',
      'Doublon Interne,773000101,2026-01-15',
      'Doublon Plateforme,773999999,2026-01-15',
    ].join('\n');

    await modal.getByLabel('Coller le contenu CSV').fill(csvPayload);

    const previewPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/members/import/preview') && r.request().method() === 'POST',
    );
    await modal.getByRole('button', { name: 'Analyser et prévisualiser' }).click();
    const previewRes = await previewPromise;
    expect(previewRes.status()).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.summary).toEqual({
      totalRows: 5,
      validCount: 2,
      errorCount: 3,
    });

    // Étape 2 : aperçu ligne par ligne sans écriture DB
    await expect(modal.getByText(/Étape 2 sur 3/)).toBeVisible();
    const previewTable = modal.locator('table');
    await expect(previewTable.getByText('Aminata Importee')).toBeVisible();
    await expect(previewTable.getByText('Mamadou SansDate')).toBeVisible();
    await expect(previewTable.getByText('Doublon Plateforme')).toBeVisible();

    const countAfterPreview = await countMembersByDahira(dahiraAId);
    expect(countAfterPreview).toBe(1); // Zéro création DB à la prévisualisation

    // 4. Étape 3 : Confirmation partielle Q4 avec Cache-Control: no-store
    const confirmPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/members/import/confirm') && r.request().method() === 'POST',
    );
    await modal.getByRole('button', { name: /Confirmer l’import \(2 membres\)/ }).click();
    const confirmRes = await confirmPromise;
    expect(confirmRes.status()).toBe(201);
    expect(confirmRes.headers()['cache-control']).toContain('no-store');

    const confirmRaw = await confirmRes.text();
    expect(confirmRaw).not.toContain('passwordHash');
    expect(confirmRaw).not.toContain('password_hash');

    const confirmBody = JSON.parse(confirmRaw);
    expect(confirmBody.summary).toEqual({
      totalRows: 5,
      createdCount: 2,
      skippedCount: 3,
    });
    expect(confirmBody.created).toHaveLength(2);
    expect(confirmBody.skipped).toHaveLength(3);

    const aminataCreated = confirmBody.created.find(
      (c: any) => c.member.fullName === 'Aminata Importee',
    );
    const mamadouCreated = confirmBody.created.find(
      (c: any) => c.member.fullName === 'Mamadou SansDate',
    );
    expect(aminataCreated.temporaryPassword).toBeTruthy();
    expect(mamadouCreated.temporaryPassword).toBeTruthy();
    expect(mamadouCreated.member.memberNumber).toBeTruthy();
    expect(mamadouCreated.member.joinedAt).toBeTruthy();

    // Vérification affichage unique dans Étape 3
    await expect(modal.getByText(/Étape 3 sur 3/)).toBeVisible();
    await expect(modal.getByText('Affichés une seule fois')).toBeVisible();
    const resultTable = modal.locator('table');
    await expect(resultTable.getByText(aminataCreated.temporaryPassword)).toBeVisible();
    await expect(resultTable.getByText(mamadouCreated.temporaryPassword)).toBeVisible();
    await expect(modal.getByText(/Lignes ignorées \(3\)/)).toBeVisible();

    // Aucun secret CSV stocké dans localStorage/sessionStorage
    const storageDuringModal = await page.evaluate(() => ({
      ls: JSON.stringify(window.localStorage),
      ss: JSON.stringify(window.sessionStorage),
    }));
    expect(storageDuringModal.ls).not.toContain(aminataCreated.temporaryPassword);
    expect(storageDuringModal.ss).not.toContain(aminataCreated.temporaryPassword);

    // Fermer la modale -> disparition totale des mots de passe temporaires
    await modal.getByRole('button', { name: 'J’ai enregistré les mots de passe — Fermer' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(aminataCreated.temporaryPassword)).toHaveCount(0);
    await expect(page.getByText(mamadouCreated.temporaryPassword)).toHaveCount(0);

    // Impossible de relire le mot de passe temporaire via GET /members
    const listMembersRaw = await (await page.request.get('/api/v1/members')).text();
    expect(listMembersRaw).not.toContain(aminataCreated.temporaryPassword);
    expect(listMembersRaw).not.toContain('passwordHash');
    expect(listMembersRaw).not.toContain('password_hash');

    // Enregistrer un paiement Sass de 2500 FCFA pour Aminata Importee afin de vérifier l'onglet Mon Sass mensuel
    const aminataPayRes = await page.request.post('/api/v1/sass/payments', {
      data: {
        memberId: aminataCreated.member.id,
        amount: 2500,
        receiptReference: 'REC-AMINATA-01',
      },
    });
    expect(aminataPayRes.status()).toBe(201);

    // 5. Connexion du membre importé (Aminata) dans un nouveau contexte navigateur
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      const loginRes = await loginDahiraViaUI(memberPage, {
        phone: '773000101',
        password: aminataCreated.temporaryPassword,
      });
      expect(loginRes.status()).toBe(200);
      const loginBody = await loginRes.json();
      expect(loginBody.account.mustChangePassword).toBe(true);

      // Écran forcé de changement de mot de passe (RM-03)
      await expect(
        memberPage.getByRole('heading', { name: 'Changer le mot de passe' }),
      ).toBeVisible();
      await expect(
        memberPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();

      // Avant changement de mot de passe : 403 PASSWORD_CHANGE_REQUIRED sur Sass et Synthèse caisse
      const blockedSass = await memberPage.request.get('/api/v1/sass/me');
      expect(blockedSass.status()).toBe(403);
      expect((await blockedSass.json()).code).toBe('PASSWORD_CHANGE_REQUIRED');

      const blockedCash = await memberPage.request.get('/api/v1/cash/summary');
      expect(blockedCash.status()).toBe(403);
      expect((await blockedCash.json()).code).toBe('PASSWORD_CHANGE_REQUIRED');

      // Changement obligatoire du mot de passe -> 204 -> /my-space
      await memberPage.getByLabel('Mot de passe actuel').fill(aminataCreated.temporaryPassword);
      await memberPage
        .getByLabel('Nouveau mot de passe (8 caractères minimum)')
        .fill('AminataNewPass2026!');
      await memberPage.getByLabel('Confirmer le nouveau mot de passe').fill('AminataNewPass2026!');

      const chPwdPromise = memberPage.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/password/change') && r.request().method() === 'POST',
      );
      await memberPage.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      expect((await chPwdPromise).status()).toBe(204);

      await expect(memberPage).toHaveURL(/\/my-space$/);

      // 6. Vérifier les 3 onglets de /my-space
      // Onglet 1 : Ma fiche & Sécurité
      await expect(memberPage.getByRole('heading', { name: 'Ma fiche personnelle' })).toBeVisible();
      await expect(memberPage.getByRole('tabpanel').getByText('Aminata Importee')).toBeVisible();

      // Onglet 2 : Mon Sass mensuel
      await memberPage.getByRole('tab', { name: 'Mon Sass mensuel' }).click();
      await expect(memberPage.getByRole('heading', { name: 'Mon Sass mensuel' })).toBeVisible();
      await expect(memberPage.getByText('À jour').first()).toBeVisible();
      await expect(memberPage.locator('table').getByText('REC-AMINATA-01')).toBeVisible();

      // Onglet 3 : Synthèse caisse (Q2 : totaux agrégés uniquement, aucune écriture nominative)
      const summaryPromise = memberPage.waitForResponse(
        (r) => r.url().includes('/api/v1/cash/summary') && r.request().method() === 'GET',
      );
      await memberPage.getByRole('tab', { name: 'Synthèse caisse' }).click();
      const summaryRes = await summaryPromise;
      expect(summaryRes.status()).toBe(200);
      const summaryRaw = await summaryRes.text();
      const summaryBody = JSON.parse(summaryRaw);

      // Solde = 20000 (manIn) + 2500 (Sass Aminata) - 5000 (expense) = 17500 FCFA
      expect(summaryBody).toMatchObject({
        monthlyTotalIn: 22500,
        monthlyTotalOut: 5000,
        balance: 17500,
      });
      // Aucune donnée nominative ni référence de reçu ni écriture dans /cash/summary
      expect(Object.keys(summaryBody).sort()).toEqual([
        'balance',
        'month',
        'monthlyTotalIn',
        'monthlyTotalOut',
      ]);
      expect(summaryRaw).not.toContain('REC-SECRET-999');
      expect(summaryRaw).not.toContain('Serigne Fallou');
      expect(summaryRaw).not.toContain('Don confidentiel');

      await expect(memberPage.getByRole('heading', { name: 'Synthèse de la caisse' })).toBeVisible();
      await expect(memberPage.getByText(/17\s?500 FCFA/)).toBeVisible();
      await expect(memberPage.getByText(/22\s?500 FCFA/)).toBeVisible();
      await expect(memberPage.getByText(/5\s?000 FCFA/)).toBeVisible();
      await expect(
        memberPage.getByText('Totaux globaux uniquement — aucune écriture nominative'),
      ).toBeVisible();
      await expect(memberPage.getByText('REC-SECRET-999')).toHaveCount(0);
      await expect(memberPage.getByText('Don confidentiel nominatif Serigne Fallou')).toHaveCount(0);

      // 7. RM-05 / RM-04 : Refus 403 FORBIDDEN sur /cash/entries, /sass/members/:autreId, /sass/overview et /members/import/*
      const forbiddenLedger = await memberPage.request.get('/api/v1/cash/entries');
      expect(forbiddenLedger.status()).toBe(403);
      expect((await forbiddenLedger.json()).code).toBe('FORBIDDEN');

      const forbiddenOtherSass = await memberPage.request.get(
        `/api/v1/sass/members/${chefMemberId}`,
      );
      expect(forbiddenOtherSass.status()).toBe(403);
      expect((await forbiddenOtherSass.json()).code).toBe('FORBIDDEN');

      // Mais lecture de sa propre route /sass/members/:propreId est autorisée (200)
      const ownSass = await memberPage.request.get(
        `/api/v1/sass/members/${aminataCreated.member.id}`,
      );
      expect(ownSass.status()).toBe(200);

      const forbiddenOverview = await memberPage.request.get('/api/v1/sass/overview');
      expect(forbiddenOverview.status()).toBe(403);
      expect((await forbiddenOverview.json()).code).toBe('FORBIDDEN');

      const forbiddenImport = await memberPage.request.get('/api/v1/members/import/template');
      expect(forbiddenImport.status()).toBe(403);
      expect((await forbiddenImport.json()).code).toBe('FORBIDDEN');
    } finally {
      await memberCtx.close();
    }
  });
});
