import { Router } from 'express';
import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { EventsReadService } from './events-read.service.js';
import type { EventsWriteService } from './events-write.service.js';

export function createEventsRouter(
  authService: AuthService,
  readService: EventsReadService,
  writeService: EventsWriteService,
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
      const events = await readService.listEvents(req.auth!, {
        period: typeof req.query.period === 'string' ? req.query.period : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
        month: typeof req.query.month === 'string' ? req.query.month : undefined,
      });
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const event = await writeService.createEvent(req.auth!, body);
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  });

  // Declared strictly BEFORE /:eventId
  router.get('/active-members', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const result = await readService.listActiveMembers(req.auth!);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  // Declared strictly BEFORE /:eventId
  router.get('/me', async (req, res, next) => {
    try {
      const events = await readService.getMyEvents(req.auth!, {
        period: typeof req.query.period === 'string' ? req.query.period : undefined,
      });
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:eventId', async (req, res, next) => {
    try {
      const event = await readService.getEventDetail(req.auth!, String(req.params.eventId));
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:eventId/participants', async (req, res, next) => {
    try {
      const result = await readService.getEventParticipants(
        req.auth!,
        String(req.params.eventId),
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:eventId', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const event = await writeService.updateEvent(req.auth!, String(req.params.eventId), body);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  // RM-21: Physical deletion strictly forbidden (405 after auth + dahira + events:manage)
  router.delete('/:eventId', (req, res, next) => {
    try {
      assertHasPermission(req.auth!.permissions, 'events:manage');
      res.setHeader('Allow', 'GET, PATCH');
      throw new DomainError(
        405,
        'METHOD_NOT_ALLOWED',
        'La suppression physique d’un événement est interdite. Utilisez l’annulation motivée.',
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/:eventId/cancel', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const event = await writeService.cancelEvent(req.auth!, String(req.params.eventId), body);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:eventId/participants', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await writeService.syncParticipants(
        req.auth!,
        String(req.params.eventId),
        body,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.put('/:eventId/attendance', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await writeService.markAttendance(
        req.auth!,
        String(req.params.eventId),
        body,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.put('/:eventId/rsvp', async (req, res, next) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await writeService.upsertRsvp(
        req.auth!,
        String(req.params.eventId),
        body,
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
