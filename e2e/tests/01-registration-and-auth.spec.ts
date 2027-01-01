import { test, expect } from '@playwright/test';
import { disconnectDb, expireLoginBlock, resetTestDatabase } from '../helpers/db';
import { inputByLabel, loginDahiraViaUI, registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 01 — Inscription dahira, unicité téléphone, limitation IP et blocage connexion (L1-01, RM-01, RM-02, RM-06, RM-19)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L1-01 & RM-06: inscrit une dahira active, connecte automatiquement le Dieuwrigne, crée sa fiche membre et refuse un téléphone déjà utilisé (409)', async ({
    browser,
    page,
  }) => {
    const res = await registerDahiraViaUI(page, {
      name: 'Dahira Touba Darou Salam',
      city: 'Dakar',
      fullName: 'Modou Diop',
      phone: '77 100 00 01',
      password: 'TestPassword2026!',
    });

    expect(res.status()).toBe(201);
    const body = await res.json();
    const rawBody = JSON.stringify(body);
    expect(body.dahira.status).toBe('active');
    expect(body.member.memberNumber).toBe('DH-001');
    expect(body.member.joinedAt).toBeTruthy();
    expect(rawBody).not.toContain('passwordHash');
    expect(rawBody).not.toContain('password_hash');

    // Redirection automatique vers /dashboard (Q6 — session Dieuwrigne ouverte), puis navigation vers /members
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('aside').getByText('Dahira Touba Darou Salam — Dakar')).toBeVisible();
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);
    await expect(page.getByRole('heading', { name: 'Modou Diop' })).toBeVisible();
    await expect(page.getByText('Numéro de membre : DH-001')).toBeVisible();
    await expect(
      page.getByText('Le compte du Dieuwrigne ne peut pas être désactivé.'),
    ).toBeVisible();

    // Accès à Mon espace (GET /members/me)
    await page.locator('aside').getByRole('link', { name: 'Mon espace' }).click();
    await expect(page).toHaveURL(/\/my-space$/);
    await expect(page.getByText('Ma fiche personnelle')).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Modou Diop' })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'DH-001' })).toBeVisible();

    // RM-06 : Un autre visiteur tente d'inscrire une dahira avec le même numéro (sans espaces)
    const secondContext = await browser.newContext();
    try {
      const secondPage = await secondContext.newPage();
      const dupRes = await registerDahiraViaUI(secondPage, {
        name: 'Dahira Doublon',
        city: 'Thiès',
        fullName: 'Autre Dieuwrigne',
        phone: '771000001',
        password: 'TestPassword2026!',
      });

      expect(dupRes.status()).toBe(409);
      const dupBody = await dupRes.json();
      expect(dupBody.code).toBe('PHONE_ALREADY_EXISTS');
      await expect(secondPage).toHaveURL(/\/register$/);
      await expect(secondPage.locator('div.bg-red-50')).toBeVisible();
    } finally {
      await secondContext.close();
    }
  });

  test('RM-19: autorise 5 inscriptions par IP sur 60 min et bloque la 6e en 429 avec Retry-After dans l’UI', async ({
    browser,
  }) => {
    const testIp = '198.51.100.19';

    // 5 inscriptions valides depuis la même IP -> 201
    for (let i = 1; i <= 5; i++) {
      const ctx = await browser.newContext({
        extraHTTPHeaders: { 'X-Forwarded-For': testIp },
      });
      try {
        const res = await ctx.request.post('/api/v1/auth/registrations', {
          data: {
            name: `Dahira Limite ${i}`,
            city: 'Dakar',
            fullName: `Chef Limite ${i}`,
            phone: `77190000${i}`,
            password: 'TestPassword2026!',
          },
        });
        expect(res.status()).toBe(201);
      } finally {
        await ctx.close();
      }
    }

    // 6e inscription depuis la même IP via l'interface utilisateur -> 429 + Retry-After + bandeau d'attente
    const sixthCtx = await browser.newContext({
      extraHTTPHeaders: { 'X-Forwarded-For': testIp },
    });
    try {
      const page = await sixthCtx.newPage();
      const sixthRes = await registerDahiraViaUI(page, {
        name: 'Dahira Limite 6',
        city: 'Dakar',
        fullName: 'Chef Limite 6',
        phone: '771900006',
        password: 'TestPassword2026!',
      });

      expect(sixthRes.status()).toBe(429);
      const retryAfter = Number(sixthRes.headers()['retry-after']);
      expect(retryAfter).toBeGreaterThan(0);

      await expect(page.getByText(/Veuillez patienter encore \d+ secondes/i)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Créer ma dahira' })).toBeDisabled();
    } finally {
      await sixthCtx.close();
    }
  });

  test('RM-01 & RM-02: bloque après 5 échecs de connexion (429 + Retry-After dans l’UI) puis autorise la reconnexion après expiration du blocage', async ({
    browser,
    page,
  }) => {
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Lockout',
      city: 'Kaolack',
      fullName: 'Ibrahima Sarr',
      phone: '772100001',
      password: 'ValidPassword2026!',
    });
    expect(regRes.status()).toBe(201);

    // Nouveau contexte non connecté pour tester 5 échecs + 6e tentative bloquée
    const loginCtx = await browser.newContext();
    try {
      const loginPage = await loginCtx.newPage();
      await loginPage.goto('/login');
      const form = loginPage.locator('form');

      for (let attempt = 1; attempt <= 5; attempt++) {
        await inputByLabel(form, 'Numéro de téléphone').fill('772100001');
        await inputByLabel(form, 'Mot de passe').fill(`WrongPass${attempt}!`);
        const resPromise = loginPage.waitForResponse(
          (r) => r.url().includes('/api/v1/auth/sessions') && r.request().method() === 'POST',
        );
        await form.getByRole('button', { name: 'Se connecter' }).click();
        const failRes = await resPromise;
        expect(failRes.status()).toBe(401);
      }

      // 6e tentative même avec le bon mot de passe -> 429 + Retry-After + UI bloquée
      await inputByLabel(form, 'Numéro de téléphone').fill('772100001');
      await inputByLabel(form, 'Mot de passe').fill('ValidPassword2026!');
      const lockResPromise = loginPage.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/sessions') && r.request().method() === 'POST',
      );
      await form.getByRole('button', { name: 'Se connecter' }).click();
      const lockRes = await lockResPromise;

      expect(lockRes.status()).toBe(429);
      expect(Number(lockRes.headers()['retry-after'])).toBeGreaterThan(0);
      await expect(loginPage.getByText(/Veuillez patienter encore \d+ secondes/i)).toBeVisible();
      await expect(form.getByRole('button', { name: 'Se connecter' })).toBeDisabled();

      // Expiration simulée des 15 minutes en base -> reconnexion réussie (200)
      await expireLoginBlock('772100001');
      const okRes = await loginDahiraViaUI(loginPage, {
        phone: '772100001',
        password: 'ValidPassword2026!',
      });
      expect(okRes.status()).toBe(200);
      await expect(loginPage).toHaveURL(/\/dashboard$/);
    } finally {
      await loginCtx.close();
    }
  });
});
