import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Événements, Présences & RSVP', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-01, L4-02, RM-20, RM-21, RM-04: CRUD 6 types, optional endsAt, update, cancel, 405 DELETE and filters', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'EvA', phonePrefix: '7741000', ip: '198.51.100.41' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'EvB', phonePrefix: '7742000', ip: '198.51.100.42' });
    await createRoleAndAssign(dahiraA.chef.agent, 'Resp Événements', ['events:manage'], dahiraA.secretary.memberId);

    const types = ['reunion', 'gamou', 'magal', 'ziar', 'xassida', 'autre'] as const;
    const createdIds: string[] = [];
    for (let i = 0; i < types.length; i++) {
      const type = types[i]!;
      const res = await dahiraA.secretary.agent.post('/api/v1/events').send({
        title: `Événement ${type}`,
        type,
        startsAt: `2028-02-0${i + 1}T18:00:00.000Z`,
        endsAt: i === 4 ? null : `2028-02-0${i + 1}T21:00:00.000Z`,
        location: 'Siège Dahira',
        description: `Description ${type}`,
      });
      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.event).toMatchObject({ title: `Événement ${type}`, type, status: 'scheduled' });
      if (i === 4) expect(res.body.event.endsAt).toBeNull();
      createdIds.push(res.body.event.id as string);
    }

    // Past & next-month events for filter tests
    const pastEv = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Réunion passée', type: 'reunion', startsAt: '2024-01-10T18:00:00.000Z',
    })).body.event;
    const marchEv = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Gamou Mars', type: 'gamou', startsAt: '2028-03-15T20:00:00.000Z',
    })).body.event;
    const evB = (await dahiraB.chef.agent.post('/api/v1/events').send({
      title: 'Événement B', type: 'ziar', startsAt: '2028-02-10T10:00:00.000Z',
    })).body.event;

    // RM-20: invalid payloads -> 400 VALIDATION_ERROR
    for (const bad of [
      { title: '   ', type: 'reunion', startsAt: '2028-02-15T18:00:00Z' },
      { title: 'Concert', type: 'concert', startsAt: '2028-02-15T18:00:00Z' },
      { title: 'Sans début', type: 'reunion', startsAt: '' },
      { title: 'Fin avant début', type: 'reunion', startsAt: '2028-02-15T20:00:00Z', endsAt: '2028-02-15T18:00:00Z' },
    ]) {
      const r = await dahiraA.secretary.agent.post('/api/v1/events').send(bad);
      expect(r.status).toBe(400);
      expect(r.body.code).toBe('VALIDATION_ERROR');
    }

    // RM-04: without events:manage -> 403 FORBIDDEN
    for (const agent of [dahiraA.treasurer.agent, dahiraA.member1.agent]) {
      expect((await agent.post('/api/v1/events').send({ title: 'Interdit', type: 'reunion', startsAt: '2028-02-20T18:00:00Z' })).status).toBe(403);
      expect((await agent.patch(`/api/v1/events/${createdIds[0]}`).send({ title: 'Modif' })).status).toBe(403);
      expect((await agent.post(`/api/v1/events/${createdIds[0]}/cancel`).send({ reason: 'Motif' })).status).toBe(403);
      expect((await agent.delete(`/api/v1/events/${createdIds[0]}`)).status).toBe(403);
    }

    // Update active event
    const patchRes = await dahiraA.secretary.agent.patch(`/api/v1/events/${createdIds[0]}`).send({
      title: 'Réunion extraordinaire', type: 'xassida', location: 'Mosquée centrale',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.event).toMatchObject({ title: 'Réunion extraordinaire', type: 'xassida', location: 'Mosquée centrale' });

    // DELETE physically forbidden -> 405 METHOD_NOT_ALLOWED for events:manage
    const delRes = await dahiraA.secretary.agent.delete(`/api/v1/events/${createdIds[0]}`);
    expect(delRes.status).toBe(405);
    expect(delRes.body.code).toBe('METHOD_NOT_ALLOWED');

    // Cancel validation + motivated cancellation + immutability RM-21
    expect((await dahiraA.secretary.agent.post(`/api/v1/events/${createdIds[1]}/cancel`).send({ reason: '   ' })).status).toBe(400);
    const cancelRes = await dahiraA.secretary.agent.post(`/api/v1/events/${createdIds[1]}/cancel`).send({
      reason: 'Report décidé par le bureau',
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.event).toMatchObject({ status: 'cancelled', cancellationReason: 'Report décidé par le bureau' });
    expect(cancelRes.body.event.cancelledAt).toBeTruthy();

    const patchCancelled = await dahiraA.secretary.agent.patch(`/api/v1/events/${createdIds[1]}`).send({ title: 'Impossible' });
    expect(patchCancelled.status).toBe(409);
    expect(patchCancelled.body.code).toBe('EVENT_CANCELLED');

    const doubleCancel = await dahiraA.secretary.agent.post(`/api/v1/events/${createdIds[1]}/cancel`).send({ reason: 'Encore' });
    expect(doubleCancel.status).toBe(409);
    expect(doubleCancel.body.code).toBe('EVENT_ALREADY_CANCELLED');

    // Filters: upcoming, past, cancelled, type, month=YYYY-MM + invalid filters
    const upcomingRes = await dahiraA.member1.agent.get('/api/v1/events?period=upcoming');
    expect(upcomingRes.status).toBe(200);
    expect(upcomingRes.headers['cache-control']).toBe('no-store');
    expect(upcomingRes.body.events.some((e: { id: string }) => e.id === pastEv.id)).toBe(false);
    expect(upcomingRes.body.events.some((e: { id: string }) => e.id === evB.id)).toBe(false);
    expect(upcomingRes.body.events[0].attendanceSummary).toBeUndefined();

    const pastRes = await dahiraA.member1.agent.get('/api/v1/events?period=past');
    expect(pastRes.status).toBe(200);
    expect(pastRes.body.events.map((e: { id: string }) => e.id)).toEqual([pastEv.id]);

    const cancelledList = await dahiraA.member1.agent.get('/api/v1/events?status=cancelled');
    expect(cancelledList.body.events.map((e: { id: string }) => e.id)).toEqual([createdIds[1]]);

    const gamouList = await dahiraA.member1.agent.get('/api/v1/events?type=gamou');
    expect(gamouList.body.events.every((e: { type: string }) => e.type === 'gamou')).toBe(true);

    const marchList = await dahiraA.member1.agent.get('/api/v1/events?month=2028-03');
    expect(marchList.body.events.map((e: { id: string }) => e.id)).toEqual([marchEv.id]);

    for (const q of ['type=inexistant', 'status=deleted', 'month=2027-13', 'month=fev2027', 'period=tomorrow']) {
      const badQ = await dahiraA.member1.agent.get(`/api/v1/events?${q}`);
      expect(badQ.status).toBe(400);
      expect(badQ.body.code).toBe('VALIDATION_ERROR');
    }

    // RM-15 cross-dahira isolation -> 404
    expect((await dahiraA.secretary.agent.get(`/api/v1/events/${evB.id}`)).status).toBe(404);
    expect((await dahiraA.secretary.agent.patch(`/api/v1/events/${evB.id}`).send({ title: 'Hack' })).status).toBe(404);
    expect((await dahiraA.secretary.agent.post(`/api/v1/events/${evB.id}/cancel`).send({ reason: 'Hack' })).status).toBe(404);
  });

  it('L4-03, L4-04, RM-05, RM-13, RM-21, Q2: participants, attendance, historical disabled member, RSVP & /events/me privacy', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'AttA', phonePrefix: '7743000', ip: '198.51.100.43' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'AttB', phonePrefix: '7744000', ip: '198.51.100.44' });
    await createRoleAndAssign(dahiraA.chef.agent, 'Sec Événements', ['events:manage'], dahiraA.secretary.memberId);

    const ev1 = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Ziar Touba', type: 'ziar', startsAt: '2028-04-10T08:00:00.000Z',
    })).body.event;
    const ev2 = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Veillée Xassida', type: 'xassida', startsAt: '2028-04-20T21:00:00.000Z',
    })).body.event;

    // Add all_active -> 5 active members, excludes disabledMember
    const allRes = await dahiraA.secretary.agent.put(`/api/v1/events/${ev1.id}/participants`).send({ mode: 'all_active' });
    expect(allRes.status).toBe(200);
    expect(allRes.body.participants).toHaveLength(5);
    expect(allRes.body.participants.some((p: { memberId: string }) => p.memberId === dahiraA.disabledMember.memberId)).toBe(false);

    // Selected mode on ev2 + invalid cases (disabled RM-13, cross-dahira RM-15)
    const disPart = await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/participants`).send({
      mode: 'selected', memberIds: [dahiraA.member1.memberId, dahiraA.disabledMember.memberId],
    });
    expect(disPart.status).toBe(400);
    expect(disPart.body.code).toBe('MEMBER_DISABLED');

    const crossPart = await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/participants`).send({
      mode: 'selected', memberIds: [dahiraB.member1.memberId],
    });
    expect(crossPart.status).toBe(404);

    const selRes = await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/participants`).send({
      mode: 'selected', memberIds: [dahiraA.member1.memberId, dahiraA.member2.memberId, dahiraA.treasurer.memberId],
    });
    expect(selRes.status).toBe(200);
    expect(selRes.body.participants).toHaveLength(3);

    // Q2: Member RSVP distinct from official attendance
    const rsvp1 = await dahiraA.member1.agent.put(`/api/v1/events/${ev2.id}/rsvp`).send({ status: 'going' });
    expect(rsvp1.status).toBe(200);
    expect(rsvp1.body).toMatchObject({ eventId: ev2.id, memberId: dahiraA.member1.memberId, rsvpStatus: 'going', attendanceStatus: null });
    const rsvp2 = await dahiraA.member1.agent.put(`/api/v1/events/${ev2.id}/rsvp`).send({ status: 'maybe' });
    expect(rsvp2.status).toBe(200);
    expect(rsvp2.body.rsvpStatus).toBe('maybe');
    const rsvp3 = await dahiraA.member1.agent.put(`/api/v1/events/${ev2.id}/rsvp`).send({ status: 'not_going' });
    expect(rsvp3.status).toBe(200);
    expect(rsvp3.body).toMatchObject({ rsvpStatus: 'not_going', attendanceStatus: null });

    for (const badRsvp of ['present', 'absent', 'oui', '']) {
      const r = await dahiraA.member1.agent.put(`/api/v1/events/${ev2.id}/rsvp`).send({ status: badRsvp });
      expect(r.status).toBe(400);
      expect(r.body.code).toBe('VALIDATION_ERROR');
    }

    // Mark attendance: present / absent / excused + server-side summary + RSVP preserved
    const attRes = await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/attendance`).send({
      entries: [
        { memberId: dahiraA.member1.memberId, status: 'present' },
        { memberId: dahiraA.member2.memberId, status: 'absent' },
        { memberId: dahiraA.treasurer.memberId, status: 'excused' },
      ],
    });
    expect(attRes.status).toBe(200);
    expect(attRes.body.attendanceSummary).toMatchObject({
      totalParticipants: 3, presentCount: 1, absentCount: 1, excusedCount: 1, unmarkedCount: 0, attendanceRatePercent: 33, rsvpNotGoingCount: 1,
    });
    const m1Row = attRes.body.participants.find((p: { memberId: string }) => p.memberId === dahiraA.member1.memberId);
    expect(m1Row).toMatchObject({ rsvpStatus: 'not_going', attendanceStatus: 'present' });

    // Invalid attendance status & disabled member RM-13
    expect((await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/attendance`).send({
      entries: [{ memberId: dahiraA.member1.memberId, status: 'going' }],
    })).status).toBe(400);
    const attDis = await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/attendance`).send({
      entries: [{ memberId: dahiraA.disabledMember.memberId, status: 'present' }],
    });
    expect(attDis.status).toBe(400);
    expect(attDis.body.code).toBe('MEMBER_DISABLED');

    // RM-05: Simple member & treasurer (no events:manage) blocked on /participants & /attendance, zero leak on /events/me & /events/:id
    for (const agent of [dahiraA.member1.agent, dahiraA.treasurer.agent]) {
      const pGet = await agent.get(`/api/v1/events/${ev2.id}/participants`);
      expect(pGet.status).toBe(403);
      expect(pGet.body.code).toBe('FORBIDDEN');
      const aPut = await agent.put(`/api/v1/events/${ev2.id}/attendance`).send({
        entries: [{ memberId: dahiraA.member1.memberId, status: 'present' }],
      });
      expect(aPut.status).toBe(403);
    }

    const meRes = await dahiraA.member1.agent.get('/api/v1/events/me');
    expect(meRes.status).toBe(200);
    expect(meRes.headers['cache-control']).toBe('no-store');
    const meEv2 = meRes.body.events.find((e: { id: string }) => e.id === ev2.id);
    expect(meEv2).toMatchObject({ isParticipant: true, myRsvpStatus: 'not_going', myAttendanceStatus: 'present' });
    expect(JSON.stringify(meRes.body)).not.toContain(dahiraA.member2.fullName);

    const memberDetail = await dahiraA.member1.agent.get(`/api/v1/events/${ev2.id}`);
    expect(memberDetail.status).toBe(200);
    expect(memberDetail.body.event.participants).toBeUndefined();
    expect(memberDetail.body.event.attendanceSummary).toBeUndefined();
    expect(memberDetail.body.event).toMatchObject({ myRsvpStatus: 'not_going', myAttendanceStatus: 'present' });

    // RM-13: Disable member2 -> historical attendance stays readable & counted on ev2
    expect((await dahiraA.chef.agent.patch(`/api/v1/members/${dahiraA.member2.memberId}/status`).send({ status: 'disabled' })).status).toBe(200);
    const histSheet = await dahiraA.secretary.agent.get(`/api/v1/events/${ev2.id}/participants`);
    expect(histSheet.status).toBe(200);
    expect(histSheet.body.attendanceSummary).toMatchObject({ totalParticipants: 3, presentCount: 1, absentCount: 1, excusedCount: 1 });
    expect(histSheet.body.participants.find((p: { memberId: string }) => p.memberId === dahiraA.member2.memberId))
      .toMatchObject({ memberStatus: 'disabled', attendanceStatus: 'absent' });

    // RM-21: Cancel ev2 -> participants, attendance & RSVP blocked with 409 EVENT_CANCELLED
    expect((await dahiraA.secretary.agent.post(`/api/v1/events/${ev2.id}/cancel`).send({ reason: 'Annulé' })).status).toBe(200);
    expect((await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/participants`).send({ mode: 'all_active' })).body.code).toBe('EVENT_CANCELLED');
    expect((await dahiraA.secretary.agent.put(`/api/v1/events/${ev2.id}/attendance`).send({
      entries: [{ memberId: dahiraA.member1.memberId, status: 'absent' }],
    })).body.code).toBe('EVENT_CANCELLED');
    const rsvpCancelled = await dahiraA.member1.agent.put(`/api/v1/events/${ev2.id}/rsvp`).send({ status: 'going' });
    expect(rsvpCancelled.status).toBe(409);
    expect(rsvpCancelled.body.code).toBe('EVENT_CANCELLED');
  });
});
