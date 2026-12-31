import pino from 'pino';

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : (process.env.LOG_LEVEL ?? 'info'),
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'res.headers["set-cookie"]',
      '*.password',
      '*.temporaryPassword',
      '*.created[*].temporaryPassword',
      'created[*].temporaryPassword',
      '*.passwordHash',
      '*.password_hash',
      '*.currentPassword',
      '*.newPassword',
      'password',
      'temporaryPassword',
      'passwordHash',
      'password_hash',
    ],
    censor: '[REDACTED]',
  },
});
