import { describe, expect, it } from 'vitest';
import {
  generateTemporaryPassword,
  validateNewPassword,
} from '../../../src/domain/password.js';

describe('Domain: Temporary password generation and password policy (L1-04, US-14)', () => {
  it('generates unique high-entropy temporary passwords via CSPRNG', () => {
    const p1 = generateTemporaryPassword();
    const p2 = generateTemporaryPassword();
    expect(p1.length).toBeGreaterThanOrEqual(12);
    expect(p1).not.toBe(p2);
  });

  it('accepts valid new passwords and rejects weak/empty ones', () => {
    expect(validateNewPassword('Dahira2026!').valid).toBe(true);
    expect(validateNewPassword('').valid).toBe(false);
    expect(validateNewPassword('short').valid).toBe(false);
    expect(validateNewPassword('       ').valid).toBe(false);
  });
});
