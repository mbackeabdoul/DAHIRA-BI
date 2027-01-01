import { Router } from 'express';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { CollectionsReadService } from './collections.read.service.js';
import type { CollectionsWriteService } from './collections.write.service.js';

export function createCollectionsRouter(
  authService: AuthService,
  readService: CollectionsReadService,
  writeService: CollectionsWriteService,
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
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const collections = await readService.listCollections(req.auth!, { status });
      res.status(200).json({ collections });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const collection = await writeService.createCollection(req.auth!, body);
      res.status(201).json({ collection });
    } catch (err) {
      next(err);
    }
  });

  // Declared strictly BEFORE /:collectionId
  router.get('/me', async (req, res, next) => {
    try {
      const collections = await readService.getMyCollections(req.auth!);
      res.status(200).json({ collections });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:collectionId', async (req, res, next) => {
    try {
      const participantStatus =
        typeof req.query.participantStatus === 'string'
          ? req.query.participantStatus
          : undefined;
      const detail = await readService.getCollectionDetail(
        req.auth!,
        String(req.params.collectionId),
        { participantStatus },
      );
      res.status(200).json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:collectionId/payments', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await writeService.recordPayment(
        req.auth!,
        String(req.params.collectionId),
        body,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:collectionId/close', async (req, res, next) => {
    try {
      const collection = await writeService.closeCollection(
        req.auth!,
        String(req.params.collectionId),
      );
      res.status(200).json({ collection });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:collectionId/event', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const collection = await writeService.updateCollectionEvent(
        req.auth!,
        String(req.params.collectionId),
        body,
      );
      res.status(200).json({ collection });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
