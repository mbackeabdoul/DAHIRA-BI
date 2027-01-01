import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedContext } from '../../../src/modules/auth/auth.repository.js';
import type { AuthService } from '../../../src/modules/auth/auth.service.js';
import type { CashReportRepository } from '../../../src/modules/cash/cash-report.repository.js';
import { CashReportService } from '../../../src/modules/cash/cash-report.service.js';
import { createCashRouter } from '../../../src/modules/cash/cash.routes.js';
import type { CashService } from '../../../src/modules/cash/cash.service.js';
import { MemberCardService } from '../../../src/modules/members/member-card.service.js';
import type { MembersRepository } from '../../../src/modules/members/members.repository.js';
import { createMembersRouter } from '../../../src/modules/members/members.routes.js';
import type { MembersService } from '../../../src/modules/members/members.service.js';
import { errorHandler } from '../../../src/presentation/middleware.js';

const MEMBER_UUID_1 = '11111111-1111-4111-8111-111111111111';
const MEMBER_UUID_2 = '22222222-2222-4222-8222-222222222222';

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    sessionId: 's1',
    accountId: 'a1',
    accountType: 'member',
    fullName: 'Membre B2',
    phone: '771112233',
    isActive: true,
    mustChangePassword: false,
    dahiraId: 'd1',
    dahiraName: 'Dahira Touba',
    dahiraCity: 'Dakar',
    dahiraStatus: 'active',
    memberId: MEMBER_UUID_1,
    permissions: [],
    ...overrides,
  };
}

describe('Lot 3 B2 services & routers (Cash Reports + Member Cards)', () => {
  it('CashReportService enforces finances:manage before DB, defaults to Dakar month, validates month, and exports CSV safely', async () => {
    const getMonthlyReportData = vi.fn().mockResolvedValue({
      dahira: { name: 'Dahira Touba', city: 'Dakar' },
      openingBalance: 5000,
      monthEntries: [
        {
          id: 'e1',
          direction: 'in',
          entryType: 'manual_in',
          category: null,
          amount: 2000,
          label: '=CMD()',
          receiptReference: 'REC-1',
          occurredAt: '2026-06-10T10:00:00.000Z',
          createdByName: 'Trésorier',
          cancellationReason: null,
          reversedEntry: null,
        },
      ],
    });
    const listActiveMembersForFinance = vi.fn().mockResolvedValue([
      { id: MEMBER_UUID_1, fullName: 'Awa Ndiaye', memberNumber: 'DH-001' },
    ]);
    const repo: CashReportRepository = { getMonthlyReportData, listActiveMembersForFinance };
    const service = new CashReportService(repo);

    // Without finances:manage -> 403 before DB
    await expect(service.getMonthlyReport(makeActor({ permissions: [] }), '2026-06')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    await expect(
      service.listActiveMembers(makeActor({ permissions: ['members:manage'] })),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(getMonthlyReportData).not.toHaveBeenCalled();
    expect(listActiveMembersForFinance).not.toHaveBeenCalled();

    const manager = makeActor({ permissions: ['finances:manage'] });

    // Invalid month -> 400 VALIDATION_ERROR before DB
    await expect(service.getMonthlyReport(manager, '2026-13')).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
    await expect(service.exportMonthlyReportCsv(manager, '')).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(getMonthlyReportData).not.toHaveBeenCalled();

    // Default month uses Africa/Dakar timezone
    const fixedNow = new Date('2026-06-15T12:00:00.000Z');
    const report = await service.getMonthlyReport(manager, undefined, fixedNow);
    expect(report.month).toBe('2026-06');
    expect(report.closingBalance).toBe(7000);

    const exported = await service.exportMonthlyReportCsv(manager, '2026-06', fixedNow);
    expect(exported.filename).toBe('rapport-financier-2026-06.csv');
    expect(exported.csv.startsWith('\uFEFF')).toBe(true);
    expect(exported.csv).toContain('"\'=CMD()"');

    const activeMembers = await service.listActiveMembers(manager);
    expect(activeMembers).toEqual({
      members: [{ id: MEMBER_UUID_1, fullName: 'Awa Ndiaye', memberNumber: 'DH-001' }],
    });
    expect(listActiveMembersForFinance).toHaveBeenCalledWith('d1');
  });

  it('MemberCardService checks permission BEFORE DB, validates UUID, rejects disabled, and builds safe QR', async () => {
    const findByAccountAndDahira = vi.fn().mockResolvedValue({
      id: MEMBER_UUID_1,
      fullName: 'Modou Diop',
      phone: '771112233',
      memberNumber: 'DH-007',
      joinedAt: new Date('2026-02-15T10:00:00.000Z'),
      status: 'active',
      accountType: 'member',
      roles: [],
    });
    const findByIdAndDahira = vi.fn().mockResolvedValue({
      id: MEMBER_UUID_2,
      fullName: 'Awa Ndiaye',
      phone: '779998877',
      memberNumber: 'DH-008',
      joinedAt: new Date('2026-03-01T00:00:00.000Z'),
      status: 'disabled',
      accountType: 'member',
      roles: [],
    });

    const repo = { findByAccountAndDahira, findByIdAndDahira } as unknown as MembersRepository;
    const service = new MemberCardService(repo);

    // Treasurer (finances:manage without members:manage) blocked BEFORE DB
    const treasurer = makeActor({ permissions: ['finances:manage'] });
    await expect(service.getMemberCard(treasurer, MEMBER_UUID_2)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(findByIdAndDahira).not.toHaveBeenCalled();

    // Secretary with invalid UUID -> 400 VALIDATION_ERROR before DB
    const secretary = makeActor({ permissions: ['members:manage'] });
    await expect(service.getMemberCard(secretary, 'not-a-uuid')).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(findByIdAndDahira).not.toHaveBeenCalled();

    // Secretary requesting disabled member -> 400 MEMBER_DISABLED
    await expect(service.getMemberCard(secretary, MEMBER_UUID_2)).rejects.toMatchObject({
      statusCode: 400,
      code: 'MEMBER_DISABLED',
    });

    // Own card succeeds with non-sensitive QR
    const ownCard = await service.getOwnCard(makeActor());
    expect(ownCard.memberNumber).toBe('DH-007');
    expect(ownCard.qrPayload).not.toContain('771112233');
    expect(JSON.parse(ownCard.qrPayload)).toEqual({
      v: 1,
      dahira: 'Dahira Touba',
      memberNumber: 'DH-007',
      fullName: 'Modou Diop',
      joinedAt: '2026-02-15',
    });
  });

  it('Cash & Members routers wire /reports/monthly, /reports/monthly/export, /me/card (before /:memberId), and /:memberId/card with Cache-Control: no-store', async () => {
    const actor = makeActor({ permissions: ['finances:manage', 'members:manage'] });
    const authService = { resolveSession: vi.fn().mockResolvedValue(actor) } as unknown as AuthService;

    const reportRepo: CashReportRepository = {
      getMonthlyReportData: vi.fn().mockResolvedValue({
        dahira: { name: 'Dahira Touba', city: 'Dakar' },
        openingBalance: 1000,
        monthEntries: [],
      }),
      listActiveMembersForFinance: vi.fn().mockResolvedValue([
        { id: MEMBER_UUID_1, fullName: 'Modou Diop', memberNumber: 'DH-007' },
      ]),
    };
    const membersRepo = {
      findByAccountAndDahira: vi.fn().mockResolvedValue({
        id: MEMBER_UUID_1,
        fullName: 'Modou Diop',
        phone: '771112233',
        memberNumber: 'DH-007',
        joinedAt: new Date('2026-02-15T10:00:00.000Z'),
        status: 'active',
        accountType: 'member',
        roles: [],
      }),
      findByIdAndDahira: vi.fn().mockResolvedValue(null),
    } as unknown as MembersRepository;

    const app = express();
    app.use(express.json());
    app.use(
      '/api/v1/cash',
      createCashRouter(authService, {} as CashService, new CashReportService(reportRepo)),
    );
    app.use(
      '/api/v1/members',
      createMembersRouter(authService, {} as MembersService, undefined, new MemberCardService(membersRepo)),
    );
    app.use(errorHandler);

    const rJson = await request(app).get('/api/v1/cash/reports/monthly?month=2026-06');
    expect(rJson.status).toBe(200);
    expect(rJson.headers['cache-control']).toBe('no-store');
    expect(rJson.body.closingBalance).toBe(1000);

    const rCsv = await request(app).get('/api/v1/cash/reports/monthly/export?month=2026-06');
    expect(rCsv.status).toBe(200);
    expect(rCsv.headers['cache-control']).toBe('no-store');
    expect(rCsv.headers['content-type']).toMatch(/^text\/csv;\s*charset=utf-8/i);
    expect(rCsv.headers['content-disposition']).toBe(
      'attachment; filename="rapport-financier-2026-06.csv"',
    );

    const rActive = await request(app).get('/api/v1/cash/active-members');
    expect(rActive.status).toBe(200);
    expect(rActive.headers['cache-control']).toBe('no-store');
    expect(rActive.body).toEqual({
      members: [{ id: MEMBER_UUID_1, fullName: 'Modou Diop', memberNumber: 'DH-007' }],
    });

    const meCard = await request(app).get('/api/v1/members/me/card');
    expect(meCard.status).toBe(200);
    expect(meCard.headers['cache-control']).toBe('no-store');
    expect(meCard.body.card.memberNumber).toBe('DH-007');
    expect(membersRepo.findByIdAndDahira).not.toHaveBeenCalled();

    const notFoundCard = await request(app).get(`/api/v1/members/${MEMBER_UUID_2}/card`);
    expect(notFoundCard.status).toBe(404);
    expect(notFoundCard.headers['cache-control']).toBe('no-store');
  });
});
