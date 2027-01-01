import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  createMemberViaUI,
  inputByLabel,
  loginDahiraViaUI,
  registerDahiraViaUI,
} from '../helpers/ui';

test.describe('E2E 04 — Isolation inter-dahiras (RM-15), non-désactivation du Dieuwrigne et désactivation/réactivation membre (L1-06)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('RM-15: isole totalement Dahira A et Dahira B dans l’UI et renvoie 404 sans fuite sur les 6 routes protégées', async ({
    browser,
    page,
  }) => {
    // Dahira A dans le contexte principal
    const regA = await registerDahiraViaUI(page, {
      name: 'Dahira Alpha',
      city: 'Dakar',
      fullName: 'Chef Alpha',
      phone: '775000001',
      password: 'AlphaPassword2026!',
    });
    expect(regA.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    const rolesARes = await page.request.get('/api/v1/roles');
    expect(rolesARes.status()).toBe(200);
    const roleAId = (await rolesARes.json()).roles[0].id as string;

    // Dahira B dans un second contexte navigateur isolé
    const ctxB = await browser.newContext();
    let memberBId = '';
    try {
      const pageB = await ctxB.newPage();
      const regB = await registerDahiraViaUI(pageB, {
        name: 'Dahira Beta',
        city: 'Thiès',
        fullName: 'Chef Beta',
        phone: '775000002',
        password: 'BetaPassword2026!',
      });
      expect(regB.status()).toBe(201);
      await expect(pageB).toHaveURL(/\/dashboard$/);
      await pageB.locator('aside').getByRole('link', { name: 'Membres' }).click();
      await expect(pageB).toHaveURL(/\/members$/);

      const createdB = await createMemberViaUI(pageB, {
        fullName: 'Membre Confidentiel Beta',
        phone: '775000003',
      });
      expect(createdB.status).toBe(201);
      memberBId = createdB.body.member.id as string;
      await pageB.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();
    } finally {
      await ctxB.close();
    }

    // Dans l'UI de Dahira A, aucun membre de Dahira B n'apparaît
    await page.reload();
    await expect(page.getByText('Chef Alpha').first()).toBeVisible();
    await expect(page.getByText('Membre Confidentiel Beta')).toHaveCount(0);
    await expect(page.getByText('Chef Beta')).toHaveCount(0);

    // Vérification stricte des 6 routes protégées de RM-15 (toutes 404 sans révéler aucune donnée)
    const r1 = await page.request.get(`/api/v1/members/${memberBId}`);
    expect(r1.status()).toBe(404);
    expect(await r1.text()).not.toContain('Membre Confidentiel Beta');

    const r2 = await page.request.patch(`/api/v1/members/${memberBId}`, {
      data: { fullName: 'Tentative Modification' },
    });
    expect(r2.status()).toBe(404);
    expect(await r2.text()).not.toContain('Membre Confidentiel Beta');

    const r3 = await page.request.patch(`/api/v1/members/${memberBId}/status`, {
      data: { status: 'disabled' },
    });
    expect(r3.status()).toBe(404);

    const r4 = await page.request.post(`/api/v1/members/${memberBId}/password-reset`);
    expect(r4.status()).toBe(404);
    expect((await r4.json()).temporaryPassword).toBeUndefined();

    const r5 = await page.request.put(`/api/v1/roles/${roleAId}/members/${memberBId}`);
    expect(r5.status()).toBe(404);

    const r6 = await page.request.delete(`/api/v1/roles/${roleAId}/members/${memberBId}`);
    expect(r6.status()).toBe(404);
  });

  test('L1-06: interdit la désactivation du Dieuwrigne (UI + API 409 CANNOT_DISABLE_DIEUWRIGNE) et permet désactivation puis réactivation d’un membre', async ({
    browser,
    page,
  }) => {
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Statuts',
      city: 'Saint-Louis',
      fullName: 'Serigne Mbaye',
      phone: '775100001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const dieuwrigneMemberId = (await regRes.json()).member.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    // 1. UI : sur la fiche du Dieuwrigne, pas de bouton de désactivation + mention explicite
    await expect(
      page.getByText('Le compte du Dieuwrigne ne peut pas être désactivé.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Désactiver le membre' })).toHaveCount(0);

    // API : tentative directe de désactiver le Dieuwrigne -> 409 CANNOT_DISABLE_DIEUWRIGNE
    const disableChefRes = await page.request.patch(
      `/api/v1/members/${dieuwrigneMemberId}/status`,
      { data: { status: 'disabled' } },
    );
    expect(disableChefRes.status()).toBe(409);
    expect((await disableChefRes.json()).code).toBe('CANNOT_DISABLE_DIEUWRIGNE');

    // 2. Créer un membre, le connecter et changer son mot de passe temporaire
    const created = await createMemberViaUI(page, {
      fullName: 'Moussa Diallo',
      phone: '775100002',
    });
    expect(created.status).toBe(201);
    const tempPwd = created.temporaryPasswordInModal!;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginDahiraViaUI(memberPage, { phone: '775100002', password: tempPwd });
      const pwdForm = memberPage.locator('form');
      await inputByLabel(pwdForm, 'Mot de passe actuel').fill(tempPwd);
      await inputByLabel(pwdForm, 'Nouveau mot de passe').fill('MoussaPass2026!');
      await inputByLabel(pwdForm, 'Confirmer le nouveau mot de passe').fill('MoussaPass2026!');
      await pwdForm.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      await expect(memberPage).toHaveURL(/\/my-space$/);

      // 3. Le Dieuwrigne désactive Moussa Diallo via l'UI
      await page.getByRole('button', { name: /Moussa Diallo/i }).click();
      await page.getByRole('button', { name: 'Désactiver le membre' }).click();
      const confirmDisable = page.getByRole('dialog');
      await expect(confirmDisable.getByText('Désactiver ce membre')).toBeVisible();
      await confirmDisable.getByRole('button', { name: 'Désactiver' }).click();

      // Filtre Désactivés affiche Moussa Diallo
      await page.getByRole('button', { name: 'Désactivés' }).click();
      await expect(page.getByText('Moussa Diallo').first()).toBeVisible();

      // La session du membre est fermée (401) et une nouvelle connexion échoue (401)
      expect((await memberCtx.request.get('/api/v1/members/me')).status()).toBe(401);
      const disabledLogin = await loginDahiraViaUI(memberPage, {
        phone: '775100002',
        password: 'MoussaPass2026!',
      });
      expect(disabledLogin.status()).toBe(401);

      // 4. Le Dieuwrigne réactive Moussa Diallo via l'UI
      await page.getByRole('button', { name: 'Réactiver le membre' }).click();
      const confirmReactivate = page.getByRole('dialog');
      await expect(confirmReactivate.getByText('Réactiver ce membre')).toBeVisible();
      await confirmReactivate.getByRole('button', { name: 'Réactiver' }).click();

      await page.getByRole('button', { name: 'Actifs' }).click();
      await expect(page.getByText('Moussa Diallo').first()).toBeVisible();

      // Moussa Diallo peut de nouveau se connecter (200)
      const reactivatedLogin = await loginDahiraViaUI(memberPage, {
        phone: '775100002',
        password: 'MoussaPass2026!',
      });
      expect(reactivatedLogin.status()).toBe(200);
      await expect(memberPage).toHaveURL(/\/my-space$/);
    } finally {
      await memberCtx.close();
    }
  });
});
