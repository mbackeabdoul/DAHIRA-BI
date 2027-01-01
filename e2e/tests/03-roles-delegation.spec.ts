import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  createMemberViaUI,
  inputByLabel,
  loginDahiraViaUI,
  registerDahiraViaUI,
} from '../helpers/ui';

test.describe('E2E 03 — Gestion des rôles personnalisés (4 permissions fixes), délégation et retrait immédiat (RM-04, RM-14)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('RM-04 & RM-14: crée un rôle personnalisé parmi les 4 permissions fixes, délègue à un membre, vérifie accès Membres sans Rôles/Reset puis retrait immédiat', async ({
    browser,
    page,
  }) => {
    // RM-04 : Une requête non authentifiée vers une route protégée renvoie 401 (et jamais 403)
    const unauthCtx = await browser.newContext();
    try {
      const unauthMembers = await unauthCtx.request.get('/api/v1/members');
      expect(unauthMembers.status()).toBe(401);
    } finally {
      await unauthCtx.close();
    }

    // 1. Inscription du Dieuwrigne
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Touba Mbacké',
      city: 'Touba',
      fullName: 'Cheikh Diop',
      phone: '774000001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    // 2. Créer un membre qui recevra la délégation + un second membre cible
    const m1 = await createMemberViaUI(page, {
      fullName: 'Fatou Fall',
      phone: '774000002',
    });
    expect(m1.status).toBe(201);
    const m1TempPwd = m1.temporaryPasswordInModal!;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    const m2 = await createMemberViaUI(page, {
      fullName: 'Ousmane Ba',
      phone: '774000003',
    });
    expect(m2.status).toBe(201);
    const m2Id = m2.body.member.id as string;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    // 3. Ouvrir la page Rôles et vérifier les 4 permissions fixes
    await page.locator('aside').getByRole('link', { name: 'Rôles' }).click();
    await expect(page).toHaveURL(/\/roles$/);

    const createForm = page.locator('form');
    const checkboxes = createForm.locator('input[type="checkbox"]');
    await expect(checkboxes).toHaveCount(4);
    await expect(createForm.getByText(/Membres — Gérer les membres/i)).toBeVisible();
    await expect(createForm.getByText(/Finances — Gérer les cotisations/i)).toBeVisible();
    await expect(createForm.getByText(/Événements — Gérer les événements/i)).toBeVisible();
    await expect(createForm.getByText(/Leçons — Gérer les leçons/i)).toBeVisible();

    // Côté API : tentative de créer un rôle personnalisé avec une permission réservée -> 400
    const badRoleRes = await page.request.post('/api/v1/roles', {
      data: { name: 'RoleInterdit', permissions: ['roles:manage'] },
    });
    expect(badRoleRes.status()).toBe(400);

    // 4. Créer le rôle personnalisé « Délégué Terrain » (members:manage + events:manage)
    await inputByLabel(createForm, 'Nom du rôle').fill('Délégué Terrain');
    await createForm.getByLabel(/Membres — Gérer les membres/i).check();
    await createForm.getByLabel(/Événements — Gérer les événements/i).check();

    const createRolePromise = page.waitForResponse(
      (r) => r.url().endsWith('/api/v1/roles') && r.request().method() === 'POST',
    );
    await createForm.getByRole('button', { name: 'Créer le rôle' }).click();
    expect((await createRolePromise).status()).toBe(201);
    await expect(page.getByText('Rôle personnalisé créé.')).toBeVisible();
    await expect(page.getByText('Délégué Terrain', { exact: true })).toBeVisible();

    // 5. Déléguer « Délégué Terrain » à Fatou Fall depuis la page Rôles
    const assignSelect = page.getByLabel('Déléguer le rôle Délégué Terrain à un membre');
    const assignResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/roles/') && r.request().method() === 'PUT',
    );
    await assignSelect.selectOption({ label: 'Fatou Fall — 774000002 (DH-002)' });
    expect((await assignResPromise).status()).toBe(204);
    await expect(
      page.getByRole('button', { name: 'Retirer le rôle Délégué Terrain à Fatou Fall' }),
    ).toBeVisible();

    // 6. Connexion de Fatou Fall (déléguée) dans un second contexte navigateur
    const delegateCtx = await browser.newContext();
    try {
      const delegatePage = await delegateCtx.newPage();
      const loginRes = await loginDahiraViaUI(delegatePage, {
        phone: '774000002',
        password: m1TempPwd,
      });
      expect(loginRes.status()).toBe(200);

      // Changement obligatoire du mot de passe temporaire
      const pwdForm = delegatePage.locator('form');
      await inputByLabel(pwdForm, 'Mot de passe actuel').fill(m1TempPwd);
      await inputByLabel(pwdForm, 'Nouveau mot de passe').fill('DelegatePass2026!');
      await inputByLabel(pwdForm, 'Confirmer le nouveau mot de passe').fill('DelegatePass2026!');
      await pwdForm.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();

      // La déléguée est redirigée vers /dashboard (Q6) et accède à /members mais PAS à /roles ni à la réinitialisation
      await expect(delegatePage).toHaveURL(/\/dashboard$/);
      await expect(
        delegatePage.locator('aside').getByRole('link', { name: 'Membres' }),
      ).toBeVisible();
      await expect(delegatePage.locator('aside').getByRole('link', { name: 'Rôles' })).toHaveCount(
        0,
      );
      await delegatePage.locator('aside').getByRole('link', { name: 'Membres' }).click();
      await expect(delegatePage).toHaveURL(/\/members$/);

      // Elle peut consulter la fiche d'Ousmane Ba
      await delegatePage.getByRole('button', { name: /Ousmane Ba/i }).click();
      await expect(delegatePage.getByRole('heading', { name: 'Ousmane Ba' })).toBeVisible();
      // Le bouton Réinitialiser le mot de passe est absent pour une déléguée
      await expect(
        delegatePage.getByRole('button', { name: 'Réinitialiser le mot de passe' }),
      ).toHaveCount(0);

      // Contrôles serveur : pas de gestion des rôles (RM-14) ni de réinitialisation (L1-04 / RM-04)
      const rolesForbidden = await delegateCtx.request.get('/api/v1/roles');
      expect(rolesForbidden.status()).toBe(403);
      expect((await rolesForbidden.json()).code).toBe('FORBIDDEN');

      const resetForbidden = await delegateCtx.request.post(
        `/api/v1/members/${m2Id}/password-reset`,
      );
      expect(resetForbidden.status()).toBe(403);
      expect((await resetForbidden.json()).code).toBe('FORBIDDEN');

      // 7. Le Dieuwrigne retire immédiatement le rôle « Délégué Terrain » à Fatou Fall
      await page
        .getByRole('button', { name: 'Retirer le rôle Délégué Terrain à Fatou Fall' })
        .click();
      const confirmDialog = page.getByRole('dialog');
      await expect(confirmDialog.getByText('Retirer un rôle')).toBeVisible();

      const revokePromise = page.waitForResponse(
        (r) => r.url().includes('/api/v1/roles/') && r.request().method() === 'DELETE',
      );
      await confirmDialog.getByRole('button', { name: 'Retirer le rôle' }).click();
      expect((await revokePromise).status()).toBe(204);

      // 8. Effet immédiat sur la session existante de Fatou Fall (SANS déconnexion !)
      const membersAfterRevoke = await delegateCtx.request.get('/api/v1/members');
      expect(membersAfterRevoke.status()).toBe(403);
      expect((await membersAfterRevoke.json()).code).toBe('FORBIDDEN');

      const otherMemberAfterRevoke = await delegateCtx.request.get(`/api/v1/members/${m2Id}`);
      expect(otherMemberAfterRevoke.status()).toBe(403);
      expect((await otherMemberAfterRevoke.json()).code).toBe('FORBIDDEN');

      // Rechargement côté UI : la déléguée est redirigée sur /my-space et l'onglet Membres disparaît
      await delegatePage.reload();
      await expect(delegatePage).toHaveURL(/\/my-space$/);
      await expect(
        delegatePage.locator('aside').getByRole('link', { name: 'Membres' }),
      ).toHaveCount(0);
    } finally {
      await delegateCtx.close();
    }
  });
});
