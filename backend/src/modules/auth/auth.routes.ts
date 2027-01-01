import { Router } from 'express';
import { z } from 'zod';
import { DomainError } from '../../domain/access-control.js';
import type { AppConfig } from '../../infrastructure/config.js';
import { clearSessionCookie, setSessionCookie } from '../../infrastructure/session-cookie.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from './auth.service.js';

const registerSchema = z.object({
  name: z.string().min(1),
  city: z.string().min(1),
  fullName: z.string().min(1),
  phone: z.string().min(1),
  password: z.string().min(1),
});

const loginSchema = z.object({
  phone: z.string().min(1),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
});

export function createAuthRouter(authService: AuthService, config: AppConfig): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.post('/registrations', async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Vérifiez les informations saisies et réessayez.');
      }
      const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
      const result = await authService.registerDahira({ ...parsed.data, ipKey });

      setSessionCookie(res, result.sessionToken, config);
      res.status(201).json({
        dahira: result.dahira,
        account: result.account,
        member: result.member,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/sessions', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Téléphone et mot de passe sont obligatoires.');
      }
      const result = await authService.loginDahira(parsed.data);
      setSessionCookie(res, result.sessionToken, config);
      res.status(200).json({
        account: result.account,
        dahira: result.dahira,
        permissions: result.permissions,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/sessions/current', requireAuth, async (req, res, next) => {
    try {
      if (req.auth!.accountType === 'super_admin') {
        throw new DomainError(403, 'FORBIDDEN', 'Utilisez la déconnexion de l’espace super admin.');
      }
      await authService.logoutSession(req.auth!.sessionId);
      clearSessionCookie(res, config);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, requireDahiraAccess(), (req, res) => {
    const auth = req.auth!;
    res.status(200).json({
      account: {
        id: auth.accountId,
        accountType: auth.accountType,
        fullName: auth.fullName,
        phone: auth.phone,
        mustChangePassword: auth.mustChangePassword,
      },
      dahira: {
        id: auth.dahiraId,
        name: auth.dahiraName,
        city: auth.dahiraCity,
        status: auth.dahiraStatus,
        hasLogo: auth.dahiraHasLogo ?? false,
        logoUpdatedAt: auth.dahiraLogoUpdatedAt ?? null,
      },
      memberId: auth.memberId,
      permissions: auth.permissions,
    });
  });

  router.post(
    '/password/change',
    requireAuth,
    requireDahiraAccess({ allowWhenPasswordChangeRequired: true }),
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

  return router;
}
