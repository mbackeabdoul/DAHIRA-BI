import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 06 — Déconnexion, vidage du cache et coquille hors ligne (L1-cache)', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L1-cache: ne stocke aucune donnée personnelle dans le stockage client/cache API, vide Cache Storage à la déconnexion et affiche OfflineShell hors ligne', async ({
    context,
    page,
  }) => {
    // 1. Inscription et accès à la page Membres
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Cache Test',
      city: 'Ziguinchor',
      fullName: 'Abdoulaye Ndiaye',
      phone: '777000001',
      password: 'CachePassword2026!',
    });
    expect(regRes.status()).toBe(201);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.locator('aside').getByRole('link', { name: 'Membres' }).click();
    await expect(page).toHaveURL(/\/members$/);
    await expect(page.getByRole('heading', { name: 'Abdoulaye Ndiaye' })).toBeVisible();

    // 2. Vérifier qu'aucune donnée personnelle ni jeton de session n'est stocké dans localStorage / sessionStorage
    const storageDump = await page.evaluate(() => ({
      localStorage: JSON.stringify(window.localStorage),
      sessionStorage: JSON.stringify(window.sessionStorage),
      documentCookie: document.cookie,
    }));
    expect(storageDump.localStorage).not.toContain('Abdoulaye Ndiaye');
    expect(storageDump.localStorage).not.toContain('777000001');
    expect(storageDump.sessionStorage).not.toContain('Abdoulaye Ndiaye');
    expect(storageDump.sessionStorage).not.toContain('777000001');
    // Le cookie de session est HttpOnly -> invisible depuis document.cookie
    expect(storageDump.documentCookie).not.toContain('dahira_bi_session');

    // 3. Vérifier qu'aucune réponse /api/ n'est présente dans Cache Storage, puis injecter un cache coquille pour vérifier le vidage à la déconnexion
    const apiUrlsInCache = await page.evaluate(async () => {
      if (!('caches' in window)) return [];
      const keys = await window.caches.keys();
      const found: string[] = [];
      for (const k of keys) {
        const cache = await window.caches.open(k);
        const requests = await cache.keys();
        for (const req of requests) {
          if (req.url.includes('/api/')) found.push(req.url);
        }
      }
      return found;
    });
    expect(apiUrlsInCache).toEqual([]);

    const cachePopulated = await page.evaluate(async () => {
      if (!('caches' in window)) return false;
      const cache = await window.caches.open('dahira-shell-e2e-test');
      await cache.put('/index.html', new Response('<html>shell</html>'));
      const keys = await window.caches.keys();
      return keys.includes('dahira-shell-e2e-test');
    });
    expect(cachePopulated).toBe(true);

    // 4. Vérification du mode hors ligne (coquille uniquement, aucune donnée personnelle visible)
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByText('Hors connexion')).toBeVisible();
    await expect(
      page.getByText(/aucune donnée personnelle ou financière/i),
    ).toBeVisible();
    await expect(page.getByText('Abdoulaye Ndiaye')).toHaveCount(0);

    // Retour en ligne
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('heading', { name: 'Abdoulaye Ndiaye' })).toBeVisible();

    // 5. Déconnexion via l'UI -> 204 + vidage complet de Cache Storage + révocation de session
    const logoutPromise = page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/sessions/current') && r.request().method() === 'DELETE',
    );
    await page.locator('aside').getByRole('button', { name: 'Déconnexion' }).click();
    expect((await logoutPromise).status()).toBe(204);
    await expect(page).toHaveURL(/\/login$/);

    const remainingCaches = await page.evaluate(async () => {
      if (!('caches' in window)) return [];
      return window.caches.keys();
    });
    expect(remainingCaches).toEqual([]);

    // La session est bien révoquée côté serveur (401)
    const meAfterLogout = await page.request.get('/api/v1/auth/me');
    expect(meAfterLogout.status()).toBe(401);

    // Rechargement ne restaure pas l'accès
    await page.goto('/members');
    await expect(page).toHaveURL(/\/login$/);
  });
});
