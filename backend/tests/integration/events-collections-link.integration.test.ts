import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 4 Lien Collecte ↔ Événement (L4-05)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L4-05, RM-04, RM-09, RM-21: links/unlinks collection, filters amounts by finances:manage and preserves cash on event cancel', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'LnkA', phonePrefix: '7745000', ip: '198.51.100.45' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'LnkB', phonePrefix: '7746000', ip: '198.51.100.46' });
    await createRoleAndAssign(dahiraA.chef.agent, 'Sec Événements', ['events:manage'], dahiraA.secretary.memberId);

    const eventA = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Grand Gamou annuel', type: 'gamou', startsAt: '2028-05-15T20:00:00.000Z',
    })).body.event;
    const eventA2 = (await dahiraA.secretary.agent.post('/api/v1/events').send({
      title: 'Magal Touba', type: 'magal', startsAt: '2028-06-15T10:00:00.000Z',
    })).body.event;
    const eventB = (await dahiraB.chef.agent.post('/api/v1/events').send({
      title: 'Gamou B', type: 'gamou', startsAt: '2028-05-15T20:00:00.000Z',
    })).body.event;

    // 1. Create collection directly linked to active eventA
    const col1Res = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Gamou 2028', targetAmount: 50000, scope: 'all_active', eventId: eventA.id,
    });
    expect(col1Res.status).toBe(201);
    expect(col1Res.headers['cache-control']).toBe('no-store');
    expect(col1Res.body.collection.event).toMatchObject({
      id: eventA.id, title: 'Grand Gamou annuel', type: 'gamou', status: 'scheduled',
    });
    const col1Id = col1Res.body.collection.id as string;

    // Record 20 000 FCFA payment on col1 -> cash balance = 20 000
    const payRes = await dahiraA.treasurer.agent.post(`/api/v1/collections/${col1Id}/payments`).send({
      memberId: dahiraA.member1.memberId, amount: 20000, receiptReference: 'REC-EV-001',
    });
    expect(payRes.status).toBe(201);

    // 2. GET /events/:id exposes financial amounts ONLY to finances:manage
    const evDetailTreasurer = await dahiraA.treasurer.agent.get(`/api/v1/events/${eventA.id}`);
    expect(evDetailTreasurer.status).toBe(200);
    expect(evDetailTreasurer.body.event.linkedCollections).toHaveLength(1);
    expect(evDetailTreasurer.body.event.linkedCollections[0]).toMatchObject({
      id: col1Id,
      name: 'Collecte Gamou 2028',
      status: 'open',
      totalCollected: 20000,
      effectiveTargetAmount: 50000,
      progressPercent: 40,
    });

    for (const agent of [dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const evDetail = await agent.get(`/api/v1/events/${eventA.id}`);
      expect(evDetail.status).toBe(200);
      expect(evDetail.body.event.linkedCollections).toHaveLength(1);
      const linked = evDetail.body.event.linkedCollections[0];
      expect(linked).toMatchObject({ id: col1Id, name: 'Collecte Gamou 2028', status: 'open' });
      expect(linked.totalCollected).toBeUndefined();
      expect(linked.effectiveTargetAmount).toBeUndefined();
      expect(linked.progressPercent).toBeUndefined();
    }

    // 3. Create unlinked collection then attach & detach via PATCH /collections/:id/event
    const col2 = (await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Transport', targetAmount: 30000, scope: 'all_active',
    })).body.collection;
    expect(col2.event).toBeNull();

    // RM-04: Secretary & simple member cannot attach/detach -> 403 FORBIDDEN
    for (const agent of [dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const r = await agent.patch(`/api/v1/collections/${col2.id}/event`).send({ eventId: eventA2.id });
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('FORBIDDEN');
    }

    const attachRes = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col2.id}/event`).send({ eventId: eventA2.id });
    expect(attachRes.status).toBe(200);
    expect(attachRes.headers['cache-control']).toBe('no-store');
    expect(attachRes.body.collection.event).toMatchObject({ id: eventA2.id, title: 'Magal Touba', status: 'scheduled' });

    const detachRes = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col2.id}/event`).send({ eventId: null });
    expect(detachRes.status).toBe(200);
    expect(detachRes.body.collection.event).toBeNull();

    // 4. Q1 & RM-09: Cancelling eventA preserves col1 (open) & cash balance (20 000 FCFA) intact
    const cancelEv = await dahiraA.chef.agent.post(`/api/v1/events/${eventA.id}/cancel`).send({ reason: 'Report calendrier' });
    expect(cancelEv.status).toBe(200);

    const col1Detail = await dahiraA.treasurer.agent.get(`/api/v1/collections/${col1Id}`);
    expect(col1Detail.status).toBe(200);
    expect(col1Detail.body.collection.status).toBe('open');
    expect(col1Detail.body.collection.totalCollected).toBe(20000);
    expect(col1Detail.body.collection.event).toMatchObject({ id: eventA.id, status: 'cancelled' });

    const myCols = await dahiraA.member1.agent.get('/api/v1/collections/me');
    expect(myCols.status).toBe(200);
    const myCol1 = myCols.body.collections.find((c: { id: string }) => c.id === col1Id);
    expect(myCol1.event).toMatchObject({ id: eventA.id, status: 'cancelled' });

    const cashSummary = await dahiraA.treasurer.agent.get('/api/v1/cash/summary');
    expect(cashSummary.status).toBe(200);
    expect(cashSummary.body.balance).toBe(20000);

    // 5. Rejections: 409 EVENT_CANCELLED, 409 COLLECTION_CLOSED, 404 cross-dahira, 400 invalid UUID
    const createOnCancelled = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte sur annulé', targetAmount: 10000, scope: 'all_active', eventId: eventA.id,
    });
    expect(createOnCancelled.status).toBe(409);
    expect(createOnCancelled.body.code).toBe('EVENT_CANCELLED');

    const attachToCancelled = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col2.id}/event`).send({ eventId: eventA.id });
    expect(attachToCancelled.status).toBe(409);
    expect(attachToCancelled.body.code).toBe('EVENT_CANCELLED');

    // Close col2 -> attach/detach refused with 409 COLLECTION_CLOSED
    expect((await dahiraA.treasurer.agent.post(`/api/v1/collections/${col2.id}/close`)).status).toBe(200);
    const attachClosed = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col2.id}/event`).send({ eventId: eventA2.id });
    expect(attachClosed.status).toBe(409);
    expect(attachClosed.body.code).toBe('COLLECTION_CLOSED');

    // Cross-dahira eventId -> 404 NOT_FOUND (on create and patch)
    const createCross = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Cross', targetAmount: 10000, scope: 'all_active', eventId: eventB.id,
    });
    expect(createCross.status).toBe(404);
    expect(createCross.body.code).toBe('NOT_FOUND');

    const patchCross = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col1Id}/event`).send({ eventId: eventB.id });
    expect(patchCross.status).toBe(404);
    expect(patchCross.body.code).toBe('NOT_FOUND');

    // Invalid UUID -> 400 VALIDATION_ERROR
    const badUuid = await dahiraA.treasurer.agent.patch(`/api/v1/collections/${col1Id}/event`).send({ eventId: 'not-a-uuid' });
    expect(badUuid.status).toBe(400);
    expect(badUuid.body.code).toBe('VALIDATION_ERROR');
  });
});
