import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  createActiveMember,
  createLot3TestContext,
  createRoleAndAssign,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — GET /api/v1/events/active-members (RBAC & minimalité)', () => {
  const ctx = createLot3TestContext();

  beforeAll(async () => { await ctx.init(); });
  beforeEach(async () => { await ctx.reset(); });
  afterAll(async () => { await ctx.teardown(); });

    it('returns minimal active members of own dahira sorted by fullName ASC for custom events:manage role (without members:manage) and blocks others', async () => {
      const app = ctx.getApp();
      const dahiraA = await setupLot3Dahira(app, {
        prefix: 'EvtDirA',
        phonePrefix: '7754000',
        ip: '198.51.100.54',
      });
      const dahiraB = await setupLot3Dahira(app, {
        prefix: 'EvtDirB',
        phonePrefix: '7755000',
        ip: '198.51.100.55',
      });

      const eventManager = await createActiveMember(app, dahiraA.chef.agent, {
        fullName: 'Responsable EventsA',
        phone: '775400009',
      });
      await createRoleAndAssign(
        dahiraA.chef.agent,
        'Commission Organisation',
        ['events:manage'],
        eventManager.memberId,
      );

      // Unauthenticated -> 401 UNAUTHORIZED
      const unauthRes = await request(app).get('/api/v1/events/active-members');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.code).toBe('UNAUTHORIZED');

      // Treasurer (finances:manage) and simple member -> 403 FORBIDDEN
      for (const agent of [dahiraA.treasurer.agent, dahiraA.member1.agent]) {
        const forbiddenRes = await agent.get('/api/v1/events/active-members');
        expect(forbiddenRes.status).toBe(403);
        expect(forbiddenRes.body.code).toBe('FORBIDDEN');
      }

      // Custom events:manage profile cannot access /api/v1/members (members:manage)
      const membersForbidden = await eventManager.agent.get('/api/v1/members');
      expect(membersForbidden.status).toBe(403);
      expect(membersForbidden.body.code).toBe('FORBIDDEN');

      // Custom events:manage profile gets 200 + Cache-Control: no-store on /api/v1/events/active-members
      const res = await eventManager.agent.get('/api/v1/events/active-members');
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');

      const members = res.body.members as Array<Record<string, unknown>>;
      expect(Array.isArray(members)).toBe(true);
      const returnedIds = members.map((m) => m.id);
      expect(returnedIds).toContain(dahiraA.chef.memberId);
      expect(returnedIds).toContain(eventManager.memberId);
      expect(returnedIds).toContain(dahiraA.member1.memberId);
      expect(returnedIds).not.toContain(dahiraA.disabledMember.memberId);
      expect(returnedIds).not.toContain(dahiraB.chef.memberId);
      expect(returnedIds).not.toContain(dahiraB.member1.memberId);
      expect(members).toHaveLength(6);

      // Strictly minimal payload: ONLY { id, fullName, memberNumber } — ZERO phone, ZERO passwordHash
      const rawBody = JSON.stringify(res.body);
      expect(rawBody).not.toContain('7754000');
      expect(rawBody).not.toContain('passwordHash');
      expect(rawBody).not.toContain('password_hash');

      for (const m of members) {
        expect(Object.keys(m).sort()).toEqual(['fullName', 'id', 'memberNumber']);
        expect(m).not.toHaveProperty('phone');
      }

      const names = members.map((m) => m.fullName as string);
      const sortedNames = [...names].sort((a, b) => a.localeCompare(b));
      expect(names).toEqual(sortedNames);
    });
});
