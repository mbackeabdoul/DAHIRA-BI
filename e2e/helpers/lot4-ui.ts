import { expect, type APIResponse, type Page } from '@playwright/test';
import { createMemberApi, expectAllApiErrors } from './lot3-ui';

/**
 * PNG 1x1 authentique (magic bytes 89 50 4E 47 0D 0A 1A 0A + IHDR + IDAT + IEND).
 */
export const VALID_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export const SVG_PAYLOAD_BUFFER = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")</script></svg>',
  'utf8',
);

export function buildFutureEventWindow(daysAhead: number): {
  dateOnly: string;
  yearMonth: string;
  localStart: string;
  localEnd: string;
  isoStart: string;
  isoEnd: string;
} {
  const start = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  start.setHours(18, 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = start.getFullYear();
  const m = pad(start.getMonth() + 1);
  const d = pad(start.getDate());
  const ey = end.getFullYear();
  const em = pad(end.getMonth() + 1);
  const ed = pad(end.getDate());

  return {
    dateOnly: `${y}-${m}-${d}`,
    yearMonth: `${y}-${m}`,
    localStart: `${y}-${m}-${d}T${pad(start.getHours())}:${pad(start.getMinutes())}`,
    localEnd: `${ey}-${em}-${ed}T${pad(end.getHours())}:${pad(end.getMinutes())}`,
    isoStart: start.toISOString(),
    isoEnd: end.toISOString(),
  };
}

export async function getSystemRolesMap(page: Page): Promise<Record<string, string>> {
  const res = await page.request.get('/api/v1/roles');
  expect(res.status()).toBe(200);
  const roles = (await res.json()).roles as Array<{ id: string; code: string | null }>;
  const map: Record<string, string> = {};
  for (const r of roles) {
    if (r.code) map[r.code] = r.id;
  }
  return map;
}

export async function createMemberWithRole(
  page: Page,
  opts: { fullName: string; phone: string; roleId?: string },
) {
  const member = await createMemberApi(page, { fullName: opts.fullName, phone: opts.phone });
  if (opts.roleId) {
    expect((await page.request.put(`/api/v1/roles/${opts.roleId}/members/${member.id}`)).status()).toBe(204);
  }
  return member;
}

export async function createEventApi(
  page: Page,
  opts: {
    title: string;
    type?: 'reunion' | 'gamou' | 'magal' | 'ziar' | 'xassida' | 'autre';
    startsAt?: string;
    endsAt?: string | null;
    location?: string | null;
    description?: string | null;
  },
): Promise<{ id: string; title: string; type: string; status: string; startsAt: string }> {
  const win = buildFutureEventWindow(3);
  const res = await page.request.post('/api/v1/events', {
    data: {
      title: opts.title,
      type: opts.type ?? 'gamou',
      startsAt: opts.startsAt ?? win.isoStart,
      endsAt: opts.endsAt === undefined ? win.isoEnd : opts.endsAt,
      location: opts.location ?? 'Siège de la dahira',
      description: opts.description ?? null,
    },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).event;
}

export async function createCollectionApi(
  page: Page,
  data: { name: string; targetAmount: number; scope: 'all_active' | 'selected'; dueDate?: string },
): Promise<{ id: string; name: string }> {
  const res = await page.request.post('/api/v1/collections', { data });
  expect(res.status()).toBe(201);
  return (await res.json()).collection;
}

export async function uploadPngApi(page: Page, url: string): Promise<void> {
  const res = await page.request.put(url, {
    headers: { 'Content-Type': 'image/png' },
    data: VALID_PNG_BUFFER,
  });
  expect(res.status()).toBe(200);
}

export async function assertRm22NonDieuwrigneBlocked(page: Page): Promise<void> {
  await expectAllApiErrors(
    [
      await page.request.get('/api/v1/dahira/settings'),
      await page.request.patch('/api/v1/dahira/settings', { data: { name: 'Hack' } }),
      await page.request.put('/api/v1/dahira/logo', {
        headers: { 'Content-Type': 'image/png' },
        data: VALID_PNG_BUFFER,
      }),
      await page.request.delete('/api/v1/dahira/logo'),
      await page.request.get('/api/v1/dahira/export'),
      await page.request.get('/api/v1/activity-logs'),
    ],
    403,
    'FORBIDDEN',
  );
}

export async function fetchLot4ProtectedGets(
  page: Page,
  eventId: string,
  memberId: string,
): Promise<APIResponse[]> {
  return [
    await page.request.get('/api/v1/events'),
    await page.request.get('/api/v1/events/me'),
    await page.request.get(`/api/v1/events/${eventId}`),
    await page.request.get('/api/v1/dashboard'),
    await page.request.get('/api/v1/dahira/settings'),
    await page.request.get('/api/v1/dahira/logo'),
    await page.request.get('/api/v1/dahira/export'),
    await page.request.get('/api/v1/activity-logs'),
    await page.request.get(`/api/v1/members/${memberId}/photo`),
  ];
}
