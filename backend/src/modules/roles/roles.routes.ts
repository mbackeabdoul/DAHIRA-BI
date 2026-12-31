import { Router } from 'express';
import { z } from 'zod';
import { DomainError } from '../../domain/access-control.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { RolesService } from './roles.service.js';

const createRoleSchema = z.object({
  name: z.string().min(1),
  permissions: z.array(z.string()),
});

export function createRolesRouter(authService: AuthService, rolesService: RolesService): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use(requireAuth, requireDahiraAccess());

  router.get('/', async (req, res, next) => {
    try {
      const roles = await rolesService.listRoles(req.auth!);
      res.status(200).json({ roles });
    } catch (err) {
      next(err);
    }
  });

  router.get('/permissions', (req, res, next) => {
    try {
      const permissions = rolesService.listFixedPermissions(req.auth!);
      res.status(200).json({ permissions });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const parsed = createRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Nom de rôle et liste de permissions requis.');
      }
      const role = await rolesService.createCustomRole(req.auth!, parsed.data);
      res.status(201).json({ role });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:roleId/members/:memberId', async (req, res, next) => {
    try {
      await rolesService.assignRole(
        req.auth!,
        String(req.params.roleId),
        String(req.params.memberId),
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:roleId/members/:memberId', async (req, res, next) => {
    try {
      await rolesService.removeRole(
        req.auth!,
        String(req.params.roleId),
        String(req.params.memberId),
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
