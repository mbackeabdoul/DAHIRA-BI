import { Router } from 'express';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { SassService } from './sass.service.js';

export function createSassRouter(
  authService: AuthService,
  sassService: SassService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/config', async (req, res, next) => {
    try {
      const config = await sassService.getConfig(req.auth!);
      res.status(200).json({ config });
    } catch (err) {
      next(err);
    }
  });

  router.put('/config', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const config = await sassService.updateConfig(req.auth!, {
        monthlyAmount: body.monthlyAmount,
        dueDay: body.dueDay,
        lateThresholdMonths: body.lateThresholdMonths,
      });
      res.status(200).json({ config });
    } catch (err) {
      next(err);
    }
  });

  router.get('/overview', async (req, res, next) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const overview = await sassService.getOverview(req.auth!, { month, status });
      res.status(200).json(overview);
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await sassService.recordPayment(req.auth!, {
        memberId: body.memberId,
        amount: body.amount,
        receiptReference: body.receiptReference,
        paidAt: body.paidAt,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/exemptions', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const exemptions = await sassService.createExemptions(req.auth!, {
        memberId: body.memberId,
        months: body.months,
        reason: body.reason,
      });
      res.status(201).json({ exemptions });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/exemptions/:exemptionId', async (req, res, next) => {
    try {
      await sassService.deleteExemption(req.auth!, String(req.params.exemptionId));
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', async (req, res, next) => {
    try {
      const detail = await sassService.getMySass(req.auth!);
      res.status(200).json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.get('/members/:memberId', async (req, res, next) => {
    try {
      const detail = await sassService.getMemberSass(req.auth!, String(req.params.memberId));
      res.status(200).json(detail);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
