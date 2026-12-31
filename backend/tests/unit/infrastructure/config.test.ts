import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/infrastructure/config.js';

describe('Infrastructure: loadConfig CSRF / cookie safety', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('throws an explicit configuration error when COOKIE_SAME_SITE=none and COOKIE_SECURE=false', () => {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SAME_SITE = 'none';
    process.env.COOKIE_SECURE = 'false';

    expect(() => loadConfig()).toThrowError(/COOKIE_SAME_SITE=none exige COOKIE_SECURE=true/);
  });

  it('allows COOKIE_SAME_SITE=none when COOKIE_SECURE=true', () => {
    process.env.NODE_ENV = 'production';
    process.env.COOKIE_SAME_SITE = 'none';
    process.env.COOKIE_SECURE = 'true';

    const cfg = loadConfig();
    expect(cfg.cookieSameSite).toBe('none');
    expect(cfg.cookieSecure).toBe(true);
  });

  it('allows COOKIE_SAME_SITE=lax when COOKIE_SECURE=false in development', () => {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SAME_SITE = 'lax';
    process.env.COOKIE_SECURE = 'false';

    const cfg = loadConfig();
    expect(cfg.cookieSameSite).toBe('lax');
    expect(cfg.cookieSecure).toBe(false);
  });
});
