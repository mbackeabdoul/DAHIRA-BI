import { Router, type NextFunction, type Request, type Response } from 'express';
import { assertHasPermission } from '../../domain/access-control.js';
import { imageUploadMiddleware } from '../../presentation/image-upload.middleware.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { MemberPhotoService } from './member-photo.service.js';

function requireMembersManage(req: Request, _res: Response, next: NextFunction): void {
  try {
    assertHasPermission(req.auth!.permissions, 'members:manage');
    next();
  } catch (err) {
    next(err);
  }
}

export function createMemberPhotoRouter(
  authService: AuthService,
  service: MemberPhotoService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);
  const dahiraAccess = requireDahiraAccess();

  const setNoStore = (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  };

  router.put(
    '/:memberId/photo',
    setNoStore,
    requireAuth,
    dahiraAccess,
    requireMembersManage,
    imageUploadMiddleware,
    async (req, res, next) => {
      try {
        const bytes = Buffer.isBuffer(req.body) ? req.body : undefined;
        const result = await service.uploadPhoto(
          req.auth!,
          String(req.params.memberId),
          bytes,
          req.headers['content-type'],
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:memberId/photo',
    setNoStore,
    requireAuth,
    dahiraAccess,
    async (req, res, next) => {
      try {
        const result = await service.deletePhoto(req.auth!, String(req.params.memberId));
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:memberId/photo',
    setNoStore,
    requireAuth,
    dahiraAccess,
    async (req, res, next) => {
      try {
        const photo = await service.getPhoto(req.auth!, String(req.params.memberId));
        res.setHeader('Content-Type', photo.mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('Cache-Control', 'private, no-store');
        res.status(200).send(Buffer.from(photo.bytes));
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
