import { test, expect } from '@playwright/test';
import { disconnectDb, resetTestDatabase } from '../helpers/db';
import {
  disableMemberApi,
  expectAllApiErrors,
  expectApiError,
  getDakarYearMonth,
  loginAndChangePassword,
} from '../helpers/lot3-ui';
import {
  buildFutureEventWindow,
  createCollectionApi,
  createMemberWithRole,
  getSystemRolesMap,
} from '../helpers/lot4-ui';
import { registerDahiraViaUI } from '../helpers/ui';

test.describe('E2E 15 — Lot 4 Événements : agenda Liste/Calendrier, présences RM-13, Collecte↔Événement, RSVP RM-05 et annulation RM-21', () => {
  test.beforeEach(async () => {
    await resetTestDatabase();
  });

  test.afterAll(async () => {
    await resetTestDatabase();
    await disconnectDb();
  });

  test('L4-01..L4-05: cycle complet événement, Liste/Calendrier, pointage serveur, collecte liée filtrée, RSVP membre distinct et annulation RM-21', async ({
    browser,
    page,
  }) => {
    const currentMonth = getDakarYearMonth();
    const win = buildFutureEventWindow(2);

    // 1. Inscription dahira (Dieuwrigne) + Secrétaire + Membre simple + Membre désactivé
    const regRes = await registerDahiraViaUI(page, {
      name: 'Dahira Agenda Touba',
      city: 'Touba',
      fullName: 'Serigne Chef',
      phone: '778100001',
      password: 'ChefPassword2026!',
    });
    expect(regRes.status()).toBe(201);
    const chefId = (await regRes.json()).member.id as string;
    await expect(page).toHaveURL(/\/dashboard$/);

    const roles = await getSystemRolesMap(page);
    const secretaire = await createMemberWithRole(page, { fullName: 'Fatou Secretaire', phone: '778100002', roleId: roles.secretaire });
    const membre = await createMemberWithRole(page, { fullName: 'Moussa Talibe', phone: '778100003' });
    const disabledMember = await createMemberWithRole(page, { fullName: 'Ibrahima Desactive', phone: '778100004' });
    await disableMemberApi(page, disabledMember.id);

    // 2. Créer un événement mouride sur /events et basculer Liste <-> Calendrier mensuel
    await page.locator('aside').getByRole('link', { name: 'Événements' }).click();
    await expect(page).toHaveURL(/\/events$/);

    await page.getByRole('button', { name: 'Nouvel événement' }).click();
    const createDialog = page.getByRole('dialog', { name: 'Nouvel événement' });
    await createDialog.getByLabel('Titre').fill('Grand Gamou annuel');
    await createDialog.getByLabel('Type d’événement').selectOption('gamou');
    await createDialog.getByLabel('Date et heure de début').fill(win.localStart);
    await createDialog.getByLabel('Date et heure de fin (facultative)').fill(win.localEnd);
    await createDialog.getByLabel('Lieu (facultatif)').fill('Grande Mosquée');
    await createDialog.getByLabel('Description (facultative)').fill('Veillée Xassida et conférence');

    const createEvPromise = page.waitForResponse((r) => r.url().endsWith('/api/v1/events') && r.request().method() === 'POST');
    await createDialog.getByRole('button', { name: 'Créer l’événement' }).click();
    const createEvRes = await createEvPromise;
    expect(createEvRes.status()).toBe(201);
    const eventId = (await createEvRes.json()).event.id as string;

    await expect(page.locator('table tbody tr', { hasText: 'Grand Gamou annuel' })).toBeVisible();

    await page.getByRole('button', { name: 'Calendrier', exact: true }).click();
    if (win.yearMonth !== currentMonth) {
      await page.getByRole('button', { name: 'Mois suivant' }).click();
    }
    await expect(page.getByRole('button', { name: 'Grand Gamou annuel' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Liste', exact: true }).click();
    await expect(page.locator('table tbody tr', { hasText: 'Grand Gamou annuel' })).toBeVisible();

    // 3. Ouvrir détail -> ajouter all_active -> pointer présences + totaux serveur + blocage RM-13
    await page.locator('table tbody tr', { hasText: 'Grand Gamou annuel' }).getByRole('button', { name: 'Détails' }).click();
    const detailDialog = page.getByRole('dialog', { name: 'Grand Gamou annuel' });
    await detailDialog.getByRole('button', { name: /Participants & présences/ }).click();

    const syncPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/events/${eventId}/participants`) && r.request().method() === 'PUT');
    await detailDialog.getByRole('button', { name: 'Ajouter tous les membres actifs' }).click();
    const syncRes = await syncPromise;
    expect(syncRes.status()).toBe(200);
    const syncBody = await syncRes.json();
    expect(syncBody.participants).toHaveLength(3);
    expect(syncBody.participants.some((p: any) => p.memberId === disabledMember.id)).toBe(false);

    const markRow = async (fullName: string, btnLabel: 'Présent' | 'Absent' | 'Excusé') => {
      const row = detailDialog.locator('div.divide-y > div', { hasText: fullName });
      const attPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/events/${eventId}/attendance`) && r.request().method() === 'PUT');
      await row.getByRole('button', { name: btnLabel, exact: true }).click();
      return attPromise;
    };

    expect((await markRow(membre.fullName, 'Présent')).status()).toBe(200);
    expect((await markRow(secretaire.fullName, 'Absent')).status()).toBe(200);
    const thirdAttRes = await markRow('Serigne Chef', 'Excusé');
    expect(thirdAttRes.status()).toBe(200);
    expect((await thirdAttRes.json()).attendanceSummary).toMatchObject({
      totalParticipants: 3, presentCount: 1, absentCount: 1, excusedCount: 1, unmarkedCount: 0,
    });
    await expect(detailDialog.getByText('1 / 3')).toBeVisible();
    await detailDialog.getByRole('button', { name: 'Fermer' }).click();

    await expectAllApiErrors(
      [
        await page.request.put(`/api/v1/events/${eventId}/participants`, { data: { mode: 'selected', memberIds: [disabledMember.id] } }),
        await page.request.put(`/api/v1/events/${eventId}/attendance`, { data: { entries: [{ memberId: disabledMember.id, status: 'present' }] } }),
      ],
      400,
      'MEMBER_DISABLED',
    );

    // 4. Rattachement Collecte <-> Événement + paiement 10 000 FCFA + filtrage des montants
    const col = await createCollectionApi(page, { name: 'Collecte Gamou 2027', targetAmount: 50000, scope: 'all_active' });
    expect((await page.request.post(`/api/v1/collections/${col.id}/payments`, {
      data: { memberId: membre.id, amount: 10000, receiptReference: 'REC-EV-COL-01' },
    })).status()).toBe(201);

    await page.locator('aside').getByRole('link', { name: 'Collectes' }).click();
    await page.locator('table tbody tr', { hasText: 'Collecte Gamou 2027' }).getByRole('button', { name: 'Détails' }).click();
    const colDialog = page.getByRole('dialog', { name: 'Collecte Gamou 2027' });
    const eventSelect = colDialog.getByLabel('Événement rattaché');
    await expect(eventSelect.locator(`option[value="${eventId}"]`)).toBeAttached();
    await eventSelect.selectOption(eventId);
    const linkPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/collections/${col.id}/event`) && r.request().method() === 'PATCH');
    await colDialog.getByRole('button', { name: 'Mettre à jour le lien' }).click();
    expect((await linkPromise).status()).toBe(200);
    await colDialog.getByRole('button', { name: 'Fermer' }).click();

    const chefDetail = (await (await page.request.get(`/api/v1/events/${eventId}`)).json()).event;
    expect(chefDetail.linkedCollections[0]).toMatchObject({ name: 'Collecte Gamou 2027', totalCollected: 10000, effectiveTargetAmount: 50000 });

    // Secrétaire (events:manage SANS finances:manage) : nom/statut visibles, montants absents
    const secCtx = await browser.newContext();
    try {
      const secPage = await secCtx.newPage();
      await loginAndChangePassword(secPage, { phone: secretaire.phone, temporaryPassword: secretaire.temporaryPassword, newPassword: 'SecretairePass2026!' });
      const secDetailRes = await secPage.request.get(`/api/v1/events/${eventId}`);
      expect(secDetailRes.status()).toBe(200);
      const secLinked = (await secDetailRes.json()).event.linkedCollections[0];
      expect(secLinked.name).toBe('Collecte Gamou 2027');
      expect(secLinked.totalCollected).toBeUndefined();
      expect(secLinked.effectiveTargetAmount).toBeUndefined();
      await expectApiError(await secPage.request.patch(`/api/v1/collections/${col.id}/event`, { data: { eventId: null } }), 403, 'FORBIDDEN');
    } finally {
      await secCtx.close();
    }

    // 5. Membre simple : /my-space onglet Événements -> RSVP distinct du pointage officiel, zéro fuite RM-05
    const memberCtx = await browser.newContext();
    try {
      const memberPage = await memberCtx.newPage();
      await loginAndChangePassword(memberPage, { phone: membre.phone, temporaryPassword: membre.temporaryPassword, newPassword: 'MoussaPass2026!' });
      await expect(memberPage).toHaveURL(/\/my-space$/);

      const myEvDetailBody = (await (await memberPage.request.get(`/api/v1/events/${eventId}`)).json()).event;
      expect(myEvDetailBody.participants).toBeUndefined();
      expect(myEvDetailBody.linkedCollections[0].totalCollected).toBeUndefined();

      await expectAllApiErrors(
        [
          await memberPage.request.get(`/api/v1/events/${eventId}/participants`),
          await memberPage.request.put(`/api/v1/events/${eventId}/attendance`, { data: { entries: [{ memberId: membre.id, status: 'absent' }] } }),
        ],
        403,
        'FORBIDDEN',
      );

      await memberPage.getByRole('tab', { name: 'Événements' }).click();
      const card = memberPage.getByRole('tabpanel').locator('article', { hasText: 'Grand Gamou annuel' });
      await expect(card).toBeVisible();
      await expect(card.getByText('Présent', { exact: true })).toBeVisible();

      for (const [label, expectedRsvp] of [['Participe', 'going'], ['Peut-être', 'maybe'], ['Absent', 'not_going']] as const) {
        const rsvpPromise = memberPage.waitForResponse((r) => r.url().includes(`/api/v1/events/${eventId}/rsvp`) && r.request().method() === 'PUT');
        await card.getByRole('button', { name: label, exact: true }).click();
        const rsvpRes = await rsvpPromise;
        expect(rsvpRes.status()).toBe(200);
        const rsvpBody = await rsvpRes.json();
        expect(rsvpBody.rsvpStatus).toBe(expectedRsvp);
        expect(rsvpBody.attendanceStatus).toBe('present');
      }
      await expect(card.getByText('Présent', { exact: true })).toBeVisible();

      // 6. Annulation motivée RM-21 (405 DELETE, 409 EVENT_CANCELLED), collecte & caisse intacts
      await expectApiError(await page.request.delete(`/api/v1/events/${eventId}`), 405, 'METHOD_NOT_ALLOWED');

      await page.locator('aside').getByRole('link', { name: 'Événements' }).click();
      await page.locator('table tbody tr', { hasText: 'Grand Gamou annuel' }).getByRole('button', { name: 'Détails' }).click();
      const evDetail2 = page.getByRole('dialog', { name: 'Grand Gamou annuel' });
      await evDetail2.getByRole('button', { name: 'Annuler l’événement' }).click();
      const cancelModal = page.getByRole('dialog', { name: 'Annuler l’événement' });
      await cancelModal.getByLabel('Motif d’annulation').fill('Report décidé par le bureau');
      const cancelPromise = page.waitForResponse((r) => r.url().includes(`/api/v1/events/${eventId}/cancel`) && r.request().method() === 'POST');
      await cancelModal.getByRole('button', { name: 'Confirmer l’annulation' }).click();
      expect((await cancelPromise).status()).toBe(200);
      await expect(evDetail2.getByText('Motif : Report décidé par le bureau')).toBeVisible();
      await evDetail2.getByRole('button', { name: 'Fermer' }).click();

      await expectAllApiErrors(
        [
          await page.request.patch(`/api/v1/events/${eventId}`, { data: { title: 'Modif' } }),
          await page.request.put(`/api/v1/events/${eventId}/attendance`, { data: { entries: [{ memberId: chefId, status: 'present' }] } }),
          await memberPage.request.put(`/api/v1/events/${eventId}/rsvp`, { data: { status: 'going' } }),
          await page.request.patch(`/api/v1/collections/${col.id}/event`, { data: { eventId } }),
        ],
        409,
        'EVENT_CANCELLED',
      );
      await expectApiError(
        await page.request.post(`/api/v1/events/${eventId}/cancel`, { data: { reason: 'Double annulation' } }),
        409,
        'EVENT_ALREADY_CANCELLED',
      );

      // Collecte liée intacte avec mention « Événement annulé » + solde caisse intact (10 000 FCFA)
      await page.locator('aside').getByRole('link', { name: 'Collectes' }).click();
      await page.locator('table tbody tr', { hasText: 'Collecte Gamou 2027' }).getByRole('button', { name: 'Détails' }).click();
      const colAfter = page.getByRole('dialog', { name: 'Collecte Gamou 2027' });
      await expect(colAfter.getByText('Événement annulé', { exact: true })).toBeVisible();
      await expect(colAfter.getByText(/10\s?000 FCFA/).first()).toBeVisible();

      const cashAfter = await (await page.request.get('/api/v1/cash/entries')).json();
      expect(cashAfter.balance).toBe(10000);
    } finally {
      await memberCtx.close();
    }
  });
});
