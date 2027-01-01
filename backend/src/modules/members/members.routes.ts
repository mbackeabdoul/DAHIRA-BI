import express, { Router } from 'express';
import { z } from 'zod';
import { DomainError } from '../../domain/access-control.js';
import { createRequireAuth, requireDahiraAccess } from '../../presentation/middleware.js';
import type { AuthService } from '../auth/auth.service.js';
import type { MemberCardService } from './member-card.service.js';
import type { MembersImportService } from './members-import.service.js';
import type { MembersService } from './members.service.js';

const createMemberSchema = z.object({
  fullName: z.string().min(1),
  phone: z.string().min(1),
  joinedAt: z.string().datetime().optional(),
});

const updateMemberSchema = z.object({
  fullName: z.string().min(1).optional(),
  phone: z.string().min(1).optional(),
  joinedAt: z.string().datetime().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['active', 'disabled']),
});

function extractCsvContent(body: unknown): unknown {
  if (typeof body === 'string') {
    return body;
  }
  if (body && typeof body === 'object' && 'csvContent' in body) {
    return (body as { csvContent?: unknown }).csvContent;
  }
  return undefined;
}

export function createMembersRouter(
  authService: AuthService,
  membersService: MembersService,
  membersImportService?: MembersImportService,
  memberCardService?: MemberCardService,
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(authService);
  const parseCsvText = express.text({ type: ['text/csv', 'text/plain'], limit: '256kb' });

  router.use(['/me/card', '/:memberId/card'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth, requireDahiraAccess());

  router.get('/', async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const statusRaw = typeof req.query.status === 'string' ? req.query.status : undefined;
      if (statusRaw && statusRaw !== 'active' && statusRaw !== 'disabled') {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Filtre de statut invalide.');
      }
      const members = await membersService.listMembers(req.auth!, {
        search,
        status: statusRaw as 'active' | 'disabled' | undefined,
      });
      res.status(200).json({ members });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const parsed = createMemberSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Vérifiez les informations du membre.');
      }
      const result = await membersService.createMember(req.auth!, {
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        joinedAt: parsed.data.joinedAt ? new Date(parsed.data.joinedAt) : undefined,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  if (membersImportService) {
    router.get('/import/template', (req, res, next) => {
      try {
        const csv = membersImportService.getTemplate(req.auth!);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="modele-membres-dahira.csv"');
        res.status(200).send(csv);
      } catch (err) {
        next(err);
      }
    });

    router.post('/import/preview', parseCsvText, async (req, res, next) => {
      try {
        const csvContent = extractCsvContent(req.body);
        const result = await membersImportService.previewCsv(req.auth!, csvContent);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    });

    router.post('/import/confirm', parseCsvText, async (req, res, next) => {
      try {
        const csvContent = extractCsvContent(req.body);
        const result = await membersImportService.confirmCsv(req.auth!, csvContent);
        res.setHeader('Cache-Control', 'no-store');
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    });
  }

  router.get('/me', async (req, res, next) => {
    try {
      const member = await membersService.getMe(req.auth!);
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  // Declared strictly BEFORE /:memberId
  if (memberCardService) {
    router.get('/me/card', async (req, res, next) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const card = await memberCardService.getOwnCard(req.auth!);
        res.status(200).json({ card });
      } catch (err) {
        next(err);
      }
    });

    router.get('/:memberId/card', async (req, res, next) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const card = await memberCardService.getMemberCard(
          req.auth!,
          String(req.params.memberId),
        );
        res.status(200).json({ card });
      } catch (err) {
        next(err);
      }
    });
  }

  router.get('/:memberId', async (req, res, next) => {
    try {
      const member = await membersService.getById(req.auth!, String(req.params.memberId));
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:memberId', async (req, res, next) => {
    try {
      const parsed = updateMemberSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Vérifiez les informations modifiées.');
      }
      const member = await membersService.updateMember(req.auth!, String(req.params.memberId), {
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        joinedAt: parsed.data.joinedAt ? new Date(parsed.data.joinedAt) : undefined,
      });
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:memberId/status', async (req, res, next) => {
    try {
      const parsed = updateStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Statut attendu : active ou disabled.');
      }
      const member = await membersService.updateMemberStatus(
        req.auth!,
        String(req.params.memberId),
        parsed.data.status,
      );
      res.status(200).json({ member });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:memberId/password-reset', async (req, res, next) => {
    try {
      const result = await membersService.resetMemberPassword(
        req.auth!,
        String(req.params.memberId),
      );
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
