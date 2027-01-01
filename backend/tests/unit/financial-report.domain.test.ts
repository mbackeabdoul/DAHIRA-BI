import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/domain/access-control.js';
import {
  computeMonthlyFinancialReport,
  formatMonthlyReportCsv,
  getMonthDateRangeUtc,
  sanitizeCsvCell,
  type MonthlyReportCashEntryInput,
} from '../../src/domain/financial-report.js';

function makeEntry(
  overrides: Partial<MonthlyReportCashEntryInput> = {},
): MonthlyReportCashEntryInput {
  return {
    id: 'e1',
    direction: 'in',
    entryType: 'manual_in',
    category: null,
    amount: 1000,
    label: 'Entrée test',
    receiptReference: 'REC-001',
    occurredAt: '2026-06-10T10:00:00.000Z',
    createdByName: 'Trésorier',
    cancellationReason: null,
    reversedEntry: null,
    ...overrides,
  };
}

describe('Domain: Monthly financial report and anti-CSV injection export (L3-10, L3-11, Q5)', () => {
  it('computes multi-source monthly report with exact accounting identity closing = opening + netVariation', () => {
    const entries: MonthlyReportCashEntryInput[] = [
      makeEntry({ id: 'e1', entryType: 'sass_monthly', amount: 4000, receiptReference: 'REC-S1' }),
      makeEntry({ id: 'e2', entryType: 'collection', amount: 5000, receiptReference: 'REC-C1' }),
      makeEntry({ id: 'e3', entryType: 'diayante', amount: 6000, receiptReference: 'REC-D1' }),
      makeEntry({ id: 'e4', entryType: 'manual_in', amount: 2000, receiptReference: 'REC-M1' }),
      makeEntry({
        id: 'e5',
        direction: 'out',
        entryType: 'expense',
        category: 'event_logistics',
        amount: 3000,
        label: 'Location bâches',
        receiptReference: 'EXP-01',
      }),
      makeEntry({ id: 'e6', entryType: 'manual_in', amount: 1500, receiptReference: 'REC-ERR' }),
      makeEntry({
        id: 'e7',
        direction: 'out',
        entryType: 'reversal',
        amount: 1500,
        label: 'Annulation REC-ERR',
        receiptReference: 'ANN-REC-ERR',
        cancellationReason: 'Doublon de saisie',
        reversedEntry: {
          id: 'e6',
          entryType: 'manual_in',
          receiptReference: 'REC-ERR',
          label: 'Entrée test',
        },
      }),
    ];

    const report = computeMonthlyFinancialReport({
      month: '2026-06',
      generatedAt: '2026-06-30T23:59:00.000Z',
      dahira: { name: 'Dahira Touba', city: 'Dakar' },
      openingBalance: 10000,
      monthEntries: entries,
    });

    expect(report.openingBalance).toBe(10000);
    expect(report.entriesByType).toEqual({
      sassMonthly: 4000,
      collection: 5000,
      diayante: 6000,
      manualIn: 3500,
    });
    expect(report.totalIn).toBe(18500);
    expect(report.totalOut).toBe(3000);
    expect(report.expensesByCategory).toHaveLength(7);
    expect(
      report.expensesByCategory.find((c) => c.category === 'event_logistics'),
    ).toMatchObject({ amount: 3000, count: 1 });
    expect(report.cancellations).toMatchObject({
      count: 1,
      totalReversedIn: 1500,
      totalReversedOut: 0,
      netImpact: -1500,
    });
    expect(report.cancellations.items[0]).toMatchObject({
      receiptReference: 'ANN-REC-ERR',
      reversedReceiptReference: 'REC-ERR',
      reason: 'Doublon de saisie',
    });
    expect(report.netVariation).toBe(14000);
    expect(report.closingBalance).toBe(24000);
    expect(report.closingBalance).toBe(report.openingBalance + report.netVariation);
  });

  it('preserves continuity across months when an entry from month M is reversed in month M+1', () => {
    const mayReport = computeMonthlyFinancialReport({
      month: '2026-05',
      generatedAt: '2026-05-31T23:00:00.000Z',
      dahira: { name: 'Dahira Touba', city: 'Dakar' },
      openingBalance: 5000,
      monthEntries: [
        makeEntry({ id: 'm1', entryType: 'diayante', amount: 10000 }),
        makeEntry({
          id: 'm2',
          direction: 'out',
          entryType: 'expense',
          category: 'utilities',
          amount: 2000,
        }),
      ],
    });
    expect(mayReport.closingBalance).toBe(13000);

    const juneReport = computeMonthlyFinancialReport({
      month: '2026-06',
      generatedAt: '2026-06-30T23:00:00.000Z',
      dahira: { name: 'Dahira Touba', city: 'Dakar' },
      openingBalance: mayReport.closingBalance,
      monthEntries: [
        makeEntry({
          id: 'j1',
          direction: 'out',
          entryType: 'reversal',
          amount: 10000,
          cancellationReason: 'Annulation don mai',
        }),
        makeEntry({
          id: 'j2',
          direction: 'in',
          entryType: 'reversal',
          amount: 2000,
          cancellationReason: 'Annulation dépense mai',
        }),
      ],
    });

    expect(juneReport.cancellations.totalReversedIn).toBe(10000);
    expect(juneReport.cancellations.totalReversedOut).toBe(2000);
    expect(juneReport.cancellations.netImpact).toBe(-8000);
    expect(juneReport.netVariation).toBe(-8000);
    expect(juneReport.closingBalance).toBe(5000);
    expect(juneReport.closingBalance).toBe(juneReport.openingBalance + juneReport.netVariation);
  });

  it('rejects invalid YYYY-MM month formats with 400 VALIDATION_ERROR', () => {
    for (const badMonth of ['2026-00', '2026-13', 'juin2026', '']) {
      try {
        computeMonthlyFinancialReport({
          month: badMonth,
          generatedAt: '2026-06-01T00:00:00.000Z',
          dahira: { name: 'Test', city: 'Dakar' },
          openingBalance: 0,
          monthEntries: [],
        });
        expect.fail(`Expected VALIDATION_ERROR for ${badMonth}`);
      } catch (e) {
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  it('computes exact UTC month boundaries for Africa/Dakar (including December year rollover)', () => {
    const june = getMonthDateRangeUtc('2026-06');
    expect(june.start.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(june.endExclusive.toISOString()).toBe('2026-07-01T00:00:00.000Z');

    const dec = getMonthDateRangeUtc('2026-12');
    expect(dec.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(dec.endExclusive.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('neutralizes CSV formula injection vectors (=, +, -, @, tab, CR) and escapes quotes/newlines', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe(`"'=SUM(A1:A2)"`);
    expect(sanitizeCsvCell('+CMD|" /C calc"!A0')).toBe(`"'+CMD|"" /C calc""!A0"`);
    expect(sanitizeCsvCell('-1+1')).toBe(`"'-1+1"`);
    expect(sanitizeCsvCell('@SUM(1,2)')).toBe(`"'@SUM(1,2)"`);
    expect(sanitizeCsvCell('\t=1+1')).toBe(`"'\t=1+1"`);
    expect(sanitizeCsvCell('\r=1+1')).toBe(`"' =1+1"`);
    expect(sanitizeCsvCell('   =2+2')).toBe(`"'   =2+2"`);
    expect(sanitizeCsvCell('Ligne 1\nLigne "2"')).toBe(`"Ligne 1 Ligne ""2"""`);
    expect(sanitizeCsvCell('Cotisation normale')).toBe(`"Cotisation normale"`);
  });

  it('exports UTF-8 BOM CSV with semicolon delimiter, exact totals and sanitized cells', () => {
    const entries: MonthlyReportCashEntryInput[] = [
      makeEntry({
        id: 'e1',
        entryType: 'collection',
        amount: 5000,
        label: '=SUM(A1:A2)',
        receiptReference: '+CMD',
        createdByName: '@admin',
      }),
    ];
    const report = computeMonthlyFinancialReport({
      month: '2026-06',
      generatedAt: '2026-06-30T12:00:00.000Z',
      dahira: { name: '=Dahira', city: 'Dakar' },
      openingBalance: 10000,
      monthEntries: entries,
    });

    const csv = formatMonthlyReportCsv(report, entries);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=Dahira"`);
    expect(csv).toContain(`"'=SUM(A1:A2)"`);
    expect(csv).toContain(`"'+CMD"`);
    expect(csv).toContain(`"'@admin"`);
    expect(csv).toContain(';10000');
    expect(csv).toContain(';5000');
    expect(csv).toContain(';15000');
  });
});
