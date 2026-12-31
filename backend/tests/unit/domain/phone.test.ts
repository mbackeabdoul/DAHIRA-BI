import { describe, expect, it } from 'vitest';
import { normalizePhone, isValidPhone } from '../../../src/domain/phone.js';

describe('Domain: Phone normalization and validation (RM-06)', () => {
  it('normalizes valid phone numbers by stripping spaces, dashes and dots', () => {
    expect(normalizePhone(' 77 123-45.67 ')).toBe('771234567');
    expect(normalizePhone('+221 77 123 45 67')).toBe('+221771234567');
  });

  it('accepts valid local and international phone numbers', () => {
    expect(isValidPhone('771234567')).toBe(true);
    expect(isValidPhone('+221771234567')).toBe(true);
  });

  it('rejects empty, too short, too long or non-numeric phone numbers', () => {
    expect(isValidPhone('')).toBe(false);
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('abc771234567')).toBe(false);
    expect(isValidPhone('7712345678901234567')).toBe(false);
  });
});
