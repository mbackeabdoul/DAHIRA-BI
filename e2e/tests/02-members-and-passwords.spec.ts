import { test, expect } from '@playwright/test';
import { disconnectDb, getAccountByPhone, resetTestDatabase } from '../helpers/db';
import {
  createMemberViaUI,
  inputByLabel,
  loginDahiraViaUI,
  registerDahiraViaUI,
} from '../helpers/ui';

test.describe('E2E 02 — Création membre, mot de passe temporaire unique, changement obligatoire (RM-03), Mon espace et changement volontaire (US-14)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L1-04, L1-05, RM-03, RM-05 & US-14: parcours complet création membre -> affichage unique -> changement obligatoire -> Mon espace -> changement volontaire -> réinitialisation', async ({
    browser,
    page,
  }) => {
    // 1. Inscription du Dieuwrigne
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Touba Medina',
      city: 'Dakar',
      fullName: 'Modou Diop',
      phone: '773000001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const regBody = await regRes.json();
    const dieuwrigneMemberId = regBody.member.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);

    // 2. Création d'un membre via UI -> 201 + Cache-Control: no-store + affichage unique du mot de passe temporaire
    const created = await createMemberViaUI(page, {
      fullName: 'Aminata Ndiaye',
      phone: '773000002',
      joinedAt: '2026-01-15',
    });

    expect(created.status).toBe(201);
    expect(created.cacheControl).toContain('no-store');
    expect(created.temporaryPasswordInModal).toBeTruthy();
    const tempPassword = created.temporaryPasswordInModal!;
    expect(tempPassword.length).toBeGreaterThanOrEqual(12);
    expect(created.body.member.memberNumber).toBe('DH-002');
    const memberId = created.body.member.id as string;

    // Vérifier en base que seul le hash Argon2 est conservé (jamais le mot de passe en clair)
    const dbAccount = await getAccountByPhone('773000002');
    expect(dbAccount?.passwordHash).toMatch(/^\$argon2/);
    expect(dbAccount?.passwordHash).not.toContain(tempPassword);
    expect(dbAccount?.mustChangePassword).toBe(true);

    // Fermer la modale d'affichage unique
    await page.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    // Recharger la page et vérifier que le mot de passe temporaire n'est plus relisible nulle part
    await page.reload();
    await expect(page.getByText('Aminata Ndiaye').first()).toBeVisible();
    await expect(page.getByText(tempPassword)).toHaveCount(0);

    const rereadRes = await page.request.get(`/api/v1/members/${memberId}`);
    expect(rereadRes.status()).toBe(200);
    const rereadText = await rereadRes.text();
    expect(rereadText).not.toContain(tempPassword);
    expect(rereadText).not.toContain('passwordHash');
    expect(rereadText).not.toContain('password_hash');

    // Recherche et modification de fiche membre (L1-06)
    await page.getByPlaceholder('Rechercher par nom, téléphone ou numéro…').fill('Aminata');
    await expect(page.getByText('Aminata Ndiaye').first()).toBeVisible();
    await page.getByRole('button', { name: /Aminata Ndiaye/i }).click();
    await page.getByRole('button', { name: 'Modifier la fiche' }).click();
    const editDialog = page.getByRole('dialog');
    await expect(editDialog.getByRole('heading', { name: 'Modifier un membre' })).toBeVisible();
    await inputByLabel(editDialog, 'Nom complet').fill('Aminata Ndiaye Diop');
    const editPromise = page.waitForResponse(
      (r) => r.url().includes(`/api/v1/members/${memberId}`) && r.request().method() === 'PATCH',
    );
    await editDialog.getByRole('button', { name: 'Enregistrer' }).click();
    expect((await editPromise).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Aminata Ndiaye Diop' })).toBeVisible();
    await page.getByPlaceholder('Rechercher par nom, téléphone ou numéro…').fill('');

    // Doublon téléphone lors de l'ajout d'un membre -> 409 (RM-06)
    const dupMember = await createMemberViaUI(page, {
      fullName: 'Doublon Tel',
      phone: '773000002',
    });
    expect(dupMember.status).toBe(409);
    await expect(page.getByRole('dialog').locator('div.bg-red-50')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();

    // 3. Connexion du membre avec son mot de passe temporaire dans un contexte séparé
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      const loginRes = await loginDahiraViaUI(memberPage, {
        phone: '773000002',
        password: tempPassword,
      });
      expect(loginRes.status()).toBe(200);

      // RM-03 : Page de changement obligatoire affichée
      await expect(
        memberPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();

      // RM-03 : Tentative d'accès direct à une autre fonction avant changement -> 403 PASSWORD_CHANGE_REQUIRED
      const blockedMe = await memberCtx.request.get('/api/v1/members/me');
      expect(blockedMe.status()).toBe(403);
      expect((await blockedMe.json()).code).toBe('PASSWORD_CHANGE_REQUIRED');

      // Tentative d'aller sur /my-space dans le navigateur reste bloquée sur le changement obligatoire
      await memberPage.goto('/my-space');
      await expect(
        memberPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();

      // Effectuer le changement obligatoire -> 204
      const mandatoryForm = memberPage.locator('form');
      await inputByLabel(mandatoryForm, 'Mot de passe actuel').fill(tempPassword);
      await inputByLabel(mandatoryForm, 'Nouveau mot de passe').fill('MemberPass2026!');
      await inputByLabel(mandatoryForm, 'Confirmer le nouveau mot de passe').fill(
        'MemberPass2026!',
      );

      const changeRespPromise = memberPage.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/password/change') && r.request().method() === 'POST',
      );
      await mandatoryForm.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
      expect((await changeRespPromise).status()).toBe(204);

      // Accès à Mon espace (sans onglets Membres ni Rôles)
      await expect(memberPage).toHaveURL(/\/my-space$/);
      await expect(memberPage.getByText('Ma fiche personnelle')).toBeVisible();
      await expect(memberPage.locator('dd', { hasText: 'Aminata Ndiaye Diop' })).toBeVisible();
      await expect(memberPage.locator('dd', { hasText: 'DH-002' })).toBeVisible();
      await expect(memberPage.locator('aside').getByRole('link', { name: 'Membres' })).toHaveCount(0);
      await expect(memberPage.locator('aside').getByRole('link', { name: 'Rôles' })).toHaveCount(0);

      // RM-05 : Le membre ne peut pas lire la fiche d'un autre membre -> 403 FORBIDDEN
      const otherProfileRes = await memberCtx.request.get(`/api/v1/members/${dieuwrigneMemberId}`);
      expect(otherProfileRes.status()).toBe(403);
      expect((await otherProfileRes.json()).code).toBe('FORBIDDEN');

      // 4. Changement volontaire de mot de passe (US-14)
      const voluntaryForm = memberPage.locator('form');

      // Cas invalide : mauvais mot de passe actuel -> 401
      await inputByLabel(voluntaryForm, 'Mot de passe actuel').fill('WrongCurrent2026!');
      await inputByLabel(voluntaryForm, 'Nouveau mot de passe').fill('VoluntaryPass2026!');
      await inputByLabel(voluntaryForm, 'Confirmer le nouveau mot de passe').fill(
        'VoluntaryPass2026!',
      );
      const wrongCurPromise = memberPage.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/password/change') && r.request().method() === 'POST',
      );
      await voluntaryForm.getByRole('button', { name: 'Mettre à jour le mot de passe' }).click();
      expect((await wrongCurPromise).status()).toBe(401);
      await expect(memberPage.locator('div.bg-red-50')).toBeVisible();

      // Cas invalide côté API : nouveau mot de passe non conforme (< 8 car.) -> 400
      const invalidApiRes = await memberCtx.request.post('/api/v1/auth/password/change', {
        data: { currentPassword: 'MemberPass2026!', newPassword: '123' },
      });
      expect(invalidApiRes.status()).toBe(400);

      // Cas valide : changement volontaire -> 204
      await inputByLabel(voluntaryForm, 'Mot de passe actuel').fill('MemberPass2026!');
      await inputByLabel(voluntaryForm, 'Nouveau mot de passe').fill('VoluntaryPass2026!');
      await inputByLabel(voluntaryForm, 'Confirmer le nouveau mot de passe').fill(
        'VoluntaryPass2026!',
      );
      const okVoluntaryPromise = memberPage.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/password/change') && r.request().method() === 'POST',
      );
      await voluntaryForm.getByRole('button', { name: 'Mettre à jour le mot de passe' }).click();
      expect((await okVoluntaryPromise).status()).toBe(204);
      await expect(memberPage.getByText('Votre mot de passe a été mis à jour.')).toBeVisible();

      // Déconnexion puis vérification que l'ancien mot de passe échoue (401) et le nouveau passe (200)
      await memberPage.locator('aside').getByRole('button', { name: 'Déconnexion' }).click();
      await expect(memberPage).toHaveURL(/\/login$/);

      const oldPwdLogin = await loginDahiraViaUI(memberPage, {
        phone: '773000002',
        password: 'MemberPass2026!',
      });
      expect(oldPwdLogin.status()).toBe(401);

      const newPwdLogin = await loginDahiraViaUI(memberPage, {
        phone: '773000002',
        password: 'VoluntaryPass2026!',
      });
      expect(newPwdLogin.status()).toBe(200);
      await expect(memberPage).toHaveURL(/\/my-space$/);

      // 5. Réinitialisation du mot de passe par le Dieuwrigne -> ferme immédiatement la session du membre
      await page.getByRole('button', { name: /Aminata Ndiaye Diop/i }).click();
      await page.getByRole('button', { name: 'Réinitialiser le mot de passe' }).click();

      const resetDialog = page.getByRole('dialog');
      await expect(
        resetDialog.getByRole('heading', { name: 'Réinitialiser le mot de passe' }),
      ).toBeVisible();

      const resetResPromise = page.waitForResponse(
        (r) =>
          r.url().includes(`/api/v1/members/${memberId}/password-reset`) &&
          r.request().method() === 'POST',
      );
      await resetDialog.getByRole('button', { name: 'Réinitialiser' }).click();
      const resetRes = await resetResPromise;

      expect(resetRes.status()).toBe(200);
      expect(resetRes.headers()['cache-control']).toContain('no-store');

      const resetTempDialog = page.getByRole('dialog');
      await expect(resetTempDialog.getByText('Affiché une seule fois')).toBeVisible();
      const newTempPwd = (await resetTempDialog.locator('p.font-mono').textContent())?.trim()!;
      expect(newTempPwd.length).toBeGreaterThanOrEqual(12);
      expect(newTempPwd).not.toBe(tempPassword);
      await resetTempDialog.getByRole('button', { name: 'J’ai enregistré le mot de passe' }).click();

      // L'ancienne session du membre est immédiatement révoquée (401)
      const revokedRes = await memberCtx.request.get('/api/v1/members/me');
      expect(revokedRes.status()).toBe(401);

      // Reconnexion avec le nouveau mot de passe temporaire impose de nouveau RM-03
      const reLoginRes = await loginDahiraViaUI(memberPage, {
        phone: '773000002',
        password: newTempPwd,
      });
      expect(reLoginRes.status()).toBe(200);
      await expect(
        memberPage.getByText('Vous devez changer votre mot de passe avant de continuer.'),
      ).toBeVisible();
    } finally {
      await memberCtx.close();
    }
  });
});
