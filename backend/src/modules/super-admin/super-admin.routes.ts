import { Router } from 'express';
import { z } from 'zod';
import { DomainError } from '../../domain/access-control.js';
import type { AppConfig } from '../../infrastructure/config.js';
import { clearSessionCookie, setSessionCookie } from '../../infrastructure/session-cookie.js';
import { createRequireAuth, requireSuperAdmin } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { SuperAdminService } from './super-admin.service.js';

const loginSchema = z.object({
  phone: z.string().min(1),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
});

const updateStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

export function createSuperAdminRouter(
  authService: AuthService,
  superAdminService: SuperAdminService,
  config: AppConfig,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.post('/auth/sessions', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Téléphone et mot de passe sont obligatoires.');
      }
      const result = await superAdminService.login(parsed.data);
      setSessionCookie(res, result.sessionToken, config);
      res.status(200).json({ account: result.account });
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/me', requireAuth, requireSuperAdmin(), (req, res) => {
    const auth = req.auth!;
    res.status(200).json({
      account: {
        accountId: auth.accountId,
        fullName: auth.fullName,
        phone: auth.phone,
        mustChangePassword: auth.mustChangePassword,
      },
    });
  });

  router.delete(
    '/auth/sessions/current',
    requireAuth,
    requireSuperAdmin({ allowWhenPasswordChangeRequired: true }),
    async (req, res, next) => {
      try {
        await authService.logoutSession(req.auth!.sessionId);
        clearSessionCookie(res, config);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/auth/password/change',
    requireAuth,
    requireSuperAdmin({ allowWhenPasswordChangeRequired: true }),
    async (req, res, next) => {
      try {
        const parsed = changePasswordSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new DomainError(400, 'VALIDATION_ERROR', 'Mot de passe actuel et nouveau mot de passe requis.');
        }
        await authService.changePassword(req.auth!, parsed.data);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/dahiras', requireAuth, requireSuperAdmin(), async (_req, res, next) => {
    try {
      const dahiras = await superAdminService.listDahiras();
      res.status(200).json({ dahiras });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/dahiras/:dahiraId/status',
    requireAuth,
    requireSuperAdmin(),
    async (req, res, next) => {
      try {
        const parsed = updateStatusSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new DomainError(400, 'VALIDATION_ERROR', 'Statut attendu : active ou suspended.');
        }
        const dahira = await superAdminService.updateDahiraStatus(
          req.auth!,
          String(req.params.dahiraId),
          parsed.data.status,
        );
        res.status(200).json({ dahira });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
