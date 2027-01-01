import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 3 Diayante & Annulation couplée Q4', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => {
    await ctx.init();
  });

  beforeEach(async () => {
    await ctx.reset();
  });

  afterAll(async () => {
    await ctx.teardown();
  });

  it('L3-06, RM-04, RM-07, RM-15: manages Diayante campaigns, role visibility and closing guards', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'DiaA', phonePrefix: '7729000', ip: '198.51.100.31' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'DiaB', phonePrefix: '7730000', ip: '198.51.100.32' });

    // RM-04: member & secretary cannot create or close campaigns
    for (const agent of [dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const res = await agent.post('/api/v1/diayante/campaigns').send({ name: 'Interdit' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    // RM-07: invalid campaign inputs
    for (const bad of [
      { name: '   ', targetAmount: 50000 },
      { name: 'Ziar', targetAmount: 0 },
      { name: 'Ziar', targetAmount: -1000 },
      { name: 'Ziar', targetAmount: 500.5 },
    ]) {
      const res = await dahiraA.treasurer.agent.post('/api/v1/diayante/campaigns').send(bad);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }

    // Create valid campaign
    const campRes = await dahiraA.treasurer.agent.post('/api/v1/diayante/campaigns').send({
      name: 'Ziar Touba 2026',
      description: 'Frais de déplacement',
      targetAmount: 100000,
    });
    expect(campRes.status).toBe(201);
    expect(campRes.headers['cache-control']).toBe('no-store');
    const campaignId = campRes.body.campaign.id as string;

    // GET /campaigns: treasurer sees aggregates, simple member does NOT
    const listMgr = await dahiraA.treasurer.agent.get('/api/v1/diayante/campaigns');
    expect(listMgr.status).toBe(200);
    expect(listMgr.body.campaigns[0]).toMatchObject({ id: campaignId, confirmedTotal: 0, pendingTotal: 0 });

    const listMem = await dahiraA.member1.agent.get('/api/v1/diayante/campaigns');
    expect(listMem.status).toBe(200);
    expect(listMem.headers['cache-control']).toBe('no-store');
    expect(listMem.body.campaigns[0].id).toBe(campaignId);
    expect(listMem.body.campaigns[0].confirmedTotal).toBeUndefined();

    // Cross-dahira close -> 404 NOT_FOUND (RM-15)
    const crossClose = await dahiraB.treasurer.agent.post(`/api/v1/diayante/campaigns/${campaignId}/close`);
    expect(crossClose.status).toBe(404);
    expect(crossClose.body.code).toBe('NOT_FOUND');

    // Close & double close
    const closeRes = await dahiraA.treasurer.agent.post(`/api/v1/diayante/campaigns/${campaignId}/close`);
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.campaign.status).toBe('closed');

    const closeAgain = await dahiraA.treasurer.agent.post(`/api/v1/diayante/campaigns/${campaignId}/close`);
    expect(closeAgain.status).toBe(409);
    expect(closeAgain.body.code).toBe('CAMPAIGN_ALREADY_CLOSED');

    // Closed campaign blocks declarations & direct donations -> 409 CAMPAIGN_CLOSED
    const declClosed = await dahiraA.member1.agent
      .post('/api/v1/diayante/declarations')
      .send({ amount: 5000, campaignId });
    expect(declClosed.status).toBe(409);
    expect(declClosed.body.code).toBe('CAMPAIGN_CLOSED');

    const directClosed = await dahiraA.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahiraA.member1.memberId,
      amount: 5000,
      campaignId,
      receiptReference: 'REC-DIA-CLOSED',
    });
    expect(directClosed.status).toBe(409);
    expect(directClosed.body.code).toBe('CAMPAIGN_CLOSED');
  });

  it('L3-07, L3-08, Q1, RM-05, RM-08, RM-13: member declaration (pending, no cash), confirmation, direct donation, and /me privacy', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, { prefix: 'DonA', phonePrefix: '7731000', ip: '198.51.100.33' });
    const dahiraB = await setupLot3Dahira(app, { prefix: 'DonB', phonePrefix: '7732000', ip: '198.51.100.34' });

    const camp = (
      await dahiraA.treasurer.agent.post('/api/v1/diayante/campaigns').send({ name: 'Entraide 2026' })
    ).body.campaign;

    // Invalid declaration (missing campaign & cause, or bad amount)
    const missingCause = await dahiraA.member1.agent.post('/api/v1/diayante/declarations').send({ amount: 5000 });
    expect(missingCause.status).toBe(400);
    expect(missingCause.body.code).toBe('VALIDATION_ERROR');

    // Member1 declares 10000 FCFA promise -> pending, ZERO cash entry (Q1)
    const decl = await dahiraA.member1.agent
      .post('/api/v1/diayante/declarations')
      .send({ amount: 10000, campaignId: camp.id });
    expect(decl.status).toBe(201);
    expect(decl.headers['cache-control']).toBe('no-store');
    expect(decl.body.donation).toMatchObject({
      status: 'pending',
      amount: 10000,
      cashEntryId: null,
      receiptReference: null,
    });

    const summaryBefore = await dahiraA.member1.agent.get('/api/v1/cash/summary');
    expect(summaryBefore.body.balance).toBe(0);

    // Simple member & secretary cannot confirm or read global donations (RM-04/RM-05)
    for (const agent of [dahiraA.member1.agent, dahiraA.secretary.agent]) {
      const f1 = await agent
        .post(`/api/v1/diayante/donations/${decl.body.donation.id}/confirm`)
        .send({ receiptReference: 'REC-NO' });
      expect(f1.status).toBe(403);
      const f2 = await agent.get('/api/v1/diayante/donations');
      expect(f2.status).toBe(403);
    }

    // Confirm promise -> 200 confirmed + CashEntry(in, diayante)
    const confirm = await dahiraA.treasurer.agent
      .post(`/api/v1/diayante/donations/${decl.body.donation.id}/confirm`)
      .send({ receiptReference: 'REC-DIA-001' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.donation).toMatchObject({ status: 'confirmed', receiptReference: 'REC-DIA-001' });
    expect(confirm.body.cashEntry).toMatchObject({
      direction: 'in',
      entryType: 'diayante',
      amount: 10000,
      diayanteDonationId: decl.body.donation.id,
    });

    // Double confirmation -> 409 ALREADY_CONFIRMED
    const confirm2 = await dahiraA.treasurer.agent
      .post(`/api/v1/diayante/donations/${decl.body.donation.id}/confirm`)
      .send({ receiptReference: 'REC-DIA-002' });
    expect(confirm2.status).toBe(409);
    expect(confirm2.body.code).toBe('ALREADY_CONFIRMED');

    // Duplicate receipt on direct donation -> 409 RECEIPT_REFERENCE_ALREADY_EXISTS (RM-08)
    const dupDirect = await dahiraA.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahiraA.member2.memberId,
      amount: 5000,
      causeLabel: 'Cause libre',
      receiptReference: 'REC-DIA-001',
    });
    expect(dupDirect.status).toBe(409);
    expect(dupDirect.body.code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');

    // Same receipt in Dahira B -> 201 (RM-08 / RM-15)
    const otherB = await dahiraB.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahiraB.member1.memberId,
      amount: 5000,
      causeLabel: 'Cause B',
      receiptReference: 'REC-DIA-001',
    });
    expect(otherB.status).toBe(201);

    // Direct donation for disabled member -> 400 MEMBER_DISABLED (RM-13)
    const disDirect = await dahiraA.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahiraA.disabledMember.memberId,
      amount: 5000,
      causeLabel: 'Cause libre',
      receiptReference: 'REC-DIA-DIS',
    });
    expect(disDirect.status).toBe(400);
    expect(disDirect.body.code).toBe('MEMBER_DISABLED');

    // Valid direct donation for member2 + pending declaration for member1
    const direct2 = await dahiraA.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahiraA.member2.memberId,
      amount: 7000,
      causeLabel: 'Soutien social',
      receiptReference: 'REC-DIA-002',
    });
    expect(direct2.status).toBe(201);

    await dahiraA.member1.agent
      .post('/api/v1/diayante/declarations')
      .send({ amount: 3000, causeLabel: 'Promesse libre' });

    // GET /diayante/me strictly personal (RM-05)
    const me1 = await dahiraA.member1.agent.get('/api/v1/diayante/me');
    expect(me1.status).toBe(200);
    expect(me1.headers['cache-control']).toBe('no-store');
    expect(me1.body.summary).toEqual({
      confirmedTotal: 10000,
      confirmedCount: 1,
      pendingTotal: 3000,
      pendingCount: 1,
    });
    expect(me1.body.donations).toHaveLength(2);
    expect(JSON.stringify(me1.body)).not.toContain('REC-DIA-002');
    expect(JSON.stringify(me1.body)).not.toContain('Soutien social');
  });

  it('L3-09, Q4, RM-09, RM-10, RM-13: disabled member blocked on confirm, cash 405, and coupled Diayante cancellation', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, { prefix: 'DiaCan', phonePrefix: '7733000', ip: '198.51.100.35' });

    // Member2 declares pending promise, then gets disabled -> confirm MUST fail with 400 MEMBER_DISABLED (RM-13)
    const declM2 = await dahira.member2.agent
      .post('/api/v1/diayante/declarations')
      .send({ amount: 4000, causeLabel: 'Avant désactivation' });
    expect(declM2.status).toBe(201);

    await dahira.chef.agent
      .patch(`/api/v1/members/${dahira.member2.memberId}/status`)
      .send({ status: 'disabled' });

    const confirmDis = await dahira.treasurer.agent
      .post(`/api/v1/diayante/donations/${declM2.body.donation.id}/confirm`)
      .send({ receiptReference: 'REC-DIS-CONFIRM' });
    expect(confirmDis.status).toBe(400);
    expect(confirmDis.body.code).toBe('MEMBER_DISABLED');

    // Direct Diayante for member1 (12000 FCFA) -> cashEntry type diayante
    const direct = await dahira.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahira.member1.memberId,
      amount: 12000,
      causeLabel: 'Don annulable',
      receiptReference: 'REC-DIA-CAN-1',
    });
    expect(direct.status).toBe(201);
    const cashEntryId = direct.body.cashEntry.id as string;
    const donationId = direct.body.donation.id as string;

    // RM-09: PUT/PATCH/DELETE -> 405
    for (const method of ['put', 'patch', 'delete'] as const) {
      const res = await dahira.treasurer.agent[method](`/api/v1/cash/entries/${cashEntryId}`).send({});
      expect(res.status).toBe(405);
      expect(res.body.code).toBe('METHOD_NOT_ALLOWED');
    }

    // Filter cash journal by type=diayante
    const journal = await dahira.treasurer.agent.get('/api/v1/cash/entries?type=diayante');
    expect(journal.status).toBe(200);
    expect(journal.body.totals).toMatchObject({ diayanteIn: 12000, totalIn: 12000 });
    expect(journal.body.entries).toHaveLength(1);
    expect(journal.body.entries[0].diayanteDonationId).toBe(donationId);

    // Cancel via POST /cash/entries/:id/cancel -> Q4 coupled cancellation
    const cancelRes = await dahira.treasurer.agent
      .post(`/api/v1/cash/entries/${cashEntryId}/cancel`)
      .send({ reason: 'Erreur de montant déclaré' });
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body).toMatchObject({
      cancelledEntryId: cashEntryId,
      cancelledSassPaymentId: null,
      cancelledCollectionPaymentId: null,
      cancelledDiayanteDonationId: donationId,
      balance: 0,
    });

    // Member history & global list updated immediately
    const me1 = await dahira.member1.agent.get('/api/v1/diayante/me');
    expect(me1.body.summary.confirmedTotal).toBe(0);
    expect(me1.body.donations[0]).toMatchObject({ id: donationId, status: 'cancelled' });

    const allDonations = await dahira.treasurer.agent.get('/api/v1/diayante/donations');
    expect(allDonations.body.summary.cancelledCount).toBe(1);
    expect(allDonations.body.summary.confirmedTotal).toBe(0);
  });
});
