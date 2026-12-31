import { Router } from 'express';
import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { CashService } from './cash.service.js';

export function createCashRouter(
  authService: AuthService,
  cashService: CashService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/summary', async (req, res, next) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const summary = await cashService.getSummary(req.auth!, month);
      res.status(200).json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.get('/entries', async (req, res, next) => {
    try {
      const type = typeof req.query.type === 'string' ? req.query.type : undefined;
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const result = await cashService.listEntries(req.auth!, { type, from, to });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/entries/in', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await cashService.createManualIn(req.auth!, {
        amount: body.amount,
        label: body.label,
        receiptReference: body.receiptReference,
        occurredAt: body.occurredAt,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/entries/out', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await cashService.createExpense(req.auth!, {
        amount: body.amount,
        category: body.category,
        label: body.label,
        receiptReference: body.receiptReference,
        occurredAt: body.occurredAt,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // RM-09: Immutable ledger — PUT / PATCH / DELETE strictly forbidden (405) AFTER auth + dahira + finances:manage
  const rejectMutation = (
    req: Parameters<Parameters<Router['put']>[1]>[0],
    res: Parameters<Parameters<Router['put']>[1]>[1],
    next: Parameters<Parameters<Router['put']>[1]>[2],
  ) => {
    try {
      assertHasPermission(req.auth!.permissions, 'finances:manage');
      res.setHeader('Allow', 'GET, POST');
      throw new DomainError(
        405,
        'METHOD_NOT_ALLOWED',
        'Les écritures de caisse sont immuables et ne peuvent être ni modifiées ni supprimées. Utilisez l’annulation.',
      );
    } catch (err) {
      next(err);
    }
  };

  router.put('/entries/:entryId', rejectMutation);
  router.patch('/entries/:entryId', rejectMutation);
  router.delete('/entries/:entryId', rejectMutation);

  router.post('/entries/:entryId/cancel', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await cashService.cancelEntry(req.auth!, String(req.params.entryId), {
        reason: body.reason,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
