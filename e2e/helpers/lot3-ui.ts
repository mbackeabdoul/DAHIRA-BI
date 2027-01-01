import { expect, type APIResponse, type Page } from '@playwright/test';
import { inputByLabel, loginDahiraViaUI } from './ui';

export function getDakarYearMonth(): string {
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

export function getPreviousMonthMidDate(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  let y = Number.parseInt(yStr!, 10);
  let m = Number.parseInt(mStr!, 10) - 1;
  if (m === 0) {
    y -= 1;
    m = 12;
  }
  return `${y}-${String(m).padStart(2, '0')}-15`;
}

export async function expectApiError(
  res: APIResponse,
  expectedStatus: number,
  expectedCode?: string,
): Promise<void> {
  expect(res.status()).toBe(expectedStatus);
  if (expectedCode) {
    const body = await res.json();
    expect(body.code).toBe(expectedCode);
  }
}

export async function expectAllApiErrors(
  responses: APIResponse[],
  expectedStatus: number,
  expectedCode?: string,
): Promise<void> {
  for (const res of responses) {
    await expectApiError(res, expectedStatus, expectedCode);
  }
}

export async function disableMemberApi(page: Page, memberId: string): Promise<void> {
  const res = await page.request.patch(`/api/v1/members/${memberId}/status`, {
    data: { status: 'disabled' },
  });
  expect(res.status()).toBe(200);
}

export function trackExternalRequests(page: Page): string[] {
  const external: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith('http://127.0.0.1') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:') &&
      !url.startsWith('https://fonts.googleapis.com/') &&
      !url.startsWith('https://fonts.gstatic.com/')
    ) {
      external.push(url);
    }
  });
  return external;
}

export async function createMemberApi(
  page: Page,
  opts: { fullName: string; phone: string },
): Promise<{
  id: string;
  fullName: string;
  phone: string;
  memberNumber: string;
  temporaryPassword: string;
}> {
  const res = await page.request.post('/api/v1/members', { data: opts });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return {
    id: body.member.id as string,
    fullName: body.member.fullName as string,
    phone: body.member.phone as string,
    memberNumber: body.member.memberNumber as string,
    temporaryPassword: body.temporaryPassword as string,
  };
}

export async function loginAndChangePassword(
  page: Page,
  opts: { phone: string; temporaryPassword: string; newPassword: string },
): Promise<void> {
  const loginRes = await loginDahiraViaUI(page, {
    phone: opts.phone,
    password: opts.temporaryPassword,
  });
  expect(loginRes.status()).toBe(200);
  await expect(
    page.getByText('Vous devez changer votre mot de passe avant de continuer.'),
  ).toBeVisible();

  await page.getByLabel('Mot de passe actuel').fill(opts.temporaryPassword);
  await page.getByLabel('Nouveau mot de passe (8 caractères minimum)').fill(opts.newPassword);
  await page.getByLabel('Confirmer le nouveau mot de passe').fill(opts.newPassword);

  const chPwdPromise = page.waitForResponse(
    (r) => r.url().includes('/api/v1/auth/password/change') && r.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
  expect((await chPwdPromise).status()).toBe(204);
}

export async function loginSuperAdminAndChangePassword(
  page: Page,
  opts: { phone: string; initialPassword: string; newPassword: string },
): Promise<void> {
  await page.goto('/super-admin/login');
  const form = page.locator('form');
  await inputByLabel(form, 'Numéro de téléphone').fill(opts.phone);
  await inputByLabel(form, 'Mot de passe').fill(opts.initialPassword);

  const loginPromise = page.waitForResponse(
    (r) => r.url().includes('/api/v1/super-admin/auth/sessions') && r.request().method() === 'POST',
  );
  await form.getByRole('button', { name: 'Se connecter' }).click();
  expect((await loginPromise).status()).toBe(200);

  await expect(
    page.getByText('Vous devez changer votre mot de passe avant de continuer.'),
  ).toBeVisible();
  await page.getByLabel('Mot de passe actuel').fill(opts.initialPassword);
  await page.getByLabel('Nouveau mot de passe (8 caractères minimum)').fill(opts.newPassword);
  await page.getByLabel('Confirmer le nouveau mot de passe').fill(opts.newPassword);
  await page.getByRole('button', { name: 'Valider le nouveau mot de passe' }).click();
  await expect(page).toHaveURL(/\/super-admin$/);
}

export async function cancelCashEntryViaUI(
  page: Page,
  receiptReference: string,
  reason: string,
): Promise<{ status: number; body: any }> {
  const row = page.locator('table tbody tr', { hasText: receiptReference });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Annuler' }).click();

  const cancelDialog = page.getByRole('dialog', { name: 'Annuler par contre-écriture' });
  await expect(cancelDialog).toBeVisible();
  await cancelDialog.getByLabel('Motif d’annulation (obligatoire)').fill(reason);

  const cancelPromise = page.waitForResponse(
    (r) => r.url().includes('/api/v1/cash/entries/') && r.url().endsWith('/cancel'),
  );
  await cancelDialog.getByRole('button', { name: 'Confirmer l’annulation' }).click();
  const res = await cancelPromise;
  return { status: res.status(), body: await res.json() };
}
