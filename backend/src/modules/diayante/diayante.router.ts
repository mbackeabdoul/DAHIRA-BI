import { Router } from 'express';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { DiayanteService } from './diayante.service.js';

export function createDiayanteRouter(
  authService: AuthService,
  diayanteService: DiayanteService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/campaigns', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const campaigns = await diayanteService.listCampaigns(req.auth!, { status });
      res.status(200).json({ campaigns });
    } catch (err) {
      next(err);
    }
  });

  router.post('/campaigns', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const campaign = await diayanteService.createCampaign(req.auth!, body);
      res.status(201).json({ campaign });
    } catch (err) {
      next(err);
    }
  });

  router.post('/campaigns/:campaignId/close', async (req, res, next) => {
    try {
      const campaign = await diayanteService.closeCampaign(
        req.auth!,
        String(req.params.campaignId),
      );
      res.status(200).json({ campaign });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', async (req, res, next) => {
    try {
      const result = await diayanteService.getMyDiayante(req.auth!);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/declarations', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const donation = await diayanteService.declarePromise(req.auth!, body);
      res.status(201).json({ donation });
    } catch (err) {
      next(err);
    }
  });

  router.get('/donations', async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const campaignId =
        typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
      const result = await diayanteService.listDonations(req.auth!, { status, campaignId });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/donations', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await diayanteService.createDirectDonation(req.auth!, body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/donations/:donationId/confirm', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await diayanteService.confirmDonation(
        req.auth!,
        String(req.params.donationId),
        body,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
