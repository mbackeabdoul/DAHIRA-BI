import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addMonths, getCurrentYearMonthAndDay } from '../../src/domain/sass.js';
import {
  createLot3TestContext,
  setupLot3Dahira,
  TEST_DB_URL,
} from './helpers/lot3-fixtures.js';

describe.skipIf(!TEST_DB_URL)('Integration PostgreSQL — Lot 3 Rapports financiers mensuels & Export CSV', () => {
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

  it('L3-10, Q5, RM-04: computes exact openingBalance + netVariation === closingBalance across all entry types, expenses and reversals', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'RepA',
      phonePrefix: '7741000',
      ip: '198.51.100.41',
    });

    const currentMonth = getCurrentYearMonthAndDay(new Date()).month;
    const prevMonth = addMonths(currentMonth, -1);
    const nextMonth = addMonths(currentMonth, 1);

    // Previous month entries -> openingBalance = 12000 - 2000 = 10000 FCFA
    const prevIn = await dahira.treasurer.agent.post('/api/v1/cash/entries/in').send({
      amount: 12000,
      label: 'Solde initial mois précédent',
      receiptReference: 'REC-PREV-IN',
      occurredAt: `${prevMonth}-10T10:00:00.000Z`,
    });
    expect(prevIn.status).toBe(201);

    const prevOut = await dahira.treasurer.agent.post('/api/v1/cash/entries/out').send({
      amount: 2000,
      category: 'transport',
      label: 'Transport mois précédent',
      receiptReference: 'DEP-PREV-OUT',
      occurredAt: `${prevMonth}-12T10:00:00.000Z`,
    });
    expect(prevOut.status).toBe(201);

    // Current month: Sass monthly (4000)
    const cfgRes = await dahira.treasurer.agent.put('/api/v1/sass/config').send({
      monthlyAmount: 4000,
      dueDay: 10,
      lateThresholdMonths: 2,
    });
    expect(cfgRes.status).toBe(200);

    const sassPay = await dahira.treasurer.agent.post('/api/v1/sass/payments').send({
      memberId: dahira.member1.memberId,
      amount: 4000,
      receiptReference: 'REC-REP-SASS-1',
    });
    expect(sassPay.status).toBe(201);

    // Current month: Collection (5000)
    const col = (
      await dahira.treasurer.agent.post('/api/v1/collections').send({
        name: 'Collecte Rapport',
        amountPerMember: 5000,
        scope: 'all_active',
      })
    ).body.collection;
    const colPay = await dahira.treasurer.agent
      .post(`/api/v1/collections/${col.id}/payments`)
      .send({
        memberId: dahira.member1.memberId,
        amount: 5000,
        receiptReference: 'REC-REP-COL-1',
      });
    expect(colPay.status).toBe(201);

    // Current month: Diayante (6000)
    const diaPay = await dahira.treasurer.agent.post('/api/v1/diayante/donations').send({
      memberId: dahira.member2.memberId,
      amount: 6000,
      causeLabel: 'Ziar Rapport',
      receiptReference: 'REC-REP-DIA-1',
    });
    expect(diaPay.status).toBe(201);

    // Current month: Manual in (2000 kept + 1500 to be reversed)
    const manKept = await dahira.treasurer.agent.post('/api/v1/cash/entries/in').send({
      amount: 2000,
      label: 'Don divers',
      receiptReference: 'REC-REP-MAN-1',
    });
    expect(manKept.status).toBe(201);

    const manCancelTarget = await dahira.treasurer.agent.post('/api/v1/cash/entries/in').send({
      amount: 1500,
      label: 'Saisie erronée',
      receiptReference: 'REC-REP-MAN-2',
    });
    expect(manCancelTarget.status).toBe(201);

    // Current month: Multi-category expenses (3000 + 1000 = 4000)
    const exp1 = await dahira.treasurer.agent.post('/api/v1/cash/entries/out').send({
      amount: 3000,
      category: 'event_logistics',
      label: 'Location bâches',
      receiptReference: 'DEP-REP-1',
    });
    expect(exp1.status).toBe(201);

    const exp2 = await dahira.treasurer.agent.post('/api/v1/cash/entries/out').send({
      amount: 1000,
      category: 'utilities',
      label: 'Facture eau',
      receiptReference: 'DEP-REP-2',
    });
    expect(exp2.status).toBe(201);

    // Current month: Reversal of 1500 manual_in
    const cancelRes = await dahira.treasurer.agent
      .post(`/api/v1/cash/entries/${manCancelTarget.body.entry.id}/cancel`)
      .send({ reason: 'Doublon de bordereau' });
    expect(cancelRes.status).toBe(201);

    // GET /cash/reports/monthly (default current Dakar month)
    const reportRes = await dahira.treasurer.agent.get('/api/v1/cash/reports/monthly');
    expect(reportRes.status).toBe(200);
    expect(reportRes.headers['cache-control']).toBe('no-store');
    expect(reportRes.body).toMatchObject({
      month: currentMonth,
      dahira: { name: 'Dahira RepA', city: 'Dakar' },
      openingBalance: 10000,
      entriesByType: {
        sassMonthly: 4000,
        collection: 5000,
        diayante: 6000,
        manualIn: 3500,
      },
      totalIn: 18500,
      totalOut: 4000,
      cancellations: {
        count: 1,
        totalReversedIn: 1500,
        totalReversedOut: 0,
        netImpact: -1500,
      },
      netVariation: 13000,
      closingBalance: 23000,
    });
    expect(reportRes.body.closingBalance).toBe(
      reportRes.body.openingBalance + reportRes.body.netVariation,
    );
    expect(reportRes.body.cancellations.items).toHaveLength(1);
    expect(reportRes.body.cancellations.items[0]).toMatchObject({
      reversedEntryType: 'manual_in',
      reversedReceiptReference: 'REC-REP-MAN-2',
      direction: 'out',
      amount: 1500,
      reason: 'Doublon de bordereau',
    });

    const eventLogistics = reportRes.body.expensesByCategory.find(
      (c: { category: string }) => c.category === 'event_logistics',
    );
    const utilities = reportRes.body.expensesByCategory.find(
      (c: { category: string }) => c.category === 'utilities',
    );
    expect(eventLogistics).toMatchObject({ amount: 3000, count: 1 });
    expect(utilities).toMatchObject({ amount: 1000, count: 1 });

    // Matches /cash/summary live balance
    const summaryRes = await dahira.member1.agent.get('/api/v1/cash/summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.balance).toBe(23000);

    // Empty month (nextMonth): zero movements, closingBalance === openingBalance === 23000
    const emptyRes = await dahira.treasurer.agent.get(
      `/api/v1/cash/reports/monthly?month=${nextMonth}`,
    );
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.headers['cache-control']).toBe('no-store');
    expect(emptyRes.body).toMatchObject({
      month: nextMonth,
      openingBalance: 23000,
      totalIn: 0,
      totalOut: 0,
      netVariation: 0,
      closingBalance: 23000,
      cancellations: { count: 0, totalReversedIn: 0, totalReversedOut: 0, netImpact: 0 },
    });
    expect(emptyRes.body.closingBalance).toBe(emptyRes.body.openingBalance);
  });

  it('L3-10, L3-11: rejects invalid months (400 VALIDATION_ERROR) and enforces CSV headers and formula-injection neutralization', async () => {
    const app = ctx.getApp();
    const dahira = await setupLot3Dahira(app, {
      prefix: 'CsvA',
      phonePrefix: '7742000',
      ip: '198.51.100.42',
    });

    // Invalid month query parameters -> 400 VALIDATION_ERROR on JSON and CSV endpoints
    for (const badMonth of ['2026-13', '2026-00', 'abc', '']) {
      const jsonRes = await dahira.treasurer.agent.get(
        `/api/v1/cash/reports/monthly?month=${encodeURIComponent(badMonth)}`,
      );
      expect(jsonRes.status).toBe(400);
      expect(jsonRes.body.code).toBe('VALIDATION_ERROR');

      const csvRes = await dahira.treasurer.agent.get(
        `/api/v1/cash/reports/monthly/export?month=${encodeURIComponent(badMonth)}`,
      );
      expect(csvRes.status).toBe(400);
      expect(csvRes.body.code).toBe('VALIDATION_ERROR');
    }

    // Forbidden for secretary & simple member
    for (const agent of [dahira.secretary.agent, dahira.member1.agent]) {
      const r1 = await agent.get('/api/v1/cash/reports/monthly');
      expect(r1.status).toBe(403);
      expect(r1.body.code).toBe('FORBIDDEN');

      const r2 = await agent.get('/api/v1/cash/reports/monthly/export');
      expect(r2.status).toBe(403);
      expect(r2.body.code).toBe('FORBIDDEN');
    }

    // Seed entries containing CSV injection payloads in labels
    const targetMonth = '2026-06';
    const payloads = [
      { label: '=CMD()', ref: 'REC-CSV-1', amount: 1000 },
      { label: '+1+1', ref: 'REC-CSV-2', amount: 2000 },
      { label: '-2', ref: 'REC-CSV-3', amount: 3000 },
      { label: '@SUM(A1:A2)', ref: 'REC-CSV-4', amount: 4000 },
    ];
    for (const item of payloads) {
      const res = await dahira.treasurer.agent.post('/api/v1/cash/entries/in').send({
        amount: item.amount,
        label: item.label,
        receiptReference: item.ref,
        occurredAt: `${targetMonth}-10T10:00:00.000Z`,
      });
      expect(res.status).toBe(201);
    }

    const exportRes = await dahira.treasurer.agent.get(
      `/api/v1/cash/reports/monthly/export?month=${targetMonth}`,
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toMatch(/^text\/csv;\s*charset=utf-8/i);
    expect(exportRes.headers['content-disposition']).toBe(
      `attachment; filename="rapport-financier-${targetMonth}.csv"`,
    );
    expect(exportRes.headers['cache-control']).toBe('no-store');

    const csvText = exportRes.text;
    expect(csvText.startsWith('\uFEFF')).toBe(true);
    expect(csvText).toContain('"\'=CMD()"');
    expect(csvText).toContain('"\'+1+1"');
    expect(csvText).toContain('"\'-2"');
    expect(csvText).toContain('"\'@SUM(A1:A2)"');
    expect(csvText).not.toContain(';"=CMD()"');
    expect(csvText).not.toContain(';"+1+1"');
    expect(csvText).not.toContain(';"-2"');
    expect(csvText).not.toContain(';"@SUM(A1:A2)"');
    expect(csvText).toContain('"Total des entrées";10000');
    expect(csvText).toContain('"Solde de clôture";10000');
  });
});
