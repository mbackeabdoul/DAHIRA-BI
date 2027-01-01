import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — GET /api/v1/cash/active-members (RBAC & minimalité)', () => {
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

  it('returns minimal active members of own dahira sorted by fullName ASC for Treasurer (finances:manage without members:manage) and blocks others', async () => {
    const app = ctx.getApp();
    const dahiraA = await setupLot3Dahira(app, {
      prefix: 'FinDirA',
      phonePrefix: '7752000',
      ip: '198.51.100.52',
    });
    const dahiraB = await setupLot3Dahira(app, {
      prefix: 'FinDirB',
      phonePrefix: '7753000',
      ip: '198.51.100.53',
    });

    // Unauthenticated -> 401 UNAUTHORIZED
    const unauthRes = await request(app).get('/api/v1/cash/active-members');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.code).toBe('UNAUTHORIZED');

    // Secretary (members:manage only) and simple member -> 403 FORBIDDEN
    for (const agent of [dahiraA.secretary.agent, dahiraA.member1.agent]) {
      const forbiddenRes = await agent.get('/api/v1/cash/active-members');
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.code).toBe('FORBIDDEN');
    }

    // Treasurer (finances:manage without members:manage) -> 200 with Cache-Control: no-store
    // Verify Treasurer indeed cannot call /api/v1/members (members:manage)
    const membersForbidden = await dahiraA.treasurer.agent.get('/api/v1/members');
    expect(membersForbidden.status).toBe(403);
    expect(membersForbidden.body.code).toBe('FORBIDDEN');

    const res = await dahiraA.treasurer.agent.get('/api/v1/cash/active-members');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');

    const members = res.body.members as Array<Record<string, unknown>>;
    expect(Array.isArray(members)).toBe(true);

    // Must contain only active members of Dahira A (chef, treasurer, secretary, member1, member2)
    // and exclude disabledMember of Dahira A and all members of Dahira B
    const returnedIds = members.map((m) => m.id);
    expect(returnedIds).toContain(dahiraA.chef.memberId);
    expect(returnedIds).toContain(dahiraA.treasurer.memberId);
    expect(returnedIds).toContain(dahiraA.secretary.memberId);
    expect(returnedIds).toContain(dahiraA.member1.memberId);
    expect(returnedIds).toContain(dahiraA.member2.memberId);
    expect(returnedIds).not.toContain(dahiraA.disabledMember.memberId);
    expect(returnedIds).not.toContain(dahiraB.chef.memberId);
    expect(returnedIds).not.toContain(dahiraB.member1.memberId);
    expect(members).toHaveLength(5);

    // Strictly minimal payload: ONLY { id, fullName, memberNumber } — ZERO phone, ZERO passwordHash
    const rawBody = JSON.stringify(res.body);
    expect(rawBody).not.toContain('7752000');
    expect(rawBody).not.toContain('passwordHash');
    expect(rawBody).not.toContain('password_hash');

    for (const m of members) {
      expect(Object.keys(m).sort()).toEqual(['fullName', 'id', 'memberNumber']);
      expect(typeof m.id).toBe('string');
      expect(typeof m.fullName).toBe('string');
      expect(typeof m.memberNumber).toBe('string');
      expect(m).not.toHaveProperty('phone');
    }

    // Sorted by fullName ASC
    const names = members.map((m) => m.fullName as string);
    const sortedNames = [...names].sort((a, b) => a.localeCompare(b));
    expect(names).toEqual(sortedNames);
  });
});
