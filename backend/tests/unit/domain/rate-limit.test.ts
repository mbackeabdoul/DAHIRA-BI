import { describe, expect, it } from 'vitest';
import {
  evaluateLoginRateLimit,
  evaluateRegistrationRateLimit,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  LOGIN_BLOCK_MS,
  REGISTRATION_MAX_PER_IP,
  REGISTRATION_WINDOW_MS,
} from '../../../src/domain/rate-limit.js';

describe('Domain: Rate limiting (RM-02 & RM-19)', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');

  it('allows login before block or after 15-minute block expires (RM-02)', () => {
    expect(evaluateLoginRateLimit(null, now)).toEqual({ blocked: false, retryAfterSeconds: 0 });
    const expired = new Date(now.getTime() - 1000);
    expect(evaluateLoginRateLimit(expired, now)).toEqual({ blocked: false, retryAfterSeconds: 0 });
  });

  it('blocks login during active 15-minute lockout and computes Retry-After in seconds (RM-02)', () => {
    const blockedUntil = new Date(now.getTime() + 125_300);
    const res = evaluateLoginRateLimit(blockedUntil, now);
    expect(res.blocked).toBe(true);
    expect(res.retryAfterSeconds).toBe(126);
    expect(LOGIN_MAX_FAILURES).toBe(5);
    expect(LOGIN_WINDOW_MS).toBe(15 * 60 * 1000);
    expect(LOGIN_BLOCK_MS).toBe(15 * 60 * 1000);
  });

  it('allows up to 5 registrations per IP in a sliding 60-minute window (RM-19)', () => {
    const fourRecent = [10, 20, 30, 40].map((min) => new Date(now.getTime() - min * 60_000));
    expect(evaluateRegistrationRateLimit(fourRecent, now)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
    });
    expect(REGISTRATION_MAX_PER_IP).toBe(5);
    expect(REGISTRATION_WINDOW_MS).toBe(60 * 60 * 1000);
  });

  it('rejects the 6th registration in 60 minutes with accurate Retry-After (RM-19)', () => {
    // Oldest is 50 min ago -> exits window in 10 min = 600s
    const fiveRecent = [50, 40, 30, 20, 10].map((min) => new Date(now.getTime() - min * 60_000));
    const res = evaluateRegistrationRateLimit(fiveRecent, now);
    expect(res.blocked).toBe(true);
    expect(res.retryAfterSeconds).toBe(600);
  });

  it('ignores registrations older than 60 minutes in the sliding window (RM-19)', () => {
    const mixed = [65, 50, 30, 20, 10].map((min) => new Date(now.getTime() - min * 60_000));
    expect(evaluateRegistrationRateLimit(mixed, now)).toEqual({
      blocked: false,
      retryAfterSeconds: 0,
    });
  });
});
