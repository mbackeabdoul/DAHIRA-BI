import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedContext } from '../../../src/modules/auth/auth.repository.js';
import type { AuthService } from '../../../src/modules/auth/auth.service.js';
import type { CashRepository } from '../../../src/modules/cash/cash.repository.js';
import { CashService } from '../../../src/modules/cash/cash.service.js';
import { CollectionsReadService } from '../../../src/modules/collections/collections.read.service.js';
import type { CollectionsRepository } from '../../../src/modules/collections/collections.repository.js';
import { createCollectionsRouter } from '../../../src/modules/collections/collections.router.js';
import { CollectionsWriteService } from '../../../src/modules/collections/collections.write.service.js';
import type { DiayanteRepository } from '../../../src/modules/diayante/diayante.repository.js';
import { createDiayanteRouter } from '../../../src/modules/diayante/diayante.router.js';
import { DiayanteService } from '../../../src/modules/diayante/diayante.service.js';
import { errorHandler } from '../../../src/presentation/middleware.js';

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    sessionId: 's1',
    accountId: 'a1',
    accountType: 'member',
    fullName: 'Membre Lot3',
    phone: '771112233',
    isActive: true,
    mustChangePassword: false,
    dahiraId: 'd1',
    dahiraName: 'Dahira Test',
    dahiraCity: 'Dakar',
    dahiraStatus: 'active',
    memberId: 'm1',
    permissions: [],
    ...overrides,
  };
}

describe('Lot 3 B1 services & routers (Collections, Diayante, Cash extensions)', () => {
  it('CashService.listEntries accepts collection and diayante types and rejects unknown types', async () => {
    const listEntries = vi.fn().mockResolvedValue({
      balance: 0,
      totals: {
        sassMonthlyIn: 0,
        collectionIn: 0,
        diayanteIn: 0,
        manualIn: 0,
        totalIn: 0,
        expensesOut: 0,
        netPeriod: 0,
      },
      entries: [],
    });
    const service = new CashService({ listEntries } as unknown as CashRepository);
    const manager = makeActor({ permissions: ['finances:manage'] });

    await service.listEntries(manager, { type: 'collection' });
    await service.listEntries(manager, { type: 'diayante' });
    expect(listEntries).toHaveBeenCalledTimes(2);
    expect(listEntries).toHaveBeenNthCalledWith(1, 'd1', { type: 'collection', from: undefined, toExclusive: undefined });
    expect(listEntries).toHaveBeenNthCalledWith(2, 'd1', { type: 'diayante', from: undefined, toExclusive: undefined });

    await expect(service.listEntries(manager, { type: 'invalid_type' })).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
  });

  it('Collections & Diayante routers enforce Cache-Control: no-store, route /me before /:id, and check RBAC before DB', async () => {
    const memberActor = makeActor({ permissions: [] });
    const authService = {
      resolveSession: vi.fn().mockResolvedValue(memberActor),
    } as unknown as AuthService;

    const colRepo = {
      listCollections: vi.fn(),
      findCollectionById: vi.fn(),
      listForMember: vi.fn().mockResolvedValue([]),
      createCollection: vi.fn(),
    } as unknown as CollectionsRepository;

    const diaRepo = {
      listCampaigns: vi.fn().mockResolvedValue([
        {
          id: 'c1',
          name: 'Ziar 2026',
          description: null,
          targetAmount: 100000,
          status: 'open',
          closedAt: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          confirmedTotal: 50000,
          confirmedCount: 5,
          pendingTotal: 10000,
          pendingCount: 1,
        },
      ]),
      listDonations: vi.fn(),
      listMemberDonations: vi.fn().mockResolvedValue([]),
    } as unknown as DiayanteRepository;

    const app = express();
    app.use(express.json());
    app.use(
      '/api/v1/collections',
      createCollectionsRouter(
        authService,
        new CollectionsReadService(colRepo),
        new CollectionsWriteService(colRepo),
      ),
    );
    app.use('/api/v1/diayante', createDiayanteRouter(authService, new DiayanteService(diaRepo)));
    app.use(errorHandler);

    // /collections/me hits listForMember (NOT findCollectionById) with Cache-Control: no-store
    const colMe = await request(app).get('/api/v1/collections/me');
    expect(colMe.status).toBe(200);
    expect(colMe.headers['cache-control']).toBe('no-store');
    expect(colRepo.listForMember).toHaveBeenCalledWith('d1', 'm1');
    expect(colRepo.findCollectionById).not.toHaveBeenCalled();

    // Simple member calling /collections gets 403 before DB
    const colList = await request(app).get('/api/v1/collections');
    expect(colList.status).toBe(403);
    expect(colList.headers['cache-control']).toBe('no-store');
    expect(colRepo.listCollections).not.toHaveBeenCalled();

    // /diayante/campaigns strips aggregates for simple member and sets Cache-Control: no-store
    const diaCamps = await request(app).get('/api/v1/diayante/campaigns');
    expect(diaCamps.status).toBe(200);
    expect(diaCamps.headers['cache-control']).toBe('no-store');
    expect(diaCamps.body.campaigns[0].confirmedTotal).toBeUndefined();

    // /diayante/donations blocked for simple member before DB
    const diaDonations = await request(app).get('/api/v1/diayante/donations');
    expect(diaDonations.status).toBe(403);
    expect(diaDonations.headers['cache-control']).toBe('no-store');
    expect(diaRepo.listDonations).not.toHaveBeenCalled();
  });
});
