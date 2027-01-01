import { Router } from 'express';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { DashboardService } from './dashboard.service.js';

export function createDashboardRouter(
  authService: AuthService,
  service: DashboardService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/', async (req, res, next) => {
    try {
      const payload = await service.getDashboard(req.auth!);
      res.status(200).json(payload);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
