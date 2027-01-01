import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import type { AppConfig } from './infrastructure/config.js';
import { ActivityLogRecorder } from './modules/activity-logs/activity-log.recorder.js';
import { createActivityLogsRouter } from './modules/activity-logs/activity-logs.routes.js';
import { ActivityLogsService } from './modules/activity-logs/activity-logs.service.js';
import { PrismaActivityLogsRepository } from './modules/activity-logs/prisma-activity-logs.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { PrismaAuthRepository } from './modules/auth/prisma-auth.repository.js';
import { PrismaCashReportRepository } from './modules/cash/cash-report.repository.js';
import { CashReportService } from './modules/cash/cash-report.service.js';
import { createCashRouter } from './modules/cash/cash.routes.js';
import { CashService } from './modules/cash/cash.service.js';
import { PrismaCashRepository } from './modules/cash/prisma-cash.repository.js';
import { CollectionsEventRepository } from './modules/collections/collections-event.repository.js';
import { CollectionsReadService } from './modules/collections/collections.read.service.js';
import { CollectionsRepository } from './modules/collections/collections.repository.js';
import { createCollectionsRouter } from './modules/collections/collections.router.js';
import { CollectionsWriteService } from './modules/collections/collections.write.service.js';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { DashboardService } from './modules/dashboard/dashboard.service.js';
import { PrismaDashboardRepository } from './modules/dashboard/prisma-dashboard.repository.js';
import { DiayanteRepository } from './modules/diayante/diayante.repository.js';
import { createDiayanteRouter } from './modules/diayante/diayante.router.js';
import { DiayanteService } from './modules/diayante/diayante.service.js';
import { EventsReadService } from './modules/events/events-read.service.js';
import { EventsWriteService } from './modules/events/events-write.service.js';
import { createEventsRouter } from './modules/events/events.routes.js';
import { PrismaEventsRepository } from './modules/events/prisma-events.repository.js';
import { MemberCardService } from './modules/members/member-card.service.js';
import { PrismaMemberPhotoRepository } from './modules/members/member-photo.repository.js';
import { createMemberPhotoRouter } from './modules/members/member-photo.routes.js';
import { MemberPhotoService } from './modules/members/member-photo.service.js';
import { MembersImportService } from './modules/members/members-import.service.js';
import { createMembersRouter } from './modules/members/members.routes.js';
import { MembersService } from './modules/members/members.service.js';
import { PrismaMembersRepository } from './modules/members/prisma-members.repository.js';
import { PrismaRolesRepository } from './modules/roles/prisma-roles.repository.js';
import { createRolesRouter } from './modules/roles/roles.routes.js';
import { RolesService } from './modules/roles/roles.service.js';
import { PrismaSassRepository } from './modules/sass/prisma-sass.repository.js';
import { createSassRouter } from './modules/sass/sass.routes.js';
import { SassService } from './modules/sass/sass.service.js';
import { PrismaSettingsRepository } from './modules/settings/prisma-settings.repository.js';
import { createSettingsRouter } from './modules/settings/settings.routes.js';
import { SettingsService } from './modules/settings/settings.service.js';
import { PrismaSuperAdminRepository } from './modules/super-admin/prisma-super-admin.repository.js';
import { createSuperAdminRouter } from './modules/super-admin/super-admin.routes.js';
import { SuperAdminService } from './modules/super-admin/super-admin.service.js';
import { createCsrfOriginGuard, errorHandler } from './presentation/middleware.js';

export function createApp(prisma: PrismaClient, config: AppConfig): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: config.frontendOrigin,
      credentials: true,
    }),
  );
  app.use(createCsrfOriginGuard(config.frontendOrigin));
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());

  // Composition Root (Dependency Inversion: services depend only on repository interfaces)
  const activityLogsRepo = new PrismaActivityLogsRepository(prisma);
  const activityLogRecorder = new ActivityLogRecorder(activityLogsRepo);
  const activityLogsService = new ActivityLogsService(activityLogsRepo);

  const authService = new AuthService(new PrismaAuthRepository(prisma), config);
  const membersRepo = new PrismaMembersRepository(prisma);
  const membersService = new MembersService(membersRepo, activityLogRecorder);
  const membersImportService = new MembersImportService(membersRepo, activityLogRecorder);
  const memberCardService = new MemberCardService(membersRepo);
  const memberPhotoService = new MemberPhotoService(
    new PrismaMemberPhotoRepository(prisma),
    activityLogRecorder,
  );
  const rolesService = new RolesService(new PrismaRolesRepository(prisma), activityLogRecorder);
  const sassService = new SassService(new PrismaSassRepository(prisma), activityLogRecorder);
  const cashService = new CashService(new PrismaCashRepository(prisma), activityLogRecorder);
  const cashReportService = new CashReportService(new PrismaCashReportRepository(prisma));
  const collectionsRepo = new CollectionsRepository(prisma);
  const collectionsEventRepo = new CollectionsEventRepository(prisma);
  const collectionsReadService = new CollectionsReadService(collectionsRepo);
  const collectionsWriteService = new CollectionsWriteService(
    collectionsRepo,
    collectionsEventRepo,
    activityLogRecorder,
  );
  const diayanteService = new DiayanteService(
    new DiayanteRepository(prisma),
    activityLogRecorder,
  );
  const eventsRepo = new PrismaEventsRepository(prisma);
  const eventsReadService = new EventsReadService(eventsRepo);
  const eventsWriteService = new EventsWriteService(eventsRepo, activityLogRecorder);
  const dashboardService = new DashboardService(new PrismaDashboardRepository(prisma));
  const settingsService = new SettingsService(
    new PrismaSettingsRepository(prisma),
    activityLogRecorder,
  );
  const superAdminService = new SuperAdminService(
    new PrismaSuperAdminRepository(prisma),
    authService,
    config,
  );

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({ status: 'ok', app: 'Dahira-Bi' });
  });

  app.use('/api/v1/auth', createAuthRouter(authService, config));
  app.use(
    '/api/v1/members',
    createMemberPhotoRouter(authService, memberPhotoService),
    createMembersRouter(authService, membersService, membersImportService, memberCardService),
  );
  app.use('/api/v1/roles', createRolesRouter(authService, rolesService));
  app.use('/api/v1/sass', createSassRouter(authService, sassService));
  app.use('/api/v1/cash', createCashRouter(authService, cashService, cashReportService));
  app.use(
    '/api/v1/collections',
    createCollectionsRouter(authService, collectionsReadService, collectionsWriteService),
  );
  app.use('/api/v1/diayante', createDiayanteRouter(authService, diayanteService));
  app.use('/api/v1/events', createEventsRouter(authService, eventsReadService, eventsWriteService));
  app.use('/api/v1/dashboard', createDashboardRouter(authService, dashboardService));
  app.use('/api/v1/dahira', createSettingsRouter(authService, settingsService));
  app.use('/api/v1/activity-logs', createActivityLogsRouter(authService, activityLogsService));
  app.use('/api/v1/super-admin', createSuperAdminRouter(authService, superAdminService, config));

  app.use(errorHandler);

  return app;
}
