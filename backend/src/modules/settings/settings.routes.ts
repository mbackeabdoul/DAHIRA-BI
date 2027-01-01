import { Router, type NextFunction, type Request, type Response } from 'express';
import { assertIsDieuwrigne } from '../../domain/access-control.js';
import type { DahiraSettingsInput } from '../../domain/dahira-settings.js';
import { imageUploadMiddleware } from '../../presentation/image-upload.middleware.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { SettingsService } from './settings.service.js';

function requireDieuwrigne(req: Request, _res: Response, next: NextFunction): void {
  try {
    assertIsDieuwrigne(req.auth!.accountType);
    next();
  } catch (err) {
    next(err);
  }
}

export function createSettingsRouter(
  authService: AuthService,
  service: SettingsService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/settings', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const settings = await service.getSettings(req.auth!);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/settings', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const body = (req.body ?? {}) as DahiraSettingsInput;
      const settings = await service.updateSettings(req.auth!, body);
      res.status(200).json({ settings });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/logo',
    requireDieuwrigne,
    imageUploadMiddleware,
    async (req, res, next) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const bytes = Buffer.isBuffer(req.body) ? req.body : undefined;
        const result = await service.uploadLogo(
          req.auth!,
          bytes,
          req.headers['content-type'],
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/logo', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const result = await service.deleteLogo(req.auth!);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/logo', async (req, res, next) => {
    try {
      const logo = await service.getLogo(req.auth!);
      res.setHeader('Content-Type', logo.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).send(Buffer.from(logo.bytes));
    } catch (err) {
      next(err);
    }
  });

  router.get('/export', async (req, res, next) => {
    try {
      const { filename, payload } = await service.exportDahiraJson(req.auth!);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(JSON.stringify(payload, null, 2));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
