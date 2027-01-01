import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { ActivityLogRecorder } from '../../../src/modules/activity-logs/activity-log.recorder.js';
import type { AuthenticatedContext } from '../../../src/modules/auth/auth.repository.js';
import type { DashboardRepository } from '../../../src/modules/dashboard/dashboard.repository.js';
import { DashboardService } from '../../../src/modules/dashboard/dashboard.service.js';
import type { MemberPhotoRepository } from '../../../src/modules/members/member-photo.repository.js';
import { MemberPhotoService } from '../../../src/modules/members/member-photo.service.js';
import type { SettingsRepository } from '../../../src/modules/settings/settings.repository.js';
import { SettingsService } from '../../../src/modules/settings/settings.service.js';
import { imageUploadMiddleware } from '../../../src/presentation/image-upload.middleware.js';
import { errorHandler } from '../../../src/presentation/middleware.js';

const MEMBER_1 = '11111111-1111-4111-8111-111111111111';
const MEMBER_2 = '22222222-2222-4222-8222-222222222222';

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    sessionId: 's1',
    accountId: 'a1',
    accountType: 'member',
    fullName: 'Membre Lot4',
    phone: '771112233',
    isActive: true,
    mustChangePassword: false,
    dahiraId: 'd1',
    dahiraName: 'Dahira Touba',
    dahiraCity: 'Dakar',
    dahiraStatus: 'active',
    dahiraHasLogo: false,
    dahiraLogoUpdatedAt: null,
    memberId: MEMBER_1,
    permissions: [],
    ...overrides,
  };
}

describe('Lot 4 B2: imageUploadMiddleware & Services RBAC/DB guards', () => {
  it('imageUploadMiddleware rejects SVG/non-image (400 INVALID_IMAGE), rejects >512KiB (413 IMAGE_TOO_LARGE), and accepts PNG', async () => {
    const app = express();
    app.put('/upload', imageUploadMiddleware, (req, res) => {
      res.status(200).json({ size: Buffer.isBuffer(req.body) ? req.body.length : 0 });
    });
    app.use(errorHandler);

    const svgRes = await request(app)
      .put('/upload')
      .set('Content-Type', 'image/svg+xml')
      .send('<svg></svg>');
    expect(svgRes.status).toBe(400);
    expect(svgRes.body.code).toBe('INVALID_IMAGE');

    const bigRes = await request(app)
      .put('/upload')
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(512 * 1024 + 1));
    expect(bigRes.status).toBe(413);
    expect(bigRes.body.code).toBe('IMAGE_TOO_LARGE');

    const okRes = await request(app)
      .put('/upload')
      .set('Content-Type', 'image/png')
      .send(Buffer.alloc(128));
    expect(okRes.status).toBe(200);
    expect(okRes.body.size).toBe(128);
  });

  it('DashboardService skips unauthorized repository queries (RM-24) and rejects plain member before DB', async () => {
    const repo: DashboardRepository = {
      findDahiraInfo: vi.fn().mockResolvedValue({ id: 'd1', name: 'Dahira', city: 'Dakar', logoUpdatedAt: null }),
      getMemberCounts: vi.fn().mockResolvedValue({ activeCount: 5, disabledCount: 1 }),
      getFinancesData: vi.fn().mockResolvedValue({
        cashBalance: 10000,
        sass: { config: null, members: [], activeAllocations: [], exemptions: [] },
        openCollectionsCount: 1,
        openCollectionsDue: [],
      }),
      getEventsData: vi.fn().mockResolvedValue({
        nextEvent: null,
        upcomingThisMonthCount: 0,
        upcomingNext7Days: [],
      }),
    };
    const service = new DashboardService(repo);

    await expect(service.getDashboard(makeActor({ permissions: [] }))).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(repo.findDahiraInfo).not.toHaveBeenCalled();

    const treasPayload = await service.getDashboard(makeActor({ permissions: ['finances:manage'] }));
    expect('members' in treasPayload).toBe(false);
    expect(repo.getMemberCounts).not.toHaveBeenCalled();
    expect(repo.getFinancesData).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();
    const secPayload = await service.getDashboard(makeActor({ permissions: ['members:manage'] }));
    expect('finances' in secPayload).toBe(false);
    expect(repo.getFinancesData).not.toHaveBeenCalled();
    expect(repo.getMemberCounts).toHaveBeenCalledTimes(1);
  });

  it('MemberPhotoService.getPhoto checks permission BEFORE DB (RM-05) and SettingsService enforces Dieuwrigne (RM-22)', async () => {
    const photoRepo: MemberPhotoRepository = {
      findTarget: vi.fn(),
      updatePhoto: vi.fn(),
      deletePhoto: vi.fn(),
      getPhoto: vi.fn(),
    };
    const recorder = { record: vi.fn() } as unknown as ActivityLogRecorder;
    const photoService = new MemberPhotoService(photoRepo, recorder);

    await expect(
      photoService.getPhoto(makeActor({ memberId: MEMBER_1, permissions: ['finances:manage'] }), MEMBER_2),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(photoRepo.getPhoto).not.toHaveBeenCalled();

    const settingsRepo = {
      getSettings: vi.fn(),
      updateSettings: vi.fn(),
      updateLogo: vi.fn(),
      deleteLogo: vi.fn(),
      getLogo: vi.fn(),
      loadExportData: vi.fn(),
    } as unknown as SettingsRepository;
    const settingsService = new SettingsService(settingsRepo, recorder);

    const adjoint = makeActor({
      accountType: 'member',
      permissions: ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
    });
    await expect(settingsService.getSettings(adjoint)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    await expect(settingsService.exportDahiraJson(adjoint)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(settingsRepo.getSettings).not.toHaveBeenCalled();
    expect(settingsRepo.loadExportData).not.toHaveBeenCalled();
  });
});
