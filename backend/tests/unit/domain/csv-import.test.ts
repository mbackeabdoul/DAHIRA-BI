import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import {
  CSV_TEMPLATE_CONTENT,
  MAX_CSV_ROWS,
  parseAndValidateMembersCsv,
} from '../../../src/domain/csv-import.js';

describe('Domain: RFC 4180 CSV parser and members import validation (L2-11, L2-12, RM-06)', () => {
  it('exposes a valid CSV template containing required and optional columns', () => {
    const result = parseAndValidateMembersCsv(CSV_TEMPLATE_CONTENT);
    expect(result.summary.totalRows).toBe(1);
    expect(result.summary.validCount).toBe(1);
    expect(result.summary.errorCount).toBe(0);
  });

  it('parses UTF-8 BOM, comma and semicolon delimiters, and RFC 4180 quoted fields', () => {
    const csvSemicolon =
      '\uFEFFnom_complet;telephone;date_adhesion\r\n' +
      '"Diop, ""Modou""";77 123 45 67;2026-02-15\r\n' +
      'Fatou Sall;+221 78 987 65 43;\r\n';

    const result = parseAndValidateMembersCsv(csvSemicolon);
    expect(result.summary).toEqual({ totalRows: 2, validCount: 2, errorCount: 0 });
    expect(result.rows[0]).toMatchObject({
      rowNumber: 2,
      fullName: 'Diop, "Modou"',
      normalizedPhone: '771234567',
      status: 'valid',
      errors: [],
    });
    expect(result.rows[0]!.joinedAt?.toISOString().slice(0, 10)).toBe('2026-02-15');
    expect(result.rows[1]).toMatchObject({
      rowNumber: 3,
      fullName: 'Fatou Sall',
      normalizedPhone: '+221789876543',
      joinedAt: null,
      status: 'valid',
      errors: [],
    });
  });

  it('validates each row, flags format errors, internal duplicates (DUPLICATE_IN_FILE) and existing platform phones (PHONE_ALREADY_EXISTS)', () => {
    const csv = [
      'nom_complet,telephone,date_adhesion',
      'Moussa Ba,771111111,2026-01-10',
      'Doublon Interne,77 111 11 11,2026-01-11',
      ',772222222,2026-01-12',
      'Mauvais Tel,abc123,2026-01-12',
      'Mauvaise Date,773333333,2026-02-30',
      'Deja Existant,779999999,2026-01-15',
    ].join('\n');

    const result = parseAndValidateMembersCsv(csv, new Set(['779999999']));
    expect(result.summary).toEqual({ totalRows: 6, validCount: 1, errorCount: 5 });

    expect(result.rows[0]?.status).toBe('valid');
    expect(result.rows[1]?.errors.map((e) => e.code)).toContain('DUPLICATE_IN_FILE');
    expect(result.rows[2]?.errors.map((e) => e.code)).toContain('EMPTY_FULL_NAME');
    expect(result.rows[3]?.errors.map((e) => e.code)).toContain('INVALID_PHONE');
    expect(result.rows[4]?.errors.map((e) => e.code)).toContain('INVALID_JOINED_AT');
    expect(result.rows[5]?.errors.map((e) => e.code)).toContain('PHONE_ALREADY_EXISTS');
  });

  it('m2: enforces max fullName length (150), rejects control characters in nom_complet, and validates ISO calendar dates strictly', () => {
    const validName150 = 'A'.repeat(150);
    const tooLongName151 = 'B'.repeat(151);
    const csv = [
      'nom_complet,telephone,date_adhesion',
      `${validName150},771000001,2026-02-28T10:30:00Z`,
      `${tooLongName151},771000002,2026-02-15`,
      '"Moussa\tDiop",771000003,2026-02-15',
      '"Fatou\nSall",771000004,2026-02-15',
      '"Modou\x7FFall",771000005,2026-02-15',
      'Date Iso Impossible,771000006,2026-02-30T00:00:00Z',
    ].join('\n');

    const result = parseAndValidateMembersCsv(csv);
    expect(result.summary).toEqual({ totalRows: 6, validCount: 1, errorCount: 5 });

    expect(result.rows[0]?.status).toBe('valid');
    expect(result.rows[0]?.joinedAt?.toISOString()).toBe('2026-02-28T10:30:00.000Z');

    expect(result.rows[1]?.status).toBe('error');
    expect(result.rows[1]?.errors.map((e) => e.code)).toContain('INVALID_FULL_NAME');

    expect(result.rows[2]?.status).toBe('error');
    expect(result.rows[2]?.errors.map((e) => e.code)).toContain('INVALID_FULL_NAME');

    expect(result.rows[3]?.status).toBe('error');
    expect(result.rows[3]?.errors.map((e) => e.code)).toContain('INVALID_FULL_NAME');

    expect(result.rows[4]?.status).toBe('error');
    expect(result.rows[4]?.errors.map((e) => e.code)).toContain('INVALID_FULL_NAME');

    expect(result.rows[5]?.status).toBe('error');
    expect(result.rows[5]?.errors.map((e) => e.code)).toContain('INVALID_JOINED_AT');
  });

  it('rejects empty files, binary content, unclosed quotes, missing required columns, and >500 rows with 400 INVALID_CSV', () => {
    const badInputs = [
      '',
      '   \r\n  ',
      'nom_complet,telephone\nMoussa,\u0000binary',
      'nom_complet,telephone\n"Unclosed quote,771234567',
      'telephone,date_adhesion\n771234567,2026-01-01',
      'nom_complet,date_adhesion\nMoussa,2026-01-01',
      'col_a,col_b\nfoo,bar',
    ];

    for (const bad of badInputs) {
      try {
        parseAndValidateMembersCsv(bad);
        expect.fail(`Expected INVALID_CSV for: ${bad}`);
      } catch (e) {
        expect(e).toBeInstanceOf(DomainError);
        const err = e as DomainError;
        expect(err.statusCode).toBe(400);
        expect(err.code).toBe('INVALID_CSV');
      }
    }

    // > 500 rows rejected
    const tooMany = [
      'nom_complet,telephone',
      ...Array.from({ length: MAX_CSV_ROWS + 1 }, (_, i) => `Membre ${i},77000${String(i).padStart(4, '0')}`),
    ].join('\n');

    try {
      parseAndValidateMembersCsv(tooMany);
      expect.fail('Expected INVALID_CSV for >500 rows');
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('INVALID_CSV');
    }
  });
});
