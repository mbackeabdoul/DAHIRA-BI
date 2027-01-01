import { test, expect } from '@playwright/test';
import {
  disconnectDb,
  getAccountByPhone,
  getDahiraStatusEvents,
  resetTestDatabase,
  runInitSuperAdminCli,
} from '../helpers/db';
import {
  createMemberViaUI,
  inputByLabel,
  loginDahiraViaUI,
  registerDahiraViaUI,
} from '../helpers/ui';

test.describe('E2E 05 — Espace super admin, init CLI, changement obligatoire, suspension/réactivation (RM-16, RM-17, RM-18)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L1-super-admin-init, RM-16, RM-17 & RM-18: parcours complet super admin séparé, blocage 403 DAHIRA_SUSPENDED, 403 routes métier et historique en base', async ({
    browser,
    page,
  }) => {
    // 1. Lien super admin absent des pages publiques /login et /register
    await page.goto('/login');
    await expect(page.getByText(/super admin/i)).toHaveCount(0);
    await expect(page.locator('a[href*="super-admin"]')).toHaveCount(0);

    await page.goto('/register');
    await expect(page.getByText(/super admin/i)).toHaveCount(0);
    await expect(page.locator('a[href*="super-admin"]')).toHaveCount(0);

    // 2. Exécution du script CLI init-super-admin contre TEST_DATABASE_URL
    const superAdminPhone = '+221779999999';
    const initialSuperPwd = 'InitSuperPass2026!';
    const firstInit = runInitSuperAdminCli({
      SUPER_ADMIN_PHONE: superAdminPhone,
      SUPER_ADMIN_INITIAL_PASSWORD: initialSuperPwd,
      SUPER_ADMIN_FULL_NAME: 'Admin Plateforme',
    });
    expect(firstInit.exitCode).toBe(0);
    expect(firstInit.stdout).not.toContain(initialSuperPwd);
    expect(firstInit.stderr).not.toContain(initialSuperPwd);

    // Vérifier en base : Argon2 hash + mustChangePassword=true
    const adminDb = await getAccountByPhone(superAdminPhone);
    expect(adminDb?.accountType).toBe('super_admin');
    expect(adminDb?.passwordHash).toMatch(/^\$argon2/);
    expect(adminDb?.mustChangePassword).toBe(true);

    // 2e exécution du script CLI doit échouer avec code non nul sans journaliser le secret
    const secondInit = runInitSuperAdminCli({
      SUPER_ADMIN_PHONE: superAdminPhone,
      SUPER_ADMIN_INITIAL_PASSWORD: initialSuperPwd,
      SUPER_ADMIN_FULL_NAME: 'Admin Plateforme',
    });
    expect(secondInit.exitCode).not.toBe(0);
    expect(secondInit.stdout).not.toContain(initialSuperPwd);
    expect(secondInit.stderr).not.toContain(initialSuperPwd);

    // 3. Créer une dahira + 2 membres (1 actif supplémentaire, 1 désactivé -> 2 actifs dont Dieuwrigne, 1 désactivé)
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Touba Kaolack',
      city: 'Kaolack',
      fullName: 'Serigne Fall',
      phone: '776000001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    const dahiraId = regBody.dahira.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    const activeMember = await createMemberViaUI(page, {
      fullName: 'Membre Actif Confidentiel',
      phone: '776000002',
    });
    expect(activeMember.status).toBe(201);
    const activeMemberId = activeMember.body.member.id as string;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    const disabledMember = await createMemberViaUI(page, {
      fullName: 'Membre Desactive Confidentiel',
      phone: '776000003',
    });
    expect(disabledMember.status).toBe(201);
    const disabledMemberId = disabledMember.body.member.id as string;
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

    // Désactiver ce second membre
    const disableRes = await page.request.patch(`/api/v1/members/${disabledMemberId}/status`, {
      data: { status: 'disabled' },
    });
    expect(disableRes.status()).toBe(200);

    // RM-17 : Le Dieuwrigne ne peut PAS modifier le statut de sa dahira -> 403 FORBIDDEN
    const chefSuspendRes = await page.request.patch(
      `/api/v1/super-admin/dahiras/${dahiraId}/status`,
      { data: { status: 'suspended' } },
    );
    expect(chefSuspendRes.status()).toBe(403);
    expect((await chefSuspendRes.json()).code).toBe('FORBIDDEN');

    // 4. Connexion du super admin par URL directe /super-admin/login dans un contexte dédié
    const adminCtx = await browser.newContext();
    try {
      const adminPage = await adminCtx.newPage();
      await adminPage.goto('/super-admin/login');
      await expect(adminPage.getByRole('heading', { name: 'Connexion super admin' })).toBeVisible();

      const loginForm = adminPage.locator('form');
      await inputByLabel(loginForm, 'Numéro de téléphone').fill(superAdminPhone);
      await inputByLabel(loginForm, 'Mot de passe').fill(initialSuperPwd);

      const adminLoginPromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/super-admin/auth/sessions') && r.request().method() === 'POST',
      );
      await loginForm.getByRole('button', { name: 'Se connecter' }).click();
      expect((await adminLoginPromise).status()).toBe(200);

      // Changement obligatoire de mot de passe super admin
      await expect(adminPage.getByText('Espace super administrateur')).toBeVisible();
      await expect(
        adminPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();

      // Avant changement -> 403 PASSWORD_CHANGE_REQUIRED
      const blockedDahiras = await adminCtx.request.get('/api/v1/super-admin/dahiras');
      expect(blockedDahiras.status()).toBe(403);
      expect((await blockedDahiras.json()).code).toBe('PASSWORD_CHANGE_REQUIRED');

      const blockedAdminMe = await adminCtx.request.get('/api/v1/super-admin/auth/me');
      expect(blockedAdminMe.status()).toBe(403);
      expect((await blockedAdminMe.json()).code).toBe('PASSWORD_CHANGE_REQUIRED');

      // Changement du mot de passe initial
      const pwdForm = adminPage.locator('form');
      await inputByLabel(pwdForm, 'Mot de passe actuel').fill(initialSuperPwd);
      await inputByLabel(pwdForm, 'Nouveau mot de passe').fill('StrongSuperPass2026!');
      await inputByLabel(pwdForm, 'Confirmer le nouveau mot de passe').fill('StrongSuperPass2026!');
      const pwdChangePromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/super-admin/auth/password/change') &&
          r.request().method() === 'POST',
      );
      await pwdForm.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      expect((await pwdChangePromise).status()).toBe(204);

      // Accès à /super-admin avec champs autorisés et compteurs agrégés uniquement (Dieuwrigne inclus)
      await expect(adminPage).toHaveURL(/\/super-admin$/);
      await expect(adminPage.getByRole('heading', { name: 'Dahira Touba Kaolack' })).toBeVisible();
      await expect(adminPage.getByText('Kaolack', { exact: true })).toBeVisible();
      await expect(adminPage.getByText('Serigne Fall', { exact: true })).toBeVisible();
      await expect(adminPage.getByText('776000001', { exact: true })).toBeVisible();
      await expect(adminPage.getByText('2 actifs · 1 désactivés')).toBeVisible();

      // Aucune identité de membre simple n'apparaît dans l'écran ni dans la réponse API
      await expect(adminPage.getByText('Membre Actif Confidentiel')).toHaveCount(0);
      await expect(adminPage.getByText('Membre Desactive Confidentiel')).toHaveCount(0);

      const listApiRes = await adminCtx.request.get('/api/v1/super-admin/dahiras');
      expect(listApiRes.status()).toBe(200);
      const listApiText = await listApiRes.text();
      expect(listApiText).not.toContain('Membre Actif Confidentiel');
      expect(listApiText).not.toContain('Membre Desactive Confidentiel');

      // Consultation du profil super admin (/super-admin/profile)
      await adminPage.locator('aside').getByRole('link', { name: 'Mon profil' }).click();
      await expect(adminPage).toHaveURL(/\/super-admin\/profile$/);
      await expect(adminPage.getByText('Mon profil super admin')).toBeVisible();
      await expect(adminPage.locator('dd', { hasText: 'Admin Plateforme' })).toBeVisible();
      await expect(adminPage.locator('dd', { hasText: superAdminPhone })).toBeVisible();

      // Retour sur la liste des dahiras
      await adminPage.locator('aside').getByRole('link', { name: 'Dahiras' }).click();
      await expect(adminPage).toHaveURL(/\/super-admin$/);

      // RM-18 : Toutes les routes métier appelées par le super admin renvoient 403 FORBIDDEN (jamais 401)
      for (const bizPath of [
        '/api/v1/members',
        `/api/v1/members/${activeMemberId}`,
        '/api/v1/members/me',
        '/api/v1/roles',
        '/api/v1/auth/me',
      ]) {
        const res = await adminCtx.request.get(bizPath);
        expect(res.status(), `Route métier ${bizPath} doit renvoyer 403`).toBe(403);
        const body = await res.json();
        expect(body.code).toBe('FORBIDDEN');
        expect(JSON.stringify(body)).not.toContain('Membre Actif Confidentiel');
      }

      // 5. Suspension de la dahira par le super admin via l'UI
      await adminPage.getByRole('button', { name: 'Suspendre la dahira' }).click();
      const suspendDialog = adminPage.getByRole('dialog');
      await expect(suspendDialog.getByText('Suspendre cette dahira')).toBeVisible();
      const suspendPromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/super-admin/dahiras/${dahiraId}/status`) &&
          r.request().method() === 'PATCH',
      );
      await suspendDialog.getByRole('button', { name: 'Suspendre' }).click();
      expect((await suspendPromise).status()).toBe(200);
      await expect(adminPage.getByText('Suspendue', { exact: true })).toBeVisible();

      // 6. RM-16 : La session déjà ouverte du Dieuwrigne est bloquée en 403 DAHIRA_SUSPENDED
      const openSessionRes = await page.request.get('/api/v1/members');
      expect(openSessionRes.status()).toBe(403);
      expect((await openSessionRes.json()).code).toBe('DAHIRA_SUSPENDED');

      // Rechargement UI du Dieuwrigne -> écran « Dahira suspendue » sans données métier
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Dahira suspendue' })).toBeVisible();
      await expect(page.getByText('Membre Actif Confidentiel')).toHaveCount(0);

      // Nouvelle tentative de connexion dans un autre contexte :
      // - Mauvais mot de passe -> 401 (priorité 401 avant 403)
      // - Identifiants valides -> 403 DAHIRA_SUSPENDED + écran « Dahira suspendue »
      const freshCtx = await browser.newContext();
      try {
        const freshPage = await freshCtx.newPage();
        const wrongPwdSuspended = await loginDahiraViaUI(freshPage, {
          phone: '776000001',
          password: 'WrongPassword!',
        });
        expect(wrongPwdSuspended.status()).toBe(401);

        const validSuspendedLogin = await loginDahiraViaUI(freshPage, {
          phone: '776000001',
          password: 'ChefPassword2026!',
        });
        expect(validSuspendedLogin.status()).toBe(403);
        expect((await validSuspendedLogin.json()).code).toBe('DAHIRA_SUSPENDED');
        await expect(freshPage.getByRole('heading', { name: 'Dahira suspendue' })).toBeVisible();
      } finally {
        await freshCtx.close();
      }

      // Déconnexion autorisée même quand la dahira est suspendue (204)
      const logoutSuspendedPromise = page.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/auth/sessions/current') && r.request().method() === 'DELETE',
      );
      await page.getByRole('button', { name: 'Se déconnecter' }).click();
      expect((await logoutSuspendedPromise).status()).toBe(204);
      await expect(page).toHaveURL(/\/login$/);

      // 7. Réactivation de la dahira par le super admin via l'UI
      await adminPage.getByRole('button', { name: 'Réactiver la dahira' }).click();
      const reactivateDialog = adminPage.getByRole('dialog');
      await expect(reactivateDialog.getByText('Réactiver cette dahira')).toBeVisible();
      const reactivatePromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/super-admin/dahiras/${dahiraId}/status`) &&
          r.request().method() === 'PATCH',
      );
      await reactivateDialog.getByRole('button', { name: 'Réactiver' }).click();
      expect((await reactivatePromise).status()).toBe(200);
      await expect(adminPage.getByText('Active', { exact: true })).toBeVisible();

      // Vérifier l'historique DahiraStatusEvent persisté en PostgreSQL
      const events = await getDahiraStatusEvents(dahiraId);
      expect(events).toHaveLength(2);
      expect(events[0]).toMatchObject({
        previousStatus: 'active',
        newStatus: 'suspended',
        actorAccountId: adminDb.id,
      });
      expect(events[1]).toMatchObject({
        previousStatus: 'suspended',
        newStatus: 'active',
        actorAccountId: adminDb.id,
      });

      // Le Dieuwrigne peut de nouveau se connecter (200)
      const reLoginChef = await loginDahiraViaUI(page, {
        phone: '776000001',
        password: 'ChefPassword2026!',
      });
      expect(reLoginChef.status()).toBe(200);
      await expect(page).toHaveURL(/\/dashboard$/);

      // 8. Déconnexion du super admin -> 204, puis GET /super-admin/auth/me -> 401
      const adminLogoutPromise = adminPage.waitForResponse(
        (r) =>
          r.url().includes('/api/v1/super-admin/auth/sessions/current') &&
          r.request().method() === 'DELETE',
      );
      await adminPage.locator('aside').getByRole('button', { name: 'Déconnexion' }).click();
      expect((await adminLogoutPromise).status()).toBe(204);
      await expect(adminPage).toHaveURL(/\/login$/);
      expect((await adminCtx.request.get('/api/v1/super-admin/auth/me')).status()).toBe(401);
    } finally {
      await adminCtx.close();
    }
  });
});
