import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import { addMonths, getCurrentYearMonthAndDay } from '../../src/domain/sass.js';
import { loadConfig } from '../../src/infrastructure/config.js';
import { createPrismaClient } from '../../src/infrastructure/prisma.js';
import { initializeSuperAdmin } from '../../src/scripts/init-super-admin.js';

// Strictly use TEST_DATABASE_URL (never wipe dev DATABASE_URL)
const testDbUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDbUrl)(
  'Integration PostgreSQL — Lot 2 API (Sass, Immutable Cash, CSV Import, Concurrency, RM-03..18)',
  () => {
    const prisma = createPrismaClient(testDbUrl);
    const config = {
      ...loadConfig(),
      cookieSecure: false,
    };
    let app: Express;

    async function resetDatabase() {
      await prisma.$transaction([
        prisma.activityLog.deleteMany(),
        prisma.eventParticipant.deleteMany(),
        prisma.collectionPayment.deleteMany(),
        prisma.collectionParticipant.deleteMany(),
        prisma.collection.deleteMany(),
        prisma.event.deleteMany(),
        prisma.diayanteDonation.deleteMany(),
        prisma.diayanteCampaign.deleteMany(),
        prisma.sassPaymentAllocation.deleteMany(),
        prisma.sassPayment.deleteMany(),
        prisma.sassExemption.deleteMany(),
        prisma.cashEntry.deleteMany(),
        prisma.sassMonthlyRate.deleteMany(),
        prisma.sassConfig.deleteMany(),
        prisma.roleAssignment.deleteMany(),
        prisma.rolePermission.deleteMany(),
        prisma.role.deleteMany(),
        prisma.dahiraStatusEvent.deleteMany(),
        prisma.session.deleteMany(),
        prisma.member.deleteMany(),
        prisma.account.deleteMany(),
        prisma.dahira.deleteMany(),
        prisma.registrationRateRecord.deleteMany(),
        prisma.loginAttempt.deleteMany(),
        prisma.loginBlock.deleteMany(),
      ]);
    }

    beforeAll(async () => {
      await prisma.$connect();
      app = createApp(prisma, config);
    });

    beforeEach(async () => {
      await resetDatabase();
    });

    afterAll(async () => {
      await resetDatabase();
      await prisma.$disconnect();
    });

    async function registerDahira(opts: {
      name: string;
      city: string;
      fullName: string;
      phone: string;
      ip?: string;
    }) {
      const agent = request.agent(app);
      const req = agent.post('/api/v1/auth/registrations');
      if (opts.ip) req.set('X-Forwarded-For', opts.ip);
      const res = await req.send({
        name: opts.name,
        city: opts.city,
        fullName: opts.fullName,
        phone: opts.phone,
        password: 'Secret2026!',
      });
      expect(res.status).toBe(201);
      return {
        agent,
        dahiraId: res.body.dahira.id as string,
        memberId: res.body.member.id as string,
        accountId: res.body.account.id as string,
      };
    }

    async function createActiveMemberWithAgent(
      chefAgent: request.Agent,
      opts: { fullName: string; phone: string; joinedAt?: string },
    ) {
      const res = await chefAgent.post('/api/v1/members').send(opts);
      expect(res.status).toBe(201);
      const memberId = res.body.member.id as string;
      const tempPwd = res.body.temporaryPassword as string;

      const memberAgent = request.agent(app);
      const loginRes = await memberAgent.post('/api/v1/auth/sessions').send({
        phone: opts.phone,
        password: tempPwd,
      });
      expect(loginRes.status).toBe(200);
      const changeRes = await memberAgent.post('/api/v1/auth/password/change').send({
        currentPassword: tempPwd,
        newPassword: 'MemberPass2026!',
      });
      expect(changeRes.status).toBe(204);

      return { agent: memberAgent, memberId, phone: opts.phone };
    }

    it('L2-01 & RM-07: Sass config CRUD, validation, and non-retroactive monthly rate update', async () => {
      const { agent: chef, memberId } = await registerDahira({
        name: 'Dahira Sass Config',
        city: 'Dakar',
        fullName: 'Chef Config',
        phone: '771100001',
        ip: '198.51.100.1',
      });

      // Before configuration: GET returns null, payment rejected with SASS_NOT_CONFIGURED
      const before = await chef.get('/api/v1/sass/config');
      expect(before.status).toBe(200);
      expect(before.body.config).toBeNull();

      const payUnconfigured = await chef.post('/api/v1/sass/payments').send({
        memberId,
        amount: 2000,
        receiptReference: 'REC-UNCONF-01',
      });
      expect(payUnconfigured.status).toBe(400);
      expect(payUnconfigured.body.code).toBe('SASS_NOT_CONFIGURED');

      // Invalid amounts & parameters -> 400 VALIDATION_ERROR (RM-07)
      for (const badBody of [
        { monthlyAmount: 0, dueDay: 10, lateThresholdMonths: 2 },
        { monthlyAmount: -2000, dueDay: 10, lateThresholdMonths: 2 },
        { monthlyAmount: 1500.5, dueDay: 10, lateThresholdMonths: 2 },
        { monthlyAmount: 'deux mille', dueDay: 10, lateThresholdMonths: 2 },
        { monthlyAmount: 2000, dueDay: 0, lateThresholdMonths: 2 },
        { monthlyAmount: 2000, dueDay: 29, lateThresholdMonths: 2 },
        { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: 0 },
        { monthlyAmount: 2000, dueDay: 10, lateThresholdMonths: -1 },
      ]) {
        const badRes = await chef.put('/api/v1/sass/config').send(badBody);
        expect(badRes.status).toBe(400);
        expect(badRes.body.code).toBe('VALIDATION_ERROR');
      }

      // First configuration -> applies immediately to current month
      const { month: currentMonth } = getCurrentYearMonthAndDay(new Date());
      const nextMonth = addMonths(currentMonth, 1);

      const conf1 = await chef.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });
      expect(conf1.status).toBe(200);
      expect(conf1.body.config).toMatchObject({
        monthlyAmount: 2000,
        currentMonthAmount: 2000,
        nextMonthAmount: 2000,
        nextEffectiveFromMonth: null,
        dueDay: 10,
        lateThresholdMonths: 2,
        firstConfiguredMonth: currentMonth,
      });

      // Pay partial 1000 for current month (expectedAmount = 2000)
      const p1 = await chef.post('/api/v1/sass/payments').send({
        memberId,
        amount: 1000,
        receiptReference: 'REC-CFG-01',
      });
      expect(p1.status).toBe(201);
      expect(p1.body.allocations).toEqual([
        { month: currentMonth, expectedAmount: 2000, allocatedAmount: 1000 },
      ]);

      // Update rate to 3000 -> applies ONLY to nextMonth (non-retroactive!)
      const conf2 = await chef.put('/api/v1/sass/config').send({
        monthlyAmount: 3000,
        dueDay: 12,
        lateThresholdMonths: 2,
      });
      expect(conf2.status).toBe(200);
      expect(conf2.body.config).toMatchObject({
        monthlyAmount: 3000,
        currentMonthAmount: 2000,
        nextMonthAmount: 3000,
        nextEffectiveFromMonth: nextMonth,
        dueDay: 12,
      });

      // Pay 2500 -> completes currentMonth with 1000 (at 2000, NOT 3000!) and allocates 1500 to nextMonth (at 3000)
      const p2 = await chef.post('/api/v1/sass/payments').send({
        memberId,
        amount: 2500,
        receiptReference: 'REC-CFG-02',
      });
      expect(p2.status).toBe(201);
      expect(p2.body.allocations).toEqual([
        { month: currentMonth, expectedAmount: 2000, allocatedAmount: 1000 },
        { month: nextMonth, expectedAmount: 3000, allocatedAmount: 1500 },
      ]);
    });

    it('L2-02, L2-03, L2-04, L2-05, RM-07, RM-08, RM-13, Q5: Sass payments allocation (arrears/current/advance), exemptions, overview filtering, disabled vs late, and RM-05 member privacy', async () => {
      const { agent: chefA, dahiraId: dahiraAId } = await registerDahira({
        name: 'Dahira Sass A',
        city: 'Touba',
        fullName: 'Chef Sass A',
        phone: '771200001',
        ip: '198.51.100.2',
      });
      const { agent: chefB, memberId: memberBId } = await registerDahira({
        name: 'Dahira Sass B',
        city: 'Thiès',
        fullName: 'Chef Sass B',
        phone: '771200002',
        ip: '198.51.100.2',
      });

      await chefA.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });
      await chefB.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });

      // Backdate dahiraA config by 3 months to simulate arrears & lateThresholdMonths cleanly
      const { month: currentMonth } = getCurrentYearMonthAndDay(new Date());
      const mMinus3 = addMonths(currentMonth, -3);
      const mMinus1 = addMonths(currentMonth, -1);
      const mPlus1 = addMonths(currentMonth, 1);

      await prisma.sassConfig.update({
        where: { dahiraId: dahiraAId },
        data: { firstConfiguredMonth: mMinus3 },
      });
      await prisma.sassMonthlyRate.updateMany({
        where: { dahiraId: dahiraAId },
        data: { effectiveFromMonth: mMinus3 },
      });

      // Create members: m1 (arrears M-1), m2 (3 months late -> sassStatus 'late', active), m3 (exempt), m4 (disabled)
      const m1 = await createActiveMemberWithAgent(chefA, {
        fullName: 'Membre Imputation',
        phone: '771200011',
        joinedAt: `${mMinus1}-01T00:00:00.000Z`,
      });
      const m2 = await createActiveMemberWithAgent(chefA, {
        fullName: 'Membre En Retard',
        phone: '771200012',
        joinedAt: `${mMinus3}-01T00:00:00.000Z`,
      });
      const m3 = await createActiveMemberWithAgent(chefA, {
        fullName: 'Membre Exonere',
        phone: '771200013',
        joinedAt: `${currentMonth}-01T00:00:00.000Z`,
      });
      const m4 = await createActiveMemberWithAgent(chefA, {
        fullName: 'Membre Desactive',
        phone: '771200014',
        joinedAt: `${mMinus3}-01T00:00:00.000Z`,
      });
      await chefA.patch(`/api/v1/members/${m4.memberId}/status`).send({ status: 'disabled' });

      // Invalid payment amounts -> 400 VALIDATION_ERROR (RM-07)
      for (const badAmount of [0, -500, 1250.75, 'mille']) {
        const res = await chefA.post('/api/v1/sass/payments').send({
          memberId: m1.memberId,
          amount: badAmount,
          receiptReference: 'REC-BAD-AMT',
        });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }

      // Disabled member payment -> 400 MEMBER_DISABLED (RM-13)
      const disabledPay = await chefA.post('/api/v1/sass/payments').send({
        memberId: m4.memberId,
        amount: 2000,
        receiptReference: 'REC-DISABLED-01',
      });
      expect(disabledPay.status).toBe(400);
      expect(disabledPay.body.code).toBe('MEMBER_DISABLED');

      // m4: Disabled member exemption -> 400 MEMBER_DISABLED (RM-13)
      const disabledExemption = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m4.memberId,
        months: [currentMonth],
        reason: 'Test membre desactive',
      });
      expect(disabledExemption.status).toBe(400);
      expect(disabledExemption.body.code).toBe('MEMBER_DISABLED');

      // Advance/arrears allocation: paying 5000 for m1 allocates 2000 to M-1, 2000 to M, 1000 to M+1
      const pay5000 = await chefA.post('/api/v1/sass/payments').send({
        memberId: m1.memberId,
        amount: 5000,
        receiptReference: 'REC-2026-001',
      });
      expect(pay5000.status).toBe(201);
      expect(pay5000.body.allocations).toEqual([
        { month: mMinus1, expectedAmount: 2000, allocatedAmount: 2000 },
        { month: currentMonth, expectedAmount: 2000, allocatedAmount: 2000 },
        { month: mPlus1, expectedAmount: 2000, allocatedAmount: 1000 },
      ]);
      expect(pay5000.body.cashEntry.entryType).toBe('sass_monthly');
      expect(pay5000.body.cashEntry.amount).toBe(5000);

      // Duplicate receipt in same dahira -> 409 RECEIPT_REFERENCE_ALREADY_EXISTS (RM-08)
      const dupReceiptA = await chefA.post('/api/v1/sass/payments').send({
        memberId: m2.memberId,
        amount: 2000,
        receiptReference: 'REC-2026-001',
      });
      expect(dupReceiptA.status).toBe(409);
      expect(dupReceiptA.body.code).toBe('RECEIPT_REFERENCE_ALREADY_EXISTS');

      // Same receipt in Dahira B -> 201 allowed (RM-08 + RM-15)
      const sameReceiptB = await chefB.post('/api/v1/sass/payments').send({
        memberId: memberBId,
        amount: 2000,
        receiptReference: 'REC-2026-001',
      });
      expect(sameReceiptB.status).toBe(201);

      // Q5: Late member (m2) has sassStatus 'late', remains active, can log in and pay
      const m2Sass = await m2.agent.get('/api/v1/sass/me');
      expect(m2Sass.status).toBe(200);
      expect(m2Sass.body.sassStatus).toBe('late');
      expect(m2Sass.body.unpaidDueMonthsCount).toBeGreaterThanOrEqual(3);
      expect(m2Sass.body.member.status).toBe('active');

      const m2Login = await request(app).post('/api/v1/auth/sessions').send({
        phone: m2.phone,
        password: 'MemberPass2026!',
      });
      expect(m2Login.status).toBe(200);

      // Exemptions (L2-03)
      const badEx = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m3.memberId,
        months: ['2026-13'],
      });
      expect(badEx.status).toBe(400);
      expect(badEx.body.code).toBe('VALIDATION_ERROR');

      const paidEx = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m1.memberId,
        months: [currentMonth],
      });
      expect(paidEx.status).toBe(409);
      expect(paidEx.body.code).toBe('MONTH_ALREADY_PAID');

      const exRes = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m3.memberId,
        months: [currentMonth, mPlus1],
        reason: 'Situation sociale',
      });
      expect(exRes.status).toBe(201);
      expect(exRes.body.exemptions).toHaveLength(2);
      const exIdToDelete = exRes.body.exemptions[1].id as string;

      // Duplicate exemption -> 409 EXEMPTION_ALREADY_EXISTS
      const dupEx = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m3.memberId,
        months: [currentMonth],
      });
      expect(dupEx.status).toBe(409);
      expect(dupEx.body.code).toBe('EXEMPTION_ALREADY_EXISTS');

      // Overview filtering & separation of disabled vs late (L2-04, Q5) + S2 Cache-Control: no-store
      const overviewLate = await chefA.get(
        `/api/v1/sass/overview?month=${currentMonth}&status=late`,
      );
      expect(overviewLate.status).toBe(200);
      expect(overviewLate.headers['cache-control']).toBe('no-store');
      expect(overviewLate.body.summary.disabledMembersCount).toBe(1);
      expect(overviewLate.body.summary.exemptCount).toBe(1);
      expect(overviewLate.body.members.some((m: { memberId: string }) => m.memberId === m2.memberId)).toBe(true);
      // Disabled member must NOT appear under status=late
      expect(overviewLate.body.members.some((m: { memberId: string }) => m.memberId === m4.memberId)).toBe(false);
      // M2: summary.lateCount must strictly match the number of rows returned by ?status=late
      expect(overviewLate.body.members).toHaveLength(overviewLate.body.summary.lateCount);

      // M2: Exempting a member with arrears (m2) on currentMonth removes them from ?status=late and places them in ?status=exempt
      const m2ExemptRes = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: m2.memberId,
        months: [currentMonth],
        reason: 'Exonération mois courant',
      });
      expect(m2ExemptRes.status).toBe(201);
      const m2ExId = m2ExemptRes.body.exemptions[0].id as string;

      const overviewLateAfterEx = await chefA.get(
        `/api/v1/sass/overview?month=${currentMonth}&status=late`,
      );
      expect(overviewLateAfterEx.status).toBe(200);
      expect(
        overviewLateAfterEx.body.members.some((m: { memberId: string }) => m.memberId === m2.memberId),
      ).toBe(false);
      expect(overviewLateAfterEx.body.members).toHaveLength(
        overviewLateAfterEx.body.summary.lateCount,
      );

      const overviewExemptAfterEx = await chefA.get(
        `/api/v1/sass/overview?month=${currentMonth}&status=exempt`,
      );
      expect(overviewExemptAfterEx.status).toBe(200);
      expect(
        overviewExemptAfterEx.body.members.some(
          (m: { memberId: string }) => m.memberId === m2.memberId,
        ),
      ).toBe(true);
      await chefA.delete(`/api/v1/sass/exemptions/${m2ExId}`);

      // Lift exemption on mPlus1 -> 204
      const delEx = await chefA.delete(`/api/v1/sass/exemptions/${exIdToDelete}`);
      expect(delEx.status).toBe(204);

      // RM-05: Simple member can read own Sass (/sass/me and /sass/members/:ownId) but NOT another member's (403)
      expect((await m1.agent.get('/api/v1/sass/me')).status).toBe(200);
      expect((await m1.agent.get(`/api/v1/sass/members/${m1.memberId}`)).status).toBe(200);
      const forbiddenOther = await m1.agent.get(`/api/v1/sass/members/${m2.memberId}`);
      expect(forbiddenOther.status).toBe(403);
      expect(forbiddenOther.body.code).toBe('FORBIDDEN');
    });

    it('L2-06..10, RM-07..11, Q1, Q2, Q3: Immutable cash (405), manual in, expense, balance guard, coupled Sass cancellation, and aggregated member summary', async () => {
      const { agent: chef, memberId: chefMemberId } = await registerDahira({
        name: 'Dahira Caisse',
        city: 'Dakar',
        fullName: 'Chef Caisse',
        phone: '771300001',
        ip: '198.51.100.3',
      });
      const simple = await createActiveMemberWithAgent(chef, {
        fullName: 'Simple Membre Caisse',
        phone: '771300002',
      });

      await chef.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });

      // Sass payment (2000 FCFA) -> creates cash entry
      const sassPay = await chef.post('/api/v1/sass/payments').send({
        memberId: simple.memberId,
        amount: 2000,
        receiptReference: 'REC-CS-01',
      });
      expect(sassPay.status).toBe(201);
      const sassCashEntryId = sassPay.body.cashEntry.id as string;

      // m4 / RM-07: Invalid amounts (0, negative, decimal) & empty label/category rejected on /cash/entries/in and /cash/entries/out
      for (const badIn of [
        { amount: 0, label: 'Don nul', receiptReference: 'REC-BAD-IN-1' },
        { amount: -100, label: 'Don negatif', receiptReference: 'REC-BAD-IN-2' },
        { amount: 150.5, label: 'Don decimal', receiptReference: 'REC-BAD-IN-3' },
        { amount: 1000, label: '   ', receiptReference: 'REC-BAD-IN-4' },
      ]) {
        const res = await chef.post('/api/v1/cash/entries/in').send(badIn);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }

      for (const badOut of [
        { amount: 0, category: 'supplies', label: 'Dep nulle', receiptReference: 'DEP-BAD-1' },
        { amount: -50, category: 'supplies', label: 'Dep neg', receiptReference: 'DEP-BAD-2' },
        { amount: 99.9, category: 'supplies', label: 'Dep dec', receiptReference: 'DEP-BAD-3' },
        { amount: 500, category: '', label: 'Cat vide', receiptReference: 'DEP-BAD-4' },
        { amount: 500, category: 'supplies', label: '   ', receiptReference: 'DEP-BAD-5' },
      ]) {
        const res = await chef.post('/api/v1/cash/entries/out').send(badOut);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('VALIDATION_ERROR');
      }

      // Manual in (10000 FCFA) -> balance 12000
      const manualIn = await chef.post('/api/v1/cash/entries/in').send({
        amount: 10000,
        label: 'Don ponctuel',
        receiptReference: 'REC-MAN-01',
      });
      expect(manualIn.status).toBe(201);
      expect(manualIn.headers['cache-control']).toBe('no-store');
      expect(manualIn.body.balance).toBe(12000);
      const manualEntryId = manualIn.body.entry.id as string;

      // Expense > balance (12001 FCFA) -> 409 INSUFFICIENT_BALANCE (RM-11 / Q1)
      const overExp = await chef.post('/api/v1/cash/entries/out').send({
        amount: 12001,
        category: 'event_logistics',
        label: 'Sono trop chère',
        receiptReference: 'DEP-001',
      });
      expect(overExp.status).toBe(409);
      expect(overExp.body.code).toBe('INSUFFICIENT_BALANCE');

      // Valid expense (4000 FCFA) -> balance 8000
      const okExp = await chef.post('/api/v1/cash/entries/out').send({
        amount: 4000,
        category: 'event_logistics',
        label: 'Location chaises',
        receiptReference: 'DEP-001',
      });
      expect(okExp.status).toBe(201);
      expect(okExp.body.balance).toBe(8000);

      // RM-09: PUT / PATCH / DELETE on cash entry -> 405 METHOD_NOT_ALLOWED + Allow: GET, POST
      for (const method of ['put', 'patch', 'delete'] as const) {
        const res = await chef[method](`/api/v1/cash/entries/${manualEntryId}`).send({
          amount: 1,
        });
        expect(res.status).toBe(405);
        expect(res.body.code).toBe('METHOD_NOT_ALLOWED');
        expect(res.headers.allow).toBe('GET, POST');
      }

      // Simple member calling DELETE gets 403 FORBIDDEN (auth/permissions before 405)
      const simpleDelete = await simple.agent.delete(`/api/v1/cash/entries/${manualEntryId}`);
      expect(simpleDelete.status).toBe(403);
      expect(simpleDelete.body.code).toBe('FORBIDDEN');

      // Q2: Simple member sees ONLY aggregated summary (no names, no receipts, no entries) + S2 Cache-Control: no-store
      const summaryRes = await simple.agent.get('/api/v1/cash/summary');
      expect(summaryRes.status).toBe(200);
      expect(summaryRes.headers['cache-control']).toBe('no-store');
      expect(Object.keys(summaryRes.body).sort()).toEqual([
        'balance',
        'month',
        'monthlyTotalIn',
        'monthlyTotalOut',
      ]);
      expect(summaryRes.body).toMatchObject({
        monthlyTotalIn: 12000,
        monthlyTotalOut: 4000,
        balance: 8000,
      });
      expect(JSON.stringify(summaryRes.body)).not.toContain('REC-');
      expect(JSON.stringify(summaryRes.body)).not.toContain('Simple Membre');

      // Simple member cannot access full cash journal -> 403 FORBIDDEN
      const simpleJournal = await simple.agent.get('/api/v1/cash/entries');
      expect(simpleJournal.status).toBe(403);
      expect(simpleJournal.body.code).toBe('FORBIDDEN');

      // RM-10: Cancel without reason -> 400 VALIDATION_ERROR
      const noReason = await chef
        .post(`/api/v1/cash/entries/${sassCashEntryId}/cancel`)
        .send({ reason: '   ' });
      expect(noReason.status).toBe(400);
      expect(noReason.body.code).toBe('VALIDATION_ERROR');

      // Q1: Cancelling manualIn (10000) when balance is 8000 would make balance negative -> 409 INSUFFICIENT_BALANCE
      const cancelWouldNeg = await chef
        .post(`/api/v1/cash/entries/${manualEntryId}/cancel`)
        .send({ reason: 'Annulation trop grosse' });
      expect(cancelWouldNeg.status).toBe(409);
      expect(cancelWouldNeg.body.code).toBe('INSUFFICIENT_BALANCE');

      // Q3: Cancel Sass cash entry (2000) -> 201, coupled SassPayment cancelled & member status recalculated!
      const beforeCancelSass = await simple.agent.get('/api/v1/sass/me');
      expect(beforeCancelSass.body.months[0].status).toBe('up_to_date');

      const cancelSass = await chef
        .post(`/api/v1/cash/entries/${sassCashEntryId}/cancel`)
        .send({ reason: 'Erreur de membre sélectionné' });
      expect(cancelSass.status).toBe(201);
      expect(cancelSass.body.balance).toBe(6000);
      expect(cancelSass.body.cancelledSassPaymentId).toBe(sassPay.body.payment.id);
      expect(cancelSass.body.reversalEntry.receiptReference).toBe('ANN-REC-CS-01');
      const reversalId = cancelSass.body.reversalEntry.id as string;

      const afterCancelSass = await simple.agent.get('/api/v1/sass/me');
      expect(afterCancelSass.body.months[0].status).not.toBe('up_to_date');
      expect(afterCancelSass.body.months[0].paidAmount).toBe(0);
      expect(afterCancelSass.body.payments[0].status).toBe('cancelled');

      // RM-10: Double cancellation -> 409 ALREADY_CANCELLED
      const doubleCancel = await chef
        .post(`/api/v1/cash/entries/${sassCashEntryId}/cancel`)
        .send({ reason: 'Deuxième fois' });
      expect(doubleCancel.status).toBe(409);
      expect(doubleCancel.body.code).toBe('ALREADY_CANCELLED');

      // RM-10: Cancelling a reversal -> 409 CANNOT_CANCEL_REVERSAL
      const cancelReversal = await chef
        .post(`/api/v1/cash/entries/${reversalId}/cancel`)
        .send({ reason: 'Annuler la contre-écriture' });
      expect(cancelReversal.status).toBe(409);
      expect(cancelReversal.body.code).toBe('CANNOT_CANCEL_REVERSAL');

      // Cash journal filters & totals verification
      const journal = await chef.get('/api/v1/cash/entries?type=reversal');
      expect(journal.status).toBe(200);
      expect(journal.body.balance).toBe(6000);
      expect(journal.body.totals).toEqual({
        sassMonthlyIn: 0,
        collectionIn: 0,
        diayanteIn: 0,
        manualIn: 10000,
        totalIn: 10000,
        expensesOut: 4000,
        netPeriod: 6000,
      });
      expect(journal.body.entries).toHaveLength(1);
      expect(journal.body.entries[0].reversalOfEntryId).toBe(sassCashEntryId);
      expect(chefMemberId).toBeTruthy();

      // m4: Expense exactly equal to remaining balance (6000 FCFA) leaves balance === 0
      const exactZeroExp = await chef.post('/api/v1/cash/entries/out').send({
        amount: 6000,
        category: 'other',
        label: 'Solde exact à zéro',
        receiptReference: 'DEP-EXACT-ZERO',
      });
      expect(exactZeroExp.status).toBe(201);
      expect(exactZeroExp.body.balance).toBe(0);
    });

    it('Concurrency (PostgreSQL pg_advisory_xact_lock): RM-11 concurrent expenses never go negative and RM-10 concurrent cancellations allow strictly one reversal', async () => {
      const { agent: chef, dahiraId } = await registerDahira({
        name: 'Dahira Concurrence',
        city: 'Dakar',
        fullName: 'Chef Concurrence',
        phone: '771400001',
        ip: '198.51.100.4',
      });

      const inRes = await chef.post('/api/v1/cash/entries/in').send({
        amount: 10000,
        label: 'Fonds initial',
        receiptReference: 'REC-CONC-IN',
      });
      expect(inRes.status).toBe(201);
      const entryId = inRes.body.entry.id as string;

      // Two simultaneous 7000 FCFA expenses against 10000 FCFA balance -> strictly 1x 201 and 1x 409 INSUFFICIENT_BALANCE
      const [exp1, exp2] = await Promise.all([
        chef.post('/api/v1/cash/entries/out').send({
          amount: 7000,
          category: 'supplies',
          label: 'Dépense concurrente 1',
          receiptReference: 'DEP-CONC-1',
        }),
        chef.post('/api/v1/cash/entries/out').send({
          amount: 7000,
          category: 'supplies',
          label: 'Dépense concurrente 2',
          receiptReference: 'DEP-CONC-2',
        }),
      ]);

      const expStatuses = [exp1.status, exp2.status].sort((a, b) => a - b);
      expect(expStatuses).toEqual([201, 409]);
      const failedExp = exp1.status === 409 ? exp1 : exp2;
      expect(failedExp.body.code).toBe('INSUFFICIENT_BALANCE');

      const summaryAfterExp = await chef.get('/api/v1/cash/summary');
      expect(summaryAfterExp.body.balance).toBe(3000);

      // Add another 10000 so entryId (10000) can be cancelled, then race two cancellations
      await chef.post('/api/v1/cash/entries/in').send({
        amount: 10000,
        label: 'Réserve',
        receiptReference: 'REC-CONC-IN-2',
      });

      const [c1, c2] = await Promise.all([
        chef.post(`/api/v1/cash/entries/${entryId}/cancel`).send({ reason: 'Course 1' }),
        chef.post(`/api/v1/cash/entries/${entryId}/cancel`).send({ reason: 'Course 2' }),
      ]);

      const cancelStatuses = [c1.status, c2.status].sort((a, b) => a - b);
      expect(cancelStatuses).toEqual([201, 409]);
      const failedCancel = c1.status === 409 ? c1 : c2;
      expect(failedCancel.body.code).toBe('ALREADY_CANCELLED');

      const reversalCount = await prisma.cashEntry.count({
        where: { dahiraId, reversalOfEntryId: entryId },
      });
      expect(reversalCount).toBe(1);
    });

    it('L2-11, L2-12, RM-03, RM-06, Q4: CSV template, preview (0 writes), partial confirm (no-store, no passwordHash), revalidation RM-06, NO_VALID_ROWS, and RM-03 mandatory password change', async () => {
      const { agent: chefA, dahiraId: dahiraAId } = await registerDahira({
        name: 'Dahira CSV A',
        city: 'Dakar',
        fullName: 'Chef CSV A',
        phone: '771500001',
        ip: '198.51.100.5',
      });
      const { agent: chefB } = await registerDahira({
        name: 'Dahira CSV B',
        city: 'Saint-Louis',
        fullName: 'Chef CSV B',
        phone: '771500099',
        ip: '198.51.100.5',
      });

      // Template download
      const tpl = await chefA.get('/api/v1/members/import/template');
      expect(tpl.status).toBe(200);
      expect(tpl.headers['content-type']).toContain('text/csv');
      expect(tpl.text).toContain('nom_complet,telephone,date_adhesion');

      // Invalid CSVs -> 400 INVALID_CSV
      for (const badCsv of [
        '',
        'nom_complet,telephone\nTest,\u0000bin',
        'telephone,date_adhesion\n771500111,2026-01-01',
        'nom_complet,date_adhesion\nTest,2026-01-01',
      ]) {
        const res = await chefA
          .post('/api/v1/members/import/preview')
          .send({ csvContent: badCsv });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('INVALID_CSV');
      }

      // Preview with raw text/csv: 2 valid + 4 invalid (empty name, bad phone, internal dup, cross-dahira phone RM-06)
      const mixedCsv = [
        'nom_complet,telephone,date_adhesion',
        'Awa Ndiaye,771500010,2026-02-01',
        'Ibrahima Fall,771500011,',
        ',771500012,2026-02-01',
        'Tel Invalide,abc,2026-02-01',
        'Doublon Awa,77 150 00 10,2026-02-01',
        'Deja Dans B,771500099,2026-02-01',
      ].join('\n');

      const previewRes = await chefA
        .post('/api/v1/members/import/preview')
        .set('Content-Type', 'text/csv')
        .send(mixedCsv);
      expect(previewRes.status).toBe(200);
      expect(previewRes.body.summary).toEqual({ totalRows: 6, validCount: 2, errorCount: 4 });

      // Zero DB writes on preview
      expect(await prisma.member.count({ where: { dahiraId: dahiraAId } })).toBe(1);

      // Between preview and confirm, Dahira B registers 771500011 (RM-06 revalidation test!)
      const raceB = await chefB.post('/api/v1/members').send({
        fullName: 'Pris Par B',
        phone: '771500011',
      });
      expect(raceB.status).toBe(201);

      // Confirm partial import -> creates ONLY Awa Ndiaye (771500010), skips the 5 others!
      const confirmRes = await chefA
        .post('/api/v1/members/import/confirm')
        .send({ csvContent: mixedCsv });
      expect(confirmRes.status).toBe(201);
      expect(confirmRes.headers['cache-control']).toContain('no-store');
      expect(JSON.stringify(confirmRes.body)).not.toContain('passwordHash');
      expect(JSON.stringify(confirmRes.body)).not.toContain('password_hash');
      expect(confirmRes.body.summary).toEqual({
        totalRows: 6,
        createdCount: 1,
        skippedCount: 5,
      });
      expect(confirmRes.body.created).toHaveLength(1);

      const createdAwa = confirmRes.body.created[0];
      const awaTempPwd = createdAwa.temporaryPassword as string;
      expect(awaTempPwd.length).toBeGreaterThanOrEqual(12);

      // Cannot reread temporary password
      const reread = await chefA.get(`/api/v1/members/${createdAwa.member.id}`);
      expect(reread.status).toBe(200);
      expect(JSON.stringify(reread.body)).not.toContain(awaTempPwd);

      // Confirming the exact same CSV again now has 0 valid rows -> 400 NO_VALID_ROWS with skipped details
      const noValidRes = await chefA
        .post('/api/v1/members/import/confirm')
        .send({ csvContent: mixedCsv });
      expect(noValidRes.status).toBe(400);
      expect(noValidRes.body.code).toBe('NO_VALID_ROWS');
      expect(noValidRes.body.skipped).toHaveLength(6);

      // RM-03 on imported member: login succeeds, blocked before password change, works after change
      const awaAgent = request.agent(app);
      const awaLogin = await awaAgent.post('/api/v1/auth/sessions').send({
        phone: '771500010',
        password: awaTempPwd,
      });
      expect(awaLogin.status).toBe(200);
      expect(awaLogin.body.account.mustChangePassword).toBe(true);

      const blockedSass = await awaAgent.get('/api/v1/sass/me');
      expect(blockedSass.status).toBe(403);
      expect(blockedSass.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

      const blockedCash = await awaAgent.get('/api/v1/cash/summary');
      expect(blockedCash.status).toBe(403);
      expect(blockedCash.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

      const chPwd = await awaAgent.post('/api/v1/auth/password/change').send({
        currentPassword: awaTempPwd,
        newPassword: 'AwaNewPassword2026!',
      });
      expect(chPwd.status).toBe(204);

      expect((await awaAgent.get('/api/v1/sass/me')).status).toBe(200);
      expect((await awaAgent.get('/api/v1/cash/summary')).status).toBe(200);
    });

    it('L2-13, RM-04, RM-15, RM-16, RM-18: Permissions matrix, immediate role revocation, multi-dahira 404 isolation, suspended dahira 403, super admin 403, and unauthenticated 401', async () => {
      // Unauthenticated -> 401 (never 403)
      expect((await request(app).get('/api/v1/sass/config')).status).toBe(401);
      expect((await request(app).get('/api/v1/cash/summary')).status).toBe(401);
      expect((await request(app).get('/api/v1/members/import/template')).status).toBe(401);

      const { agent: chefA, dahiraId: dahiraAId } = await registerDahira({
        name: 'Dahira Sec A',
        city: 'Dakar',
        fullName: 'Chef Sec A',
        phone: '771600001',
        ip: '198.51.100.6',
      });
      const { agent: chefB, memberId: memberBId } = await registerDahira({
        name: 'Dahira Sec B',
        city: 'Thiès',
        fullName: 'Chef Sec B',
        phone: '771600002',
        ip: '198.51.100.6',
      });

      await chefA.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });
      await chefB.put('/api/v1/sass/config').send({
        monthlyAmount: 2000,
        dueDay: 10,
        lateThresholdMonths: 2,
      });

      const entryB = await chefB.post('/api/v1/cash/entries/in').send({
        amount: 5000,
        label: 'Secret B',
        receiptReference: 'REC-B-01',
      });
      const entryBId = entryB.body.entry.id as string;

      const exB = await chefB.post('/api/v1/sass/exemptions').send({
        memberId: memberBId,
        months: ['2026-12'],
      });
      const exBId = exB.body.exemptions[0].id as string;

      // RM-15: Multi-dahira isolation -> 404 on ALL targeted Lot 2 routes with zero data leak
      const iso1 = await chefA.post('/api/v1/sass/payments').send({
        memberId: memberBId,
        amount: 2000,
        receiptReference: 'REC-ISO-1',
      });
      expect(iso1.status).toBe(404);

      const iso2 = await chefA.get(`/api/v1/sass/members/${memberBId}`);
      expect(iso2.status).toBe(404);
      expect(JSON.stringify(iso2.body)).not.toContain('Chef Sec B');

      const iso3 = await chefA.post('/api/v1/sass/exemptions').send({
        memberId: memberBId,
        months: ['2026-11'],
      });
      expect(iso3.status).toBe(404);

      const iso4 = await chefA.delete(`/api/v1/sass/exemptions/${exBId}`);
      expect(iso4.status).toBe(404);

      const iso5 = await chefA
        .post(`/api/v1/cash/entries/${entryBId}/cancel`)
        .send({ reason: 'Tentative inter-dahira' });
      expect(iso5.status).toBe(404);
      expect(JSON.stringify(iso5.body)).not.toContain('Secret B');

      // RM-04: Treasurer (finances:manage) vs Secretary (members:manage) + immediate revocation
      const tresorier = await createActiveMemberWithAgent(chefA, {
        fullName: 'Tresorier A',
        phone: '771600011',
      });
      const secretaire = await createActiveMemberWithAgent(chefA, {
        fullName: 'Secretaire A',
        phone: '771600012',
      });

      const rolesRes = await chefA.get('/api/v1/roles');
      const tresorierRole = rolesRes.body.roles.find((r: { code: string }) => r.code === 'tresorier');
      const secretaireRole = rolesRes.body.roles.find((r: { code: string }) => r.code === 'secretaire');

      await chefA.put(`/api/v1/roles/${tresorierRole.id}/members/${tresorier.memberId}`);
      await chefA.put(`/api/v1/roles/${secretaireRole.id}/members/${secretaire.memberId}`);

      // Treasurer can access Sass & Cash, CANNOT access CSV import
      expect((await tresorier.agent.get('/api/v1/sass/overview')).status).toBe(200);
      expect((await tresorier.agent.get('/api/v1/cash/entries')).status).toBe(200);
      expect((await tresorier.agent.get('/api/v1/members/import/template')).status).toBe(403);

      // Secretary can access CSV import, CANNOT access Sass overview or Cash journal
      expect((await secretaire.agent.get('/api/v1/members/import/template')).status).toBe(200);
      expect((await secretaire.agent.get('/api/v1/sass/overview')).status).toBe(403);
      expect((await secretaire.agent.get('/api/v1/cash/entries')).status).toBe(403);

      // Immediate revocation -> next request fails with 403
      await chefA.delete(`/api/v1/roles/${tresorierRole.id}/members/${tresorier.memberId}`);
      expect((await tresorier.agent.get('/api/v1/cash/entries')).status).toBe(403);

      // Super Admin (RM-18) & Suspended Dahira (RM-16)
      await initializeSuperAdmin(prisma, {
        SUPER_ADMIN_PHONE: '+221779999990',
        SUPER_ADMIN_INITIAL_PASSWORD: 'InitSuperPass2026!',
        SUPER_ADMIN_FULL_NAME: 'Super Admin Lot2',
      } as NodeJS.ProcessEnv);

      const adminAgent = request.agent(app);
      await adminAgent.post('/api/v1/super-admin/auth/sessions').send({
        phone: '+221779999990',
        password: 'InitSuperPass2026!',
      });
      await adminAgent.post('/api/v1/super-admin/auth/password/change').send({
        currentPassword: 'InitSuperPass2026!',
        newPassword: 'StrongSuperPass2026!',
      });

      // RM-18: Super admin gets 403 FORBIDDEN on all Lot 2 routes
      for (const reqPromise of [
        adminAgent.get('/api/v1/sass/config'),
        adminAgent.get('/api/v1/sass/overview'),
        adminAgent.get('/api/v1/sass/me'),
        adminAgent.get('/api/v1/cash/summary'),
        adminAgent.get('/api/v1/cash/entries'),
        adminAgent.get('/api/v1/members/import/template'),
        adminAgent.post('/api/v1/members/import/preview').send({ csvContent: 'nom_complet,telephone' }),
      ]) {
        const res = await reqPromise;
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('FORBIDDEN');
      }

      // RM-16: Suspend Dahira A -> all Lot 2 routes return 403 DAHIRA_SUSPENDED
      const suspendRes = await adminAgent
        .patch(`/api/v1/super-admin/dahiras/${dahiraAId}/status`)
        .send({ status: 'suspended' });
      expect(suspendRes.status).toBe(200);

      for (const reqPromise of [
        chefA.get('/api/v1/sass/config'),
        chefA.get('/api/v1/sass/overview'),
        chefA.get('/api/v1/sass/me'),
        chefA.get('/api/v1/cash/summary'),
        chefA.get('/api/v1/cash/entries'),
        chefA.get('/api/v1/members/import/template'),
        chefA.post('/api/v1/members/import/preview').send({ csvContent: 'nom_complet,telephone' }),
      ]) {
        const res = await reqPromise;
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('DAHIRA_SUSPENDED');
      }
    });

    it('m1 & m3: Rejects CSRF Origin / Sec-Fetch-Site: cross-site (403 FORBIDDEN) and oversized CSV >256kb (413 INVALID_CSV)', async () => {
      const { agent: chef } = await registerDahira({
        name: 'Dahira CSRF',
        city: 'Dakar',
        fullName: 'Chef CSRF',
        phone: '771700001',
        ip: '198.51.100.7',
      });

      const badOriginCsv = await chef
        .post('/api/v1/members/import/confirm')
        .set('Origin', 'https://attacker.example')
        .set('Content-Type', 'text/csv')
        .send('nom_complet,telephone\nVictime,771700010');
      expect(badOriginCsv.status).toBe(403);
      expect(badOriginCsv.body.code).toBe('FORBIDDEN');

      const crossSiteCsv = await chef
        .post('/api/v1/members/import/confirm')
        .set('Sec-Fetch-Site', 'cross-site')
        .set('Content-Type', 'text/csv')
        .send('nom_complet,telephone\nVictime,771700010');
      expect(crossSiteCsv.status).toBe(403);
      expect(crossSiteCsv.body.code).toBe('FORBIDDEN');

      const badOriginCashOut = await chef
        .post('/api/v1/cash/entries/out')
        .set('Origin', 'https://attacker.example')
        .send({
          amount: 1000,
          category: 'other',
          label: 'CSRF out',
          receiptReference: 'DEP-CSRF-1',
        });
      expect(badOriginCashOut.status).toBe(403);
      expect(badOriginCashOut.body.code).toBe('FORBIDDEN');

      const crossSiteCashOut = await chef
        .post('/api/v1/cash/entries/out')
        .set('Sec-Fetch-Site', 'cross-site')
        .send({
          amount: 1000,
          category: 'other',
          label: 'CSRF out 2',
          receiptReference: 'DEP-CSRF-2',
        });
      expect(crossSiteCashOut.status).toBe(403);
      expect(crossSiteCashOut.body.code).toBe('FORBIDDEN');

      // m1: > 256 Ko payload -> 413 INVALID_CSV
      const oversizedCsv = 'nom_complet,telephone\n' + 'A'.repeat(270 * 1024);
      const tooLargeRes = await chef
        .post('/api/v1/members/import/preview')
        .set('Content-Type', 'text/csv')
        .send(oversizedCsv);
      expect(tooLargeRes.status).toBe(413);
      expect(tooLargeRes.body.code).toBe('INVALID_CSV');
    });
  },
);
