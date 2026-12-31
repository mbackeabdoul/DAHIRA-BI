import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import type { AppConfig } from './infrastructure/config.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { PrismaAuthRepository } from './modules/auth/prisma-auth.repository.js';
import { createCashRouter } from './modules/cash/cash.routes.js';
import { CashService } from './modules/cash/cash.service.js';
import { PrismaCashRepository } from './modules/cash/prisma-cash.repository.js';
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
import { PrismaSuperAdminRepository } from './modules/super-admin/prisma-super-admin.repository.js';
import { createSuperAdminRouter } from './modules/super-admin/super-admin.routes.js';
import { SuperAdminService } from './modules/super-admin/super-admin.service.js';
import { createCsrfOriginGuard, errorHandler } from './presentation/middleware.js';

export function createApp(prisma: PrismaClient, config: AppConfig): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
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
  const authService = new AuthService(new PrismaAuthRepository(prisma), config);
  const membersRepo = new PrismaMembersRepository(prisma);
  const membersService = new MembersService(membersRepo);
  const membersImportService = new MembersImportService(membersRepo);
  const rolesService = new RolesService(new PrismaRolesRepository(prisma));
  const sassService = new SassService(new PrismaSassRepository(prisma));
  const cashService = new CashService(new PrismaCashRepository(prisma));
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
    createMembersRouter(authService, membersService, membersImportService),
  );
  app.use('/api/v1/roles', createRolesRouter(authService, rolesService));
  app.use('/api/v1/sass', createSassRouter(authService, sassService));
  app.use('/api/v1/cash', createCashRouter(authService, cashService));
  app.use('/api/v1/super-admin', createSuperAdminRouter(authService, superAdminService, config));

  app.use(errorHandler);

  return app;
}
