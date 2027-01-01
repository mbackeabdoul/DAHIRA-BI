import { Router } from 'express';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { ActivityLogsService } from './activity-logs.service.js';

export function createActivityLogsRouter(
  authService: AuthService,
  service: ActivityLogsService,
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
      const result = await service.listLogs(req.auth!, {
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        actorAccountId:
          typeof req.query.actorAccountId === 'string' ? req.query.actorAccountId : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        limit: typeof req.query.limit === 'string' ? req.query.limit : undefined,
        offset: typeof req.query.offset === 'string' ? req.query.offset : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
