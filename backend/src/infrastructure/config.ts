import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  frontendOrigin: string;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
  sessionTtlMs: number;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const cookieSameSiteRaw = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
  const cookieSameSite: 'lax' | 'strict' | 'none' =
    cookieSameSiteRaw === 'strict' || cookieSameSiteRaw === 'none'
      ? cookieSameSiteRaw
      : 'lax';

  const cookieSecure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : nodeEnv === 'production';

  if (cookieSameSite === 'none' && !cookieSecure) {
    throw new Error('Configuration invalide : COOKIE_SAME_SITE=none exige COOKIE_SECURE=true.');
  }

  return {
    port: Number(process.env.PORT ?? 3001),
    nodeEnv,
    frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
    cookieSecure,
    cookieSameSite,
    sessionTtlMs: 7 * 24 * 60 * 60 * 1000,
  };
}
