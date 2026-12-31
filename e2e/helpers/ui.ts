import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Locates the input associated with a form label even when <label> has no htmlFor attribute.
 */
export function inputByLabel(scope: Page | Locator, labelText: string): Locator {
  return scope.locator(`xpath=.//label[contains(normalize-space(.), "${labelText}")]/..//input`);
}

export async function registerDahiraViaUI(
  page: Page,
  opts: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password: string;
  },
) {
  await page.goto('/register');
  const form = page.locator('form');
  await inputByLabel(form, 'Nom de la dahira').fill(opts.name);
  await inputByLabel(form, 'Ville').fill(opts.city);
  await inputByLabel(form, 'Nom complet du Dieuwrigne').fill(opts.fullName);
  await inputByLabel(form, 'Numéro de téléphone').fill(opts.phone);
  await inputByLabel(form, 'Mot de passe').fill(opts.password);

  const responsePromise = page.waitForResponse(
    (res) => res.url().includes('/api/v1/auth/registrations') && res.request().method() === 'POST',
  );
  await form.getByRole('button', { name: 'Créer ma dahira' }).click();
  const response = await responsePromise;
  return response;
}

export async function loginDahiraViaUI(
  page: Page,
  opts: { phone: string; password: string },
) {
  await page.goto('/login');
  const form = page.locator('form');
  await inputByLabel(form, 'Numéro de téléphone').fill(opts.phone);
  await inputByLabel(form, 'Mot de passe').fill(opts.password);

  const responsePromise = page.waitForResponse(
    (res) => res.url().includes('/api/v1/auth/sessions') && res.request().method() === 'POST',
  );
  await form.getByRole('button', { name: 'Se connecter' }).click();
  return responsePromise;
}

export async function createMemberViaUI(
  page: Page,
  opts: { fullName: string; phone: string; joinedAt?: string },
): Promise<{
  status: number;
  cacheControl: string | undefined;
  body: any;
  temporaryPasswordInModal: string | null;
}> {
  await page.getByRole('button', { name: 'Ajouter un membre' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await inputByLabel(dialog, 'Nom complet').fill(opts.fullName);
  await inputByLabel(dialog, 'Téléphone').fill(opts.phone);
  if (opts.joinedAt) {
    await inputByLabel(dialog, 'Date d’adhésion').fill(opts.joinedAt);
  }

  const responsePromise = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/members') && res.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  const response = await responsePromise;
  const status = response.status();
  const cacheControl = response.headers()['cache-control'];
  const body = await response.json();

  let temporaryPasswordInModal: string | null = null;
  if (status === 201) {
    const tempDialog = page.getByRole('dialog');
    await expect(tempDialog.getByText('Mot de passe temporaire')).toBeVisible();
    await expect(tempDialog.getByText('Affiché une seule fois')).toBeVisible();
    await expect(
      tempDialog.getByText('Ce mot de passe ne sera plus visible après la fermeture de cet écran.'),
    ).toBeVisible();
    temporaryPasswordInModal = (
      await tempDialog.locator('p.font-mono').textContent()
    )?.trim() ?? null;
  }

  return { status, cacheControl, body, temporaryPasswordInModal };
}
