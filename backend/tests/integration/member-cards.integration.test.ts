import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 3 Cartes de membre & QR non sensible', () => {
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

  it('L3-12, L3-13, Q6: active member reads own card via /me/card and /:ownId/card with strictly non-sensitive QR payload', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'CardA',
      phonePrefix: '7743000',
      ip: '198.51.100.43',
    });

    // Record financial activity for member1 to prove zero financial leakage in card / QR
    await dahira.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahira.member1.memberId,
      amount: 15000,
      causeLabel: 'Ziar Carte',
      receiptReference: 'REC-CARD-FIN-1',
    });

    const meCard = await dahira.member1.agent.get('/api/v1/members/me/card');
    expect(meCard.status).toBe(200);
    expect(meCard.headers['cache-control']).toBe('no-store');
    expect(meCard.body.card).toMatchObject({
      dahiraName: 'Dahira CardA',
      dahiraCity: 'Dakar',
      fullName: dahira.member1.fullName,
      status: 'active',
    });
    expect(meCard.body.card.memberNumber).toMatch(/^DH-\d+$/);
    expect(meCard.body.card.joinedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Own memberId route returns exact same card
    const ownIdCard = await dahira.member1.agent.get(
      `/api/v1/members/${dahira.member1.memberId}/card`,
    );
    expect(ownIdCard.status).toBe(200);
    expect(ownIdCard.headers['cache-control']).toBe('no-store');
    expect(ownIdCard.body.card).toEqual(meCard.body.card);

    // Strictly non-sensitive QR payload: only { v: 1, dahira, memberNumber, fullName, joinedAt }
    const parsedQr = JSON.parse(meCard.body.card.qrPayload) as Record<string, unknown>;
    expect(Object.keys(parsedQr).sort()).toEqual([
      'dahira',
      'fullName',
      'joinedAt',
      'memberNumber',
      'v',
    ]);
    expect(parsedQr).toEqual({
      v: 1,
      dahira: 'Dahira CardA',
      memberNumber: meCard.body.card.memberNumber,
      fullName: dahira.member1.fullName,
      joinedAt: meCard.body.card.joinedAt,
    });

    // Zero sensitive data anywhere in body or QR payload
    const serialized = JSON.stringify(meCard.body);
    expect(serialized).not.toContain(dahira.member1.phone);
    expect(serialized).not.toContain('phone');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('password_hash');
    expect(serialized).not.toContain('amount');
    expect(serialized).not.toContain('balance');
    expect(serialized).not.toContain('15000');
  });

  it('L3-12, RM-04, RM-05, RM-15: allows Secretary & Dieuwrigne, blocks Member & Treasurer (403 before DB), and enforces cross-dahira 404', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'CardSecA',
      phonePrefix: '7744000',
      ip: '198.51.100.44',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'CardSecB',
      phonePrefix: '7745000',
      ip: '198.51.100.45',
    });

    // Secretary (members:manage) and Dieuwrigne can read another active member's card
    for (const manager of [dahiraA.secretary.agent, dahiraA.chef.agent]) {
      const res = await manager.get(`/api/v1/members/${dahiraA.member1.memberId}/card`);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.card.fullName).toBe(dahiraA.member1.fullName);
    }

    // Simple member AND Treasurer (finances:manage without members:manage) get 403 FORBIDDEN
    // for another member in same dahira AND for a UUID from another dahira (permission checked BEFORE DB!)
    for (const unauthorized of [dahiraA.member1.agent, dahiraA.treasurer.agent]) {
      const sameDahiraOther = await unauthorized.get(
        `/api/v1/members/${dahiraA.member2.memberId}/card`,
      );
      expect(sameDahiraOther.status).toBe(403);
      expect(sameDahiraOther.body.code).toBe('FORBIDDEN');
      expect(sameDahiraOther.headers['cache-control']).toBe('no-store');

      const otherDahiraUuid = await unauthorized.get(
        `/api/v1/members/${dahiraB.member1.memberId}/card`,
      );
      expect(otherDahiraUuid.status).toBe(403);
      expect(otherDahiraUuid.body.code).toBe('FORBIDDEN');
    }

    // Invalid UUID for authorized manager -> 400 VALIDATION_ERROR
    const invalidUuid = await dahiraA.secretary.agent.get('/api/v1/members/not-a-uuid/card');
    expect(invalidUuid.status).toBe(400);
    expect(invalidUuid.body.code).toBe('VALIDATION_ERROR');

    // RM-15: Secretary & Dieuwrigne requesting Dahira B member card -> 404 NOT_FOUND
    for (const manager of [dahiraA.secretary.agent, dahiraA.chef.agent]) {
      const crossRes = await manager.get(`/api/v1/members/${dahiraB.member1.memberId}/card`);
      expect(crossRes.status).toBe(404);
      expect(crossRes.body.code).toBe('NOT_FOUND');
      expect(JSON.stringify(crossRes.body)).not.toContain(dahiraB.member1.fullName);
    }
  });

  it('L3-12, L3-13, Q6, RM-13: blocks disabled member card (400 MEMBER_DISABLED) even for Dieuwrigne/Secretary and rejects disabled session', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'CardDis',
      phonePrefix: '7746000',
      ip: '198.51.100.46',
    });

    // Dieuwrigne & Secretary get 400 MEMBER_DISABLED on disabled member's card
    for (const manager of [dahira.chef.agent, dahira.secretary.agent]) {
      const res = await manager.get(`/api/v1/members/${dahira.disabledMember.memberId}/card`);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('MEMBER_DISABLED');
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.card).toBeUndefined();
    }

    // Active member gets disabled -> existing session is revoked -> 401 UNAUTHORIZED on /me/card
    const disableRes = await dahira.chef.agent
      .patch(`/api/v1/members/${dahira.member2.memberId}/status`)
      .send({ status: 'disabled' });
    expect(disableRes.status).toBe(200);

    const revokedSessionRes = await dahira.member2.agent.get('/api/v1/members/me/card');
    expect(revokedSessionRes.status).toBe(401);
    expect(revokedSessionRes.body.code).toBe('UNAUTHORIZED');

    // Unauthenticated request -> 401 UNAUTHORIZED
    const anonRes = await request(app).get('/api/v1/members/me/card');
    expect(anonRes.status).toBe(401);
  });
});
