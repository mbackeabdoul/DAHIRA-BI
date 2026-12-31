export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_BLOCK_MS = 15 * 60 * 1000;

export const REGISTRATION_MAX_PER_IP = 5;
export const REGISTRATION_WINDOW_MS = 60 * 60 * 1000;

export interface RateLimitDecision {
  blocked: boolean;
  retryAfterSeconds: number;
}

export function evaluateLoginRateLimit(
  blockedUntil: Date | null,
  now: Date = new Date(),
): RateLimitDecision {
  if (!blockedUntil) {
    return { blocked: false, retryAfterSeconds: 0 };
  }
  const remainingMs = blockedUntil.getTime() - now.getTime();
  if (remainingMs <= 0) {
    return { blocked: false, retryAfterSeconds: 0 };
  }
  return {
    blocked: true,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
  };
}

export function evaluateRegistrationRateLimit(
  recordTimestamps: readonly Date[],
  now: Date = new Date(),
): RateLimitDecision {
  const windowStart = now.getTime() - REGISTRATION_WINDOW_MS;
  const active = recordTimestamps
    .map((d) => d.getTime())
    .filter((ts) => ts > windowStart)
    .sort((a, b) => a - b);

  if (active.length < REGISTRATION_MAX_PER_IP) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  const oldestActive = active[0]!;
  const expiresAt = oldestActive + REGISTRATION_WINDOW_MS;
  const remainingMs = Math.max(1000, expiresAt - now.getTime());
  return {
    blocked: true,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
  };
}
