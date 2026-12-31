import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import {
  assertValidFcfaAmount,
  isValidFcfaAmount,
  MAX_FCFA_AMOUNT,
} from '../../../src/domain/money.js';

describe('Domain: Money validation in FCFA (RM-07)', () => {
  it('accepts strictly positive safe integers within INT4 bounds', () => {
    expect(isValidFcfaAmount(1)).toBe(true);
    expect(isValidFcfaAmount(2000)).toBe(true);
    expect(isValidFcfaAmount(MAX_FCFA_AMOUNT)).toBe(true);
    expect(assertValidFcfaAmount(1)).toBe(1);
    expect(assertValidFcfaAmount(25000)).toBe(25000);
    expect(assertValidFcfaAmount(2_147_483_647)).toBe(2_147_483_647);
  });

  it('rejects zero, negative, decimal, non-numeric, and out-of-range amounts with 400 VALIDATION_ERROR', () => {
    const invalidValues: unknown[] = [
      0,
      -1,
      -2000,
      0.5,
      1500.5,
      99.9,
      '2000',
      'deux mille',
      '',
      null,
      undefined,
      NaN,
      Infinity,
      -Infinity,
      true,
      {},
      2_147_483_648,
      Number.MAX_SAFE_INTEGER,
    ];

    for (const value of invalidValues) {
      expect(isValidFcfaAmount(value)).toBe(false);
      try {
        assertValidFcfaAmount(value);
        expect.fail(`Expected DomainError for value ${String(value)}`);
      } catch (error) {
        expect(error).toBeInstanceOf(DomainError);
        const domainErr = error as DomainError;
        expect(domainErr.statusCode).toBe(400);
        expect(domainErr.code).toBe('VALIDATION_ERROR');
      }
    }
  });
});
