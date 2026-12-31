import type { NextFunction, Request, Response } from 'express';
import {
  assertAccountCanAccessDahiraRoute,
  assertSuperAdminAccess,
  DomainError,
} from '../domain/access-control.js';
import type { AuthService } from '../modules/auth/auth.service.js';
import type { AuthenticatedContext } from '../modules/auth/auth.repository.js';
import { SESSION_COOKIE_NAME } from '../infrastructure/session-cookie.js';
import { logger } from '../infrastructure/logger.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

const MUTATING_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createCsrfOriginGuard(frontendOrigin: string) {
  const expectedOrigin = new URL(frontendOrigin).origin;

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!MUTATING_HTTP_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const secFetchSite = (
      req.get('sec-fetch-site') ??
      (typeof req.headers?.['sec-fetch-site'] === 'string'
        ? req.headers['sec-fetch-site']
        : undefined)
    )?.toLowerCase();
    if (secFetchSite === 'cross-site') {
      next(new DomainError(403, 'FORBIDDEN', 'Origine de requête non autorisée.'));
      return;
    }

    const originHeader = req.get('origin');
    if (originHeader) {
      if (originHeader !== expectedOrigin) {
        next(new DomainError(403, 'FORBIDDEN', 'Origine de requête non autorisée.'));
        return;
      }
      next();
      return;
    }

    const refererHeader = req.get('referer');
    if (refererHeader) {
      try {
        const refererOrigin = new URL(refererHeader).origin;
        if (refererOrigin !== expectedOrigin) {
          next(new DomainError(403, 'FORBIDDEN', 'Origine de requête non autorisée.'));
          return;
        }
      } catch {
        next(new DomainError(403, 'FORBIDDEN', 'Origine de requête non autorisée.'));
        return;
      }
    }

    next();
  };
}

export function createRequireAuth(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const ctx = await authService.resolveSession(token);
      if (!ctx) {
        throw new DomainError(401, 'UNAUTHORIZED', 'Authentification requise.');
      }
      req.auth = ctx;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireDahiraAccess(options: { allowWhenPasswordChangeRequired?: boolean } = {}) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.auth) {
        throw new DomainError(401, 'UNAUTHORIZED', 'Authentification requise.');
      }
      assertAccountCanAccessDahiraRoute(
        {
          accountType: req.auth.accountType,
          isActive: req.auth.isActive,
          mustChangePassword: req.auth.mustChangePassword,
          dahiraStatus: req.auth.dahiraStatus,
        },
        options,
      );
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireSuperAdmin(options: { allowWhenPasswordChangeRequired?: boolean } = {}) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.auth) {
        throw new DomainError(401, 'UNAUTHORIZED', 'Authentification requise.');
      }
      assertSuperAdminAccess(
        {
          accountType: req.auth.accountType,
          mustChangePassword: req.auth.mustChangePassword,
        },
        options,
      );
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof DomainError) {
    if (err.retryAfterSeconds !== undefined) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      ...(err.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: err.retryAfterSeconds }
        : {}),
      ...(err.details ?? {}),
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400
  ) {
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Corps de requête JSON invalide.',
    });
    return;
  }

  const httpErr = err as { status?: unknown; statusCode?: unknown; type?: unknown } | null;
  if (
    httpErr &&
    typeof httpErr === 'object' &&
    (httpErr.status === 413 || httpErr.statusCode === 413 || httpErr.type === 'entity.too.large')
  ) {
    res.status(413).json({
      code: 'INVALID_CSV',
      message: 'Le fichier ou la requête dépasse la taille maximale autorisée (256 Ko).',
    });
    return;
  }

  logger.error(
    {
      method: req.method,
      path: req.path,
      errorName: err instanceof Error ? err.name : typeof err,
      errorMessage: err instanceof Error ? err.message : 'Unknown error',
    },
    'Unhandled internal error',
  );

  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'Une erreur interne est survenue.',
  });
}
