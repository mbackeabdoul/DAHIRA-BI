import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createActiveMember,
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 3 Collectes & Annulation couplée Q4', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

  it('L3-01, RM-04, RM-07, RM-13, RM-15: creates all_active & selected collections and enforces validation, permissions and isolation', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'ColA', phonePrefix: '7721000', ip: '198.51.100.11' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'ColB', phonePrefix: '7722000', ip: '198.51.100.12' });

    // RM-04: Secretary & simple member cannot create or list collections
    for (const agent of [dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const cRes = await agent.post('/api/v1/collections').send({ name: 'Interdit', targetAmount: 5000, scope: 'all_active' });
      expect(cRes.status).toBe(403);
      expect(cRes.body.code).toBe('FORBIDDEN');
      const lRes = await agent.get('/api/v1/collections');
      expect(lRes.status).toBe(403);
      expect(lRes.body.code).toBe('FORBIDDEN');
    }

    // RM-07: invalid names & amounts
    for (const bad of [
      { name: '   ', amountPerMember: 5000, scope: 'all_active' },
      { name: 'Nul', amountPerMember: 0, scope: 'all_active' },
      { name: 'Neg', amountPerMember: -500, scope: 'all_active' },
      { name: 'Dec', amountPerMember: 1500.5, scope: 'all_active' },
      { name: 'Txt', amountPerMember: 'mille', scope: 'all_active' },
      { name: 'Sans objectif', scope: 'all_active' },
      { name: 'Selection vide', targetAmount: 10000, scope: 'selected', participantMemberIds: [] },
    ]) {
      const res = await dahiraA.treasurer.agent.post('/api/v1/collections').send(bad);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    // RM-13: selected containing disabled member -> 400 MEMBER_DISABLED
    const disRes = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Avec désactivé',
      targetAmount: 10000,
      scope: 'selected',
      participantMemberIds: [dahiraA.member1.memberId, dahiraA.disabledMember.memberId],
    });
    expect(disRes.status).toBe(400);
    expect(disRes.body.code).toBe('MEMBER_DISABLED');

    // RM-15: selected containing member from another dahira -> 404 NOT_FOUND
    const crossRes = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Cross Dahira',
      targetAmount: 10000,
      scope: 'selected',
      participantMemberIds: [dahiraB.member1.memberId],
    });
    expect(crossRes.status).toBe(404);
    expect(crossRes.body.code).toBe('NOT_FOUND');

    const allRes = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Collecte Magal 2026', description: 'Participation annuelle', amountPerMember: 5000, isMandatory: true, scope: 'all_active',
    });
    expect(allRes.status).toBe(201);
    expect(allRes.headers['cache-control']).toBe('no-store');
    expect(allRes.body.collection).toMatchObject({
      name: 'Collecte Magal 2026', amountPerMember: 5000, effectiveTargetAmount: 25000, activeParticipantsCount: 5, status: 'open', scope: 'all_active',
    });

    const selRes = await dahiraA.treasurer.agent.post('/api/v1/collections').send({
      name: 'Matériel Sono', targetAmount: 50000, scope: 'selected', participantMemberIds: [dahiraA.member1.memberId, dahiraA.member2.memberId],
    });
    expect(selRes.status).toBe(201);
    expect(selRes.body.collection).toMatchObject({ effectiveTargetAmount: 50000, activeParticipantsCount: 2, scope: 'selected' });

    const outScope = await dahiraA.treasurer.agent
      .post(`/api/v1/collections/${selRes.body.collection.id}/payments`)
      .send({ memberId: dahiraA.secretary.memberId, amount: 5000, receiptReference: 'REC-OUT-1' });
    expect(outScope.status).toBe(400);
    expect(outScope.body.code).toBe('MEMBER_NOT_IN_COLLECTION');
  });

  it('L3-02, L3-03, L3-04, L3-05, RM-08, RM-12, RM-13: partial/full payments, duplicate receipt, /me privacy and permanent close with snapshot', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'PayA', phonePrefix: '7723000', ip: '198.51.100.13' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'PayB', phonePrefix: '7724000', ip: '198.51.100.14' });

    const colA = (await dahiraA.treasurer.agent.post('/api/v1/collections').send({ name: 'Collecte Travaux', amountPerMember: 5000, scope: 'all_active' })).body.collection;
    const colB = (await dahiraB.treasurer.agent.post('/api/v1/collections').send({ name: 'Collecte B', amountPerMember: 5000, scope: 'all_active' })).body.collection;

    const p1 = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/payments`).send({
      memberId: dahiraA.member1.memberId, amount: 3000, receiptReference: 'REC-COL-001',
    });
    expect(p1.status).toBe(201);
    expect(p1.headers['cache-control']).toBe('no-store');
    expect(p1.body.cashEntry).toMatchObject({ direction: 'in', entryType: 'collection', amount: 3000, receiptReference: 'REC-COL-001', collectionPaymentId: p1.body.payment.id });
    expect(p1.body.collectionProgress).toEqual({ totalCollected: 3000, remainingAmount: 22000, progressPercent: 12 });

    const dup = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/payments`).send({
      memberId: dahiraA.member2.memberId, amount: 2000, receiptReference: 'REC-COL-001',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');

    const otherDahiraPay = await dahiraB.treasurer.agent
      .post(`/api/v1/collections/${colB.id}/payments`)
      .send({ memberId: dahiraB.member1.memberId, amount: 5000, receiptReference: 'REC-COL-001' });
    expect(otherDahiraPay.status).toBe(201);

    const disPay = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/payments`).send({
      memberId: dahiraA.disabledMember.memberId, amount: 5000, receiptReference: 'REC-COL-DIS',
    });
    expect(disPay.status).toBe(400);
    expect(disPay.body.code).toBe('MEMBER_DISABLED');

    // Complete payment for member1 (2000 -> total 5000 paid) & partial for member2 (1000)
    const p2 = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/payments`).send({
      memberId: dahiraA.member1.memberId,
      amount: 2000,
      receiptReference: 'REC-COL-002',
    });
    expect(p2.status).toBe(201);
    const p3 = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/payments`).send({
      memberId: dahiraA.member2.memberId,
      amount: 1000,
      receiptReference: 'REC-COL-003',
    });
    expect(p3.status).toBe(201);

    // Detail & participantStatus filter
    const detailPaid = await dahiraA.treasurer.agent.get(`/api/v1/collections/${colA.id}?participantStatus=paid`);
    expect(detailPaid.status).toBe(200);
    expect(detailPaid.body.summary).toMatchObject({ paidCount: 1, partialCount: 1, unpaidActiveCount: 3 });
    expect(detailPaid.body.participants).toHaveLength(1);
    expect(detailPaid.body.participants[0]).toMatchObject({
      memberId: dahiraA.member1.memberId,
      paidAmount: 5000,
      remainingAmount: 0,
      status: 'paid',
    });

    // GET /collections/me strictly personal (RM-05)
    const me1 = await dahiraA.member1.agent.get('/api/v1/collections/me');
    expect(me1.status).toBe(200);
    expect(me1.headers['cache-control']).toBe('no-store');
    expect(me1.body.collections).toHaveLength(1);
    expect(me1.body.collections[0]).toMatchObject({
      id: colA.id,
      myPaidAmount: 5000,
      myRemainingAmount: 0,
      myStatus: 'paid',
    });
    expect(JSON.stringify(me1.body)).not.toContain('REC-COL-003');
    expect(JSON.stringify(me1.body)).not.toContain(dahiraA.member2.fullName);

    // Permanent close (RM-12 / Q3) + snapshot of all_active participants
    const closeRes = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/close`);
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.collection.status).toBe('closed');
    expect(closeRes.body.collection.closedAt).toBeTruthy();

    // Double close -> 409 COLLECTION_ALREADY_CLOSED
    const closeAgain = await dahiraA.treasurer.agent.post(`/api/v1/collections/${colA.id}/close`);
    expect(closeAgain.status).toBe(409);
    expect(closeAgain.body.code).toBe('COLLECTION_ALREADY_CLOSED');

    // Payment after close -> 409 COLLECTION_CLOSED (RM-12)
    const payAfterClose = await dahiraA.treasurer.agent
      .post(`/api/v1/collections/${colA.id}/payments`)
      .send({ memberId: dahiraA.member2.memberId, amount: 4000, receiptReference: 'REC-AFTER-CLOSE' });
    expect(payAfterClose.status).toBe(409);
    expect(payAfterClose.body.code).toBe('COLLECTION_CLOSED');

    // New member joins AFTER close: closed collection participant count stays frozen at 5!
    await createActiveMember(app, dahiraA.chef.agent, { fullName: 'Nouveau Tardif', phone: '772300099' });
    const afterJoin = await dahiraA.treasurer.agent.get(`/api/v1/collections/${colA.id}`);
    expect(afterJoin.body.collection.activeParticipantsCount).toBe(5);
  });

  it('L3-09, Q4, RM-09, RM-10, RM-11: cash immutability (405), journal filter, summary, and coupled cancellation', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'CanA', phonePrefix: '7725000', ip: '198.51.100.15' });

    const col = (
      await dahiraA.treasurer.agent.post('/api/v1/collections').send({
        name: 'Collecte Annulable',
        amountPerMember: 10000,
        scope: 'all_active',
      })
    ).body.collection;

    const pay = await dahiraA.treasurer.agent.post(`/api/v1/collections/${col.id}/payments`).send({
      memberId: dahiraA.member1.memberId,
      amount: 10000,
      receiptReference: 'REC-COL-CAN-1',
    });
    expect(pay.status).toBe(201);
    const cashEntryId = pay.body.cashEntry.id as string;
    const paymentId = pay.body.payment.id as string;

    // RM-09: PUT/PATCH/DELETE on collection cash entry -> 405 METHOD_NOT_ALLOWED
    for (const method of ['put', 'patch', 'delete'] as const) {
      const mRes = await dahiraA.treasurer.agent[method](`/api/v1/cash/entries/${cashEntryId}`).send({ amount: 1 });
      expect(mRes.status).toBe(405);
      expect(mRes.body.code).toBe('METHOD_NOT_ALLOWED');
    }

    // Journal filter type=collection & member summary include collection
    const journal = await dahiraA.treasurer.agent.get('/api/v1/cash/entries?type=collection');
    expect(journal.status).toBe(200);
    expect(journal.body.totals).toMatchObject({ collectionIn: 10000, totalIn: 10000 });
    expect(journal.body.entries).toHaveLength(1);
    expect(journal.body.entries[0].collectionPaymentId).toBe(paymentId);

    const summary = await dahiraA.member1.agent.get('/api/v1/cash/summary');
    expect(summary.status).toBe(200);
    expect(summary.body).toMatchObject({ monthlyTotalIn: 10000, balance: 10000 });

    // Spend 8000 -> balance 2000; trying to cancel 10000 -> 409 INSUFFICIENT_BALANCE (RM-11)
    const exp = await dahiraA.treasurer.agent.post('/api/v1/cash/entries/out').send({
      amount: 8000,
      category: 'supplies',
      label: 'Achat sono',
      receiptReference: 'DEP-COL-1',
    });
    expect(exp.status).toBe(201);

    const blockedCancel = await dahiraA.treasurer.agent
      .post(`/api/v1/cash/entries/${cashEntryId}/cancel`)
      .send({ reason: 'Solde trop bas' });
    expect(blockedCancel.status).toBe(409);
    expect(blockedCancel.body.code).toBe('INSUFFICIENT_BALANCE');

    // Add 10000 manual_in -> balance 12000; cancel collection entry -> 201 + coupled CollectionPayment cancelled
    await dahiraA.treasurer.agent.post('/api/v1/cash/entries/in').send({
      amount: 10000,
      label: 'Appoint',
      receiptReference: 'REC-MAN-CAN-1',
    });
    const cancelRes = await dahiraA.treasurer.agent
      .post(`/api/v1/cash/entries/${cashEntryId}/cancel`)
      .send({ reason: 'Doublon de saisie sur reçu papier' });
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body).toMatchObject({
      cancelledEntryId: cashEntryId,
      cancelledSassPaymentId: null,
      cancelledCollectionPaymentId: paymentId,
      cancelledDiayanteDonationId: null,
      balance: 2000,
    });

    // Collection progress & member history immediately recalculated
    const detail = await dahiraA.treasurer.agent.get(`/api/v1/collections/${col.id}`);
    expect(detail.body.collection.totalCollected).toBe(0);
    expect(detail.body.payments[0]).toMatchObject({ id: paymentId, status: 'cancelled' });

    const me = await dahiraA.member1.agent.get('/api/v1/collections/me');
    expect(me.body.collections[0]).toMatchObject({ myPaidAmount: 0, myStatus: 'unpaid' });
  });
});
