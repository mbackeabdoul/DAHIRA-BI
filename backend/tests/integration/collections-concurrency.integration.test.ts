import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)(
  'Integration PostgreSQL — Concurrence Lot 3 (verrou finance pg_advisory_xact_lock)',
  () => {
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

    it('RM-12 concurrency: Promise.all between collection payment and close is strictly serialized with zero inconsistent state', async () => {
      const app = ctx.getApp();
      const dahira = await setupLot3Dahira(app, {
        prefix: 'ConcClose',
        phonePrefix: '7726000',
        ip: '198.51.100.21',
      });

      const createRes = await dahira.treasurer.agent.post('/api/v1/collections').send({
        name: 'Collecte Course Clôture',
        amountPerMember: 5000,
        scope: 'all_active',
      });
      expect(createRes.status).toBe(201);
      const collectionId = createRes.body.collection.id as string;

      const [payRes, closeRes] = await Promise.all([
        dahira.treasurer.agent.post(`/api/v1/collections/${collectionId}/payments`).send({
          memberId: dahira.member1.memberId,
          amount: 5000,
          receiptReference: 'REC-RACE-CLOSE-1',
        }),
        dahira.treasurer.agent.post(`/api/v1/collections/${collectionId}/close`),
      ]);

      expect(closeRes.status).toBe(200);
      expect([201, 409]).toContain(payRes.status);

      const paymentsInDb = await ctx.prisma.collectionPayment.findMany({
        where: { dahiraId: dahira.dahiraId, collectionId },
      });
      const cashInDb = await ctx.prisma.cashEntry.findMany({
        where: { dahiraId: dahira.dahiraId, entryType: 'collection' },
      });

      if (payRes.status === 201) {
        expect(paymentsInDb).toHaveLength(1);
        expect(cashInDb).toHaveLength(1);
      } else {
        expect(payRes.body.code).toBe('COLLECTION_CLOSED');
        expect(paymentsInDb).toHaveLength(0);
        expect(cashInDb).toHaveLength(0);
      }

      // Any subsequent payment is always rejected with 409 COLLECTION_CLOSED
      const afterClose = await dahira.treasurer.agent
        .post(`/api/v1/collections/${collectionId}/payments`)
        .send({
          memberId: dahira.member2.memberId,
          amount: 5000,
          receiptReference: 'REC-RACE-CLOSE-2',
        });
      expect(afterClose.status).toBe(409);
      expect(afterClose.body.code).toBe('COLLECTION_CLOSED');
    });

    it('Q1 concurrency: Promise.all of two confirmations on the same pending Diayante allows strictly one 200 and one 409 ALREADY_CONFIRMED', async () => {
      const app = ctx.getApp();
      const dahira = await setupLot3Dahira(app, {
        prefix: 'ConcDia',
        phonePrefix: '7727000',
        ip: '198.51.100.22',
      });

      const declRes = await dahira.member1.agent.post('/api/v1/diayante/declarations').send({
        amount: 10000,
        causeLabel: 'Aide médicale urgente',
      });
      expect(declRes.status).toBe(201);
      const donationId = declRes.body.donation.id as string;

      const [c1, c2] = await Promise.all([
        dahira.treasurer.agent
          .post(`/api/v1/diayante/donations/${donationId}/confirm`)
          .send({ receiptReference: 'REC-DIA-RACE-1' }),
        dahira.treasurer.agent
          .post(`/api/v1/diayante/donations/${donationId}/confirm`)
          .send({ receiptReference: 'REC-DIA-RACE-2' }),
      ]);

      const statuses = [c1.status, c2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const failed = c1.status === 409 ? c1 : c2;
      expect(failed.body.code).toBe('ALREADY_CONFIRMED');

      const cashEntries = await ctx.prisma.cashEntry.findMany({
        where: { dahiraId: dahira.dahiraId, entryType: 'diayante' },
      });
      expect(cashEntries).toHaveLength(1);
      expect(cashEntries[0]?.amount).toBe(10000);
    });

    it('RM-08 concurrency: Promise.all of two collection payments with the same receiptReference allows strictly one 201 and one 409', async () => {
      const app = ctx.getApp();
      const dahira = await setupLot3Dahira(app, {
        prefix: 'ConcRec',
        phonePrefix: '7728000',
        ip: '198.51.100.23',
      });

      const colRes = await dahira.treasurer.agent.post('/api/v1/collections').send({
        name: 'Collecte Course Reçu',
        targetAmount: 20000,
        scope: 'all_active',
      });
      expect(colRes.status).toBe(201);
      const collectionId = colRes.body.collection.id as string;

      const [p1, p2] = await Promise.all([
        dahira.treasurer.agent.post(`/api/v1/collections/${collectionId}/payments`).send({
          memberId: dahira.member1.memberId,
          amount: 4000,
          receiptReference: 'REC-DUP-RACE-01',
        }),
        dahira.treasurer.agent.post(`/api/v1/collections/${collectionId}/payments`).send({
          memberId: dahira.member2.memberId,
          amount: 6000,
          receiptReference: 'REC-DUP-RACE-01',
        }),
      ]);

      const statuses = [p1.status, p2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const failed = p1.status === 409 ? p1 : p2;
      expect(failed.body.code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');

      const paymentsInDb = await ctx.prisma.collectionPayment.findMany({
        where: { dahiraId: dahira.dahiraId, collectionId },
      });
      const cashInDb = await ctx.prisma.cashEntry.findMany({
        where: { dahiraId: dahira.dahiraId, entryType: 'collection' },
      });
      expect(paymentsInDb).toHaveLength(1);
      expect(cashInDb).toHaveLength(1);
    });
  },
);
