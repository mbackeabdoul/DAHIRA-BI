import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase, runInitSuperAdminCli } from '../helpers/db';
import { inputByLabel, loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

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

test.describe('E2E 10 — Sécurité Lot 2 : permissions & révocation (RM-04), isolation multi-dahiras (RM-15), suspension (RM-16), super admin (RM-18) & cache hors ligne', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L2-13: 401 non auth, matrice finances:manage vs members:manage + révocation immédiate RM-04, isolation 404 RM-15, suspension 403 RM-16, étanchéité super admin 403 RM-18 et cache hors ligne', async ({
    browser,
    page,
  }) => {
    const currentMonth = getDakarYearMonth();

    // 0. Non authentifié -> 401 (et jamais 403) sur les routes Lot 2
    const unauthCtx = await browser.newContext();
    try {
      for (const [method, url] of [
        ['get', '/api/v1/sass/config'],
        ['get', '/api/v1/sass/overview'],
        ['get', '/api/v1/sass/me'],
        ['get', '/api/v1/cash/summary'],
        ['get', '/api/v1/cash/entries'],
        ['get', '/api/v1/members/import/template'],
      ] as const) {
        const res = await unauthCtx.request[method](url);
        expect(res.status()).toBe(401);
      }
    } finally {
      await unauthCtx.close();
    }

    // 1. Créer Dahira A (Dieuwrigne A) + config Sass + entrée manuelle + paiement
    const regA = await registerDahiraViaUI(page, {
      name: 'Dahira Secu A',
      city: 'Touba',
      fullName: 'Chef A',
      phone: '775000001',
      password: 'ChefAPassword2026!',
    });
    expect(regA.status()).toBe(201);
    const regABody = await regA.json();
    const dahiraAId = regABody.dahira.id as string;
    const chefAMemberId = regABody.member.id as string;

    expect(
      (
        await page.request.put('/api/v1/sass/config', {
          data: { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 2 },
        })
      ).status(),
    ).toBe(200);

    const entryARes = await page.request.post('/api/v1/cash/entries/in', {
      data: {
        amount: 25000,
        label: 'Entrée confidentielle Dahira A',
        receiptReference: 'REC-SHARED-REF-001',
      },
    });
    expect(entryARes.status()).toBe(201);
    const entryAId = (await entryARes.json()).entry.id as string;

    // 2. Créer Trésorier (finances:manage seul) et Secrétaire (members:manage seul) dans Dahira A
    const rolesRes = await page.request.get('/api/v1/roles');
    expect(rolesRes.status()).toBe(200);
    const roles = (await rolesRes.json()).roles as Array<{
      id: string;
      code: string | null;
      name: string;
    }>;
    const tresorierRole = roles.find((r) => r.code === 'tresorier');
    const secretaireRole = roles.find((r) => r.code === 'secretaire');
    expect(tresorierRole).toBeTruthy();
    expect(secretaireRole).toBeTruthy();

    const tresoCreated = await (
      await page.request.post('/api/v1/members', {
        data: { fullName: 'Moussa Tresorier', phone: '775000002' },
      })
    ).json();
    const secCreated = await (
      await page.request.post('/api/v1/members', {
        data: { fullName: 'Fatou Secretaire', phone: '775000003' },
      })
    ).json();

    expect(
      (
        await page.request.put(
          `/api/v1/roles/${tresorierRole!.id}/members/${tresoCreated.member.id}`,
        )
      ).status(),
    ).toBe(204);
    expect(
      (
        await page.request.put(
          `/api/v1/roles/${secretaireRole!.id}/members/${secCreated.member.id}`,
        )
      ).status(),
    ).toBe(204);

    // 3. Vérifier la matrice permissions côté Trésorier (finances:manage = OK, members:manage = 403) + révocation immédiate RM-04
    const tresoCtx = await browser.newContext();
    try {
      const tresoPage = await tresoCtx.newPage();
      expect(
        (
          await loginDahiraViaUI(tresoPage, {
            phone: '775000002',
            password: tresoCreated.temporaryPassword,
          })
        ).status(),
      ).toBe(200);

      // Changement obligatoire de mot de passe
      await tresoPage.getByLabel('Mot de passe actuel').fill(tresoCreated.temporaryPassword);
      await tresoPage
        .getByLabel('Nouveau mot de passe (8 caractères minimum)')
        .fill('TresoPass2026!');
      await tresoPage.getByLabel('Confirmer le nouveau mot de passe').fill('TresoPass2026!');
      await tresoPage.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();

      // Redirigé par défaut vers /dashboard (Q6 — responsable avec ≥ 1 permission)
      await expect(tresoPage).toHaveURL(/\/dashboard$/);
      await expect(tresoPage.locator('aside').getByRole('link', { name: 'Sass mensuel' })).toBeVisible();
      await expect(tresoPage.locator('aside').getByRole('link', { name: 'Caisse' })).toBeVisible();
      await expect(tresoPage.locator('aside').getByRole('link', { name: 'Membres' })).toHaveCount(0);

      // Accès autorisés finances:manage
      expect((await tresoPage.request.get('/api/v1/sass/overview')).status()).toBe(200);
      expect((await tresoPage.request.get('/api/v1/cash/entries')).status()).toBe(200);

      // Accès refusés members:manage (Import CSV) -> 403 FORBIDDEN
      for (const res of [
        await tresoPage.request.get('/api/v1/members/import/template'),
        await tresoPage.request.post('/api/v1/members/import/preview', {
          data: { csvContent: 'nom_complet,telephone\nTest,775009999' },
        }),
        await tresoPage.request.post('/api/v1/members/import/confirm', {
          data: { csvContent: 'nom_complet,telephone\nTest,775009999' },
        }),
      ]) {
        expect(res.status()).toBe(403);
        expect((await res.json()).code).toBe('FORBIDDEN');
      }

      // RM-04 : Révocation immédiate du rôle Trésorier par le Dieuwrigne -> session existante immédiatement bloquée (403 FORBIDDEN)
      expect(
        (
          await page.request.delete(
            `/api/v1/roles/${tresorierRole!.id}/members/${tresoCreated.member.id}`,
          )
        ).status(),
      ).toBe(204);

      for (const res of [
        await tresoPage.request.get('/api/v1/sass/overview'),
        await tresoPage.request.post('/api/v1/sass/payments', {
          data: {
            memberId: chefAMemberId,
            amount: 2000,
            receiptReference: 'REC-AFTER-REVOKE',
          },
        }),
        await tresoPage.request.get('/api/v1/cash/entries'),
        await tresoPage.request.post('/api/v1/cash/entries/in', {
          data: { amount: 1000, label: 'Refusé', receiptReference: 'REC-REVOKE-IN' },
        }),
      ]) {
        expect(res.status()).toBe(403);
        expect((await res.json()).code).toBe('FORBIDDEN');
      }

      // Rechargement UI -> redirigé vers /my-space et liens Sass/Caisse disparus
      await tresoPage.reload();
      await expect(tresoPage).toHaveURL(/\/my-space$/);
      await expect(tresoPage.locator('aside').getByRole('link', { name: 'Sass mensuel' })).toHaveCount(0);
      await expect(tresoPage.locator('aside').getByRole('link', { name: 'Caisse' })).toHaveCount(0);
    } finally {
      await tresoCtx.close();
    }

    // 4. Vérifier la matrice permissions côté Secrétaire (members:manage = OK, finances:manage = 403)
    const secCtx = await browser.newContext();
    try {
      const secPage = await secCtx.newPage();
      expect(
        (
          await loginDahiraViaUI(secPage, {
            phone: '775000003',
            password: secCreated.temporaryPassword,
          })
        ).status(),
      ).toBe(200);

      await secPage.getByLabel('Mot de passe actuel').fill(secCreated.temporaryPassword);
      await secPage
        .getByLabel('Nouveau mot de passe (8 caractères minimum)')
        .fill('SecretairePass2026!');
      await secPage.getByLabel('Confirmer le nouveau mot de passe').fill('SecretairePass2026!');
      await secPage.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();

      await expect(secPage).toHaveURL(/\/dashboard$/);
      await expect(secPage.locator('aside').getByRole('link', { name: 'Membres' })).toBeVisible();
      await expect(secPage.locator('aside').getByRole('link', { name: 'Sass mensuel' })).toHaveCount(0);
      await expect(secPage.locator('aside').getByRole('link', { name: 'Caisse' })).toHaveCount(0);

      // Import CSV autorisé
      expect((await secPage.request.get('/api/v1/members/import/template')).status()).toBe(200);
      expect(
        (
          await secPage.request.post('/api/v1/members/import/preview', {
            data: { csvContent: 'nom_complet,telephone\nSec Test,775009998' },
          })
        ).status(),
      ).toBe(200);

      // Finances refusées -> 403 FORBIDDEN
      for (const res of [
        await secPage.request.get('/api/v1/sass/config'),
        await secPage.request.put('/api/v1/sass/config', {
          data: { monthlyAmount: 1000, dueDay: 10, lateThresholdMonths: 2 },
        }),
        await secPage.request.get('/api/v1/sass/overview'),
        await secPage.request.post('/api/v1/sass/payments', {
          data: { memberId: chefAMemberId, amount: 2000, receiptReference: 'REC-SEC-NO' },
        }),
        await secPage.request.get('/api/v1/cash/entries'),
        await secPage.request.post('/api/v1/cash/entries/in', {
          data: { amount: 1000, label: 'No', receiptReference: 'REC-SEC-IN' },
        }),
        await secPage.request.post('/api/v1/cash/entries/out', {
          data: {
            amount: 1000,
            category: 'other',
            label: 'No',
            receiptReference: 'REC-SEC-OUT',
          },
        }),
      ]) {
        expect(res.status()).toBe(403);
        expect((await res.json()).code).toBe('FORBIDDEN');
      }
    } finally {
      await secCtx.close();
    }

    // 5. Isolation multi-dahiras (RM-15 : 404 sans fuite) + RM-08 par dahira
    const dahiraBCtx = await browser.newContext();
    let memberBId = '';
    let exemptionBId = '';
    let entryBId = '';
    try {
      const pageB = await dahiraBCtx.newPage();
      const regB = await registerDahiraViaUI(pageB, {
        name: 'Dahira Secu B',
        city: 'Kaolack',
        fullName: 'Chef B',
        phone: '775100001',
        password: 'ChefBPassword2026!',
      });
      expect(regB.status()).toBe(201);
      memberBId = (await regB.json()).member.id as string;

      expect(
        (
          await pageB.request.put('/api/v1/sass/config', {
            data: { monthlyAmount: 3000, dueDay: 15, lateThresholdMonths: 2 },
          })
        ).status(),
      ).toBe(200);

      // RM-08 par dahira : la même référence de reçu déjà utilisée en Dahira A est acceptée en Dahira B (201)
      const entryBRes = await pageB.request.post('/api/v1/cash/entries/in', {
        data: {
          amount: 12000,
          label: 'Entrée Dahira B',
          receiptReference: 'REC-SHARED-REF-001',
        },
      });
      expect(entryBRes.status()).toBe(201);
      entryBId = (await entryBRes.json()).entry.id as string;

      const exBRes = await pageB.request.post('/api/v1/sass/exemptions', {
        data: { memberId: memberBId, months: [currentMonth], reason: 'Confidentiel B' },
      });
      expect(exBRes.status()).toBe(201);
      exemptionBId = (await exBRes.json()).exemptions[0].id as string;
    } finally {
      await dahiraBCtx.close();
    }

    // Dahira A tente d'accéder ou agir sur les ressources de Dahira B -> 404 NOT_FOUND partout (RM-15)
    for (const res of [
      await page.request.post('/api/v1/sass/payments', {
        data: { memberId: memberBId, amount: 2000, receiptReference: 'REC-CROSS-1' },
      }),
      await page.request.get(`/api/v1/sass/members/${memberBId}`),
      await page.request.post('/api/v1/sass/exemptions', {
        data: { memberId: memberBId, months: [currentMonth] },
      }),
      await page.request.delete(`/api/v1/sass/exemptions/${exemptionBId}`),
      await page.request.post(`/api/v1/cash/entries/${entryBId}/cancel`, {
        data: { reason: 'Tentative cross-dahira' },
      }),
    ]) {
      expect(res.status()).toBe(404);
      const raw = await res.text();
      expect(raw).not.toContain('Chef B');
      expect(raw).not.toContain('Confidentiel B');
      expect(raw).not.toContain('Entrée Dahira B');
    }

    // 6. Étanchéité super admin (RM-18 -> 403 FORBIDDEN sur TOUTES les routes Lot 2) + Suspension Dahira A (RM-16 -> 403 DAHIRA_SUSPENDED)
    const superPhone = '+221779999998';
    const superInitPwd = 'SuperInitLot2_2026!';
    const initCli = runInitSuperAdminCli({
      SUPER_ADMIN_PHONE: superPhone,
      SUPER_ADMIN_INITIAL_PASSWORD: superInitPwd,
      SUPER_ADMIN_FULL_NAME: 'Super Admin Lot2',
    });
    expect(initCli.exitCode).toBe(0);

    const adminCtx = await browser.newContext();
    try {
      const adminPage = await adminCtx.newPage();
      await adminPage.goto('/super-admin/login');
      const loginForm = adminPage.locator('form');
      await inputByLabel(loginForm, 'Numéro de téléphone').fill(superPhone);
      await inputByLabel(loginForm, 'Mot de passe').fill(superInitPwd);
      const saLoginPromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/super-admin/auth/sessions') && r.request().method() === 'POST',
      );
      await loginForm.getByRole('button', { name: 'Se connecter' }).click();
      expect((await saLoginPromise).status()).toBe(200);

      // Changement obligatoire du mot de passe super admin
      await expect(
        adminPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();
      await adminPage.getByLabel('Mot de passe actuel').fill(superInitPwd);
      await adminPage
        .getByLabel('Nouveau mot de passe (8 caractères minimum)')
        .fill('SuperNewPass2026!');
      await adminPage.getByLabel('Confirmer le nouveau mot de passe').fill('SuperNewPass2026!');
      await adminPage.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      await expect(adminPage).toHaveURL(/\/super-admin$/);

      // Aucune donnée financière ni lien Sass/Caisse dans l'espace super admin
      await expect(adminPage.locator('aside').getByRole('link', { name: 'Sass mensuel' })).toHaveCount(0);
      await expect(adminPage.locator('aside').getByRole('link', { name: 'Caisse' })).toHaveCount(0);
      await expect(adminPage.getByText('25 000 FCFA')).toHaveCount(0);
      await expect(adminPage.getByText('REC-SHARED-REF-001')).toHaveCount(0);

      // RM-18 : Toutes les routes Lot 2 renvoient 403 FORBIDDEN pour le super admin
      const superAdminLot2Checks = [
        await adminPage.request.get('/api/v1/sass/config'),
        await adminPage.request.put('/api/v1/sass/config', {
          data: { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 2 },
        }),
        await adminPage.request.get('/api/v1/sass/overview'),
        await adminPage.request.post('/api/v1/sass/payments', {
          data: { memberId: chefAMemberId, amount: 2000, receiptReference: 'SA-NO-1' },
        }),
        await adminPage.request.post('/api/v1/sass/exemptions', {
          data: { memberId: chefAMemberId, months: [currentMonth] },
        }),
        await adminPage.request.delete(`/api/v1/sass/exemptions/${exemptionBId}`),
        await adminPage.request.get('/api/v1/sass/me'),
        await adminPage.request.get(`/api/v1/sass/members/${chefAMemberId}`),
        await adminPage.request.get('/api/v1/cash/summary'),
        await adminPage.request.get('/api/v1/cash/entries'),
        await adminPage.request.post('/api/v1/cash/entries/in', {
          data: { amount: 1000, label: 'SA', receiptReference: 'SA-NO-2' },
        }),
        await adminPage.request.post('/api/v1/cash/entries/out', {
          data: { amount: 1000, category: 'other', label: 'SA', receiptReference: 'SA-NO-3' },
        }),
        await adminPage.request.put(`/api/v1/cash/entries/${entryAId}`, {
          data: { amount: 1 },
        }),
        await adminPage.request.post(`/api/v1/cash/entries/${entryAId}/cancel`, {
          data: { reason: 'SA' },
        }),
        await adminPage.request.get('/api/v1/members/import/template'),
        await adminPage.request.post('/api/v1/members/import/preview', {
          data: { csvContent: 'nom_complet,telephone\nSA,775009997' },
        }),
        await adminPage.request.post('/api/v1/members/import/confirm', {
          data: { csvContent: 'nom_complet,telephone\nSA,775009997' },
        }),
      ];

      for (const res of superAdminLot2Checks) {
        expect(res.status()).toBe(403);
        expect((await res.json()).code).toBe('FORBIDDEN');
      }

      // Suspendre Dahira A pour tester RM-16 sur toutes les routes Lot 2
      const suspendRes = await adminPage.request.patch(
        `/api/v1/super-admin/dahiras/${dahiraAId}/status`,
        { data: { status: 'suspended' } },
      );
      expect(suspendRes.status()).toBe(200);

      // RM-16 : Le Dieuwrigne de Dahira A (session ouverte) reçoit 403 DAHIRA_SUSPENDED sur toutes les routes Lot 2
      const suspendedChecks = [
        await page.request.get('/api/v1/sass/config'),
        await page.request.put('/api/v1/sass/config', {
          data: { monthlyAmount: 2500, dueDay: 10, lateThresholdMonths: 2 },
        }),
        await page.request.get('/api/v1/sass/overview'),
        await page.request.post('/api/v1/sass/payments', {
          data: { memberId: chefAMemberId, amount: 2000, receiptReference: 'SUSP-1' },
        }),
        await page.request.post('/api/v1/sass/exemptions', {
          data: { memberId: chefAMemberId, months: [currentMonth] },
        }),
        await page.request.get('/api/v1/sass/me'),
        await page.request.get('/api/v1/cash/summary'),
        await page.request.get('/api/v1/cash/entries'),
        await page.request.post('/api/v1/cash/entries/in', {
          data: { amount: 1000, label: 'Susp', receiptReference: 'SUSP-2' },
        }),
        await page.request.post('/api/v1/cash/entries/out', {
          data: { amount: 1000, category: 'other', label: 'Susp', receiptReference: 'SUSP-3' },
        }),
        await page.request.post(`/api/v1/cash/entries/${entryAId}/cancel`, {
          data: { reason: 'Susp' },
        }),
        await page.request.get('/api/v1/members/import/template'),
        await page.request.post('/api/v1/members/import/preview', {
          data: { csvContent: 'nom_complet,telephone\nSusp,775009996' },
        }),
        await page.request.post('/api/v1/members/import/confirm', {
          data: { csvContent: 'nom_complet,telephone\nSusp,775009996' },
        }),
      ];

      for (const res of suspendedChecks) {
        expect(res.status()).toBe(403);
        expect((await res.json()).code).toBe('DAHIRA_SUSPENDED');
      }

      // Réactiver Dahira A pour tester le cache hors ligne Lot 2
      const reactivateRes = await adminPage.request.patch(
        `/api/v1/super-admin/dahiras/${dahiraAId}/status`,
        { data: { status: 'active' } },
      );
      expect(reactivateRes.status()).toBe(200);
    } finally {
      await adminCtx.close();
    }

    // 7. Cache hors ligne & confidentialité Lot 2 (aucune donnée financière ni secret CSV dans storage / Cache API)
    await page.goto('/sass');
    await expect(page.getByText(/Suivi des membres/i)).toBeVisible();
    await page.goto('/cash');
    await expect(page.locator('table').getByText('Entrée confidentielle Dahira A')).toBeVisible();
    await expect(page.locator('table').getByText('REC-SHARED-REF-001')).toBeVisible();

    // Faire un import CSV via UI et récupérer le mot de passe temporaire
    await page.goto('/members');
    await page.getByRole('button', { name: 'Importer CSV' }).click();
    const importDialog = page.getByRole('dialog');
    await importDialog
      .getByLabel('Coller le contenu CSV')
      .fill('nom_complet,telephone\nCache Check Membre,775009911');
    await importDialog.getByRole('button', { name: 'Analyser et prévisualiser' }).click();
    const confirmCsvPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/members/import/confirm') && r.request().method() === 'POST',
    );
    await importDialog.getByRole('button', { name: /Confirmer l’import \(1 membre\)/ }).click();
    const confirmCsvBody = await (await confirmCsvPromise).json();
    const csvTempSecret = confirmCsvBody.created[0].temporaryPassword as string;
    await importDialog
      .getByRole('button', { name: 'J’ai enregistré les mots de passe — Fermer' })
      .click();

    // Vérifier qu'aucune donnée financière ni secret CSV n'est présent dans localStorage, sessionStorage ou Cache API
    const clientAudit = await page.evaluate(async () => {
      const ls = JSON.stringify(window.localStorage);
      const ss = JSON.stringify(window.sessionStorage);
      const apiUrlsInCache: string[] = [];
      const cacheBodies: string[] = [];
      if ('caches' in window) {
        const keys = await window.caches.keys();
        for (const k of keys) {
          const cache = await window.caches.open(k);
          const reqs = await cache.keys();
          for (const req of reqs) {
            if (req.url.includes('/api/')) apiUrlsInCache.push(req.url);
            const resp = await cache.match(req);
            if (resp) {
              try {
                cacheBodies.push(await resp.text());
              } catch {
                // ignore binary
              }
            }
          }
        }
      }
      return { ls, ss, apiUrlsInCache, cacheText: cacheBodies.join('\n') };
    });

    expect(clientAudit.apiUrlsInCache).toEqual([]);
    for (const secretOrFinance of [
      'REC-SHARED-REF-001',
      'Entrée confidentielle Dahira A',
      '25000',
      csvTempSecret,
    ]) {
      expect(clientAudit.ls).not.toContain(secretOrFinance);
      expect(clientAudit.ss).not.toContain(secretOrFinance);
      expect(clientAudit.cacheText).not.toContain(secretOrFinance);
    }

    // Hors ligne : coquille uniquement, aucune donnée financière visible
    await page.goto('/cash');
    await expect(page.locator('table').getByText('Entrée confidentielle Dahira A')).toBeVisible();

    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText('Hors connexion')).toBeVisible();
    await expect(page.getByText('Entrée confidentielle Dahira A')).toHaveCount(0);
    await expect(page.getByText('REC-SHARED-REF-001')).toHaveCount(0);

    await page.context().setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.locator('table').getByText('Entrée confidentielle Dahira A')).toBeVisible();

    // Déconnexion -> purge de Cache Storage
    await page.evaluate(async () => {
      if ('caches' in window) {
        const c = await window.caches.open('dahira-lot2-shell-check');
        await c.put('/index.html', new Response('<html>shell</html>'));
      }
    });
    const logoutPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/sessions/current') && r.request().method() === 'DELETE',
    );
    await page.locator('aside').getByRole('button', { name: 'Déconnexion' }).click();
    expect((await logoutPromise).status()).toBe(204);
    await expect(page).toHaveURL(/\/login$/);

    const cachesAfterLogout = await page.evaluate(async () =>
      'caches' in window ? window.caches.keys() : [],
    );
    expect(cachesAfterLogout).toEqual([]);
  });
});
