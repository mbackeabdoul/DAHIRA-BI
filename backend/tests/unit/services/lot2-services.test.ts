import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import type { AuthenticatedContext } from '../../../src/modules/auth/auth.repository.js';
import type { AuthService } from '../../../src/modules/auth/auth.service.js';
import type { CashRepository } from '../../../src/modules/cash/cash.repository.js';
import { createCashRouter } from '../../../src/modules/cash/cash.routes.js';
import { CashService } from '../../../src/modules/cash/cash.service.js';
import type { MembersRepository } from '../../../src/modules/members/members.repository.js';
import { MembersImportService } from '../../../src/modules/members/members-import.service.js';
import type { SassRepository } from '../../../src/modules/sass/sass.repository.js';
import { createSassRouter } from '../../../src/modules/sass/sass.routes.js';
import { SassService } from '../../../src/modules/sass/sass.service.js';
import { errorHandler } from '../../../src/presentation/middleware.js';

function makeActor(overrides: Partial<AuthenticatedContext> = {}): AuthenticatedContext {
  return {
    sessionId: 's1',
    accountId: 'a1',
    accountType: 'member',
    fullName: 'Membre Test',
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

describe('Services: Lot 2 rules (SassService, CashService, MembersImportService)', () => {
  it('SassService.getMemberSass checks assertCanReadMemberSass BEFORE querying repository (RM-05 / RM-15)', async () => {
    const repo = {
      findMemberSassDetailData: vi.fn().mockResolvedValue(null),
    } as unknown as SassRepository;
    const service = new SassService(repo);

    await expect(
      service.getMemberSass(makeActor({ memberId: 'm1', permissions: [] }), 'm-other'),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(repo.findMemberSassDetailData).not.toHaveBeenCalled();

    await expect(
      service.getMemberSass(
        makeActor({ memberId: 'm1', permissions: ['finances:manage'] }),
        'm-other-dahira',
      ),
    ).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(repo.findMemberSassDetailData).toHaveBeenCalledTimes(1);
  });

  it('CashService exposes strictly aggregated monthly summary to simple members (Q2) and blocks journal access (RM-04)', async () => {
    const repo = {
      getMonthlySummary: vi.fn().mockResolvedValue({
        monthlyTotalIn: 12000,
        monthlyTotalOut: 4000,
        balance: 8000,
      }),
      listEntries: vi.fn(),
    } as unknown as CashRepository;
    const service = new CashService(repo);

    const summary = await service.getSummary(makeActor({ permissions: [] }), '2026-03');
    expect(summary).toEqual({
      month: '2026-03',
      monthlyTotalIn: 12000,
      monthlyTotalOut: 4000,
      balance: 8000,
    });
    expect(Object.keys(summary).sort()).toEqual([
      'balance',
      'month',
      'monthlyTotalIn',
      'monthlyTotalOut',
    ]);

    await expect(service.listEntries(makeActor({ permissions: [] }), {})).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(repo.listEntries).not.toHaveBeenCalled();
  });

  it('MembersImportService enforces members:manage, writes nothing on preview, and rejects NO_VALID_ROWS with skipped details on confirm', async () => {
    const repo = {
      findExistingPhones: vi.fn().mockResolvedValue(new Set(['771111111'])),
      createMember: vi.fn(),
      createMembersBatch: vi.fn(),
    } as unknown as MembersRepository;
    const service = new MembersImportService(repo);

    await expect(
      service.previewCsv(makeActor({ permissions: ['finances:manage'] }), 'nom_complet,telephone\nA,771234567'),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    const preview = await service.previewCsv(
      makeActor({ permissions: ['members:manage'] }),
      'nom_complet,telephone\nDeja La,771111111\n,772222222',
    );
    expect(preview.summary).toEqual({ totalRows: 2, validCount: 0, errorCount: 2 });
    expect(repo.createMember).not.toHaveBeenCalled();
    expect(repo.createMembersBatch).not.toHaveBeenCalled();

    try {
      await service.confirmCsv(
        makeActor({ permissions: ['members:manage'] }),
        'nom_complet,telephone\nDeja La,771111111\n,772222222',
      );
      expect.fail('Expected NO_VALID_ROWS');
    } catch (e) {
      expect(e).toBeInstanceOf(DomainError);
      const err = e as DomainError;
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('NO_VALID_ROWS');
      expect(err.details?.skipped).toHaveLength(2);
    }
    expect(repo.createMember).not.toHaveBeenCalled();
    expect(repo.createMembersBatch).not.toHaveBeenCalled();
  });

  it('M1: MembersImportService.confirmCsv uses atomic createMembersBatch once, merges skippedPhones, and throws NO_VALID_ROWS if all race-duplicate', async () => {
    const createMembersBatch = vi.fn().mockResolvedValue({
      created: [
        {
          rowNumber: 2,
          member: {
            id: 'm-new-1',
            fullName: 'Aminata Diallo',
            phone: '771234567',
            memberNumber: 'DH-002',
            joinedAt: new Date('2026-01-15T00:00:00.000Z'),
            status: 'active',
            accountType: 'member',
            roles: [],
          },
        },
      ],
      skippedPhones: ['779876543'],
    });
    const repo = {
      findExistingPhones: vi.fn().mockResolvedValue(new Set()),
      createMember: vi.fn(),
      createMembersBatch,
    } as unknown as MembersRepository;
    const service = new MembersImportService(repo);

    const csv = [
      'nom_complet,telephone,date_adhesion',
      'Aminata Diallo,771234567,2026-01-15',
      'Course Doublon,779876543,2026-01-16',
    ].join('\n');

    const result = await service.confirmCsv(
      makeActor({ dahiraId: 'd1', permissions: ['members:manage'] }),
      csv,
    );

    expect(repo.createMember).not.toHaveBeenCalled();
    expect(createMembersBatch).toHaveBeenCalledTimes(1);
    const batchArg = createMembersBatch.mock.calls[0]?.[0];
    expect(batchArg.dahiraId).toBe('d1');
    expect(batchArg.rows).toHaveLength(2);
    expect(batchArg.rows[0].passwordHash).toMatch(/^\$argon2id\$/);

    expect(result.summary).toEqual({ totalRows: 2, createdCount: 1, skippedCount: 1 });
    expect(result.created).toHaveLength(1);
    expect(result.created[0]?.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]).toMatchObject({
      rowNumber: 3,
      fullName: 'Course Doublon',
      phone: '779876543',
      errors: [{ code: 'PHONE_ALREADY_EXISTS', message: expect.any(String) }],
    });

    // If every row becomes skippedPhones during batch lock -> 400 NO_VALID_ROWS
    createMembersBatch.mockResolvedValueOnce({
      created: [],
      skippedPhones: ['771234567', '779876543'],
    });
    await expect(
      service.confirmCsv(makeActor({ dahiraId: 'd1', permissions: ['members:manage'] }), csv),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'NO_VALID_ROWS',
    });
  });

  it('M2: SassService.getOverview status filter strictly aligns with computeSassOverviewMetrics (exempt/up_to_date with arrears never leak into ?status=late)', async () => {
    // Now: 2026-04-05 (before dueDay 10, so 2026-04 unpaid is 'pending' unless sassStatus==='late')
    // Config starts 2026-01, dueDay 10, lateThresholdMonths 2 -> Jan, Feb, Mar are due (3 unpaid due months => sassStatus='late')
    const now = new Date('2026-04-05T12:00:00.000Z');
    const repo = {
      findOverviewData: vi.fn().mockResolvedValue({
        config: {
          dahiraId: 'd1',
          monthlyAmount: 2000,
          dueDay: 10,
          lateThresholdMonths: 2,
          firstConfiguredMonth: '2026-01',
          rates: [{ effectiveFromMonth: '2026-01', monthlyAmount: 2000 }],
        },
        members: [
          {
            id: 'm-exempt-with-arrears',
            fullName: 'Exonere Avec Arrieres',
            memberNumber: 'DH-001',
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
            status: 'active',
          },
          {
            id: 'm-uptodate-with-arrears',
            fullName: 'AJour Sur Mois Avec Arrieres',
            memberNumber: 'DH-002',
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
            status: 'active',
          },
          {
            id: 'm-pending-with-arrears',
            fullName: 'Pending Mais En Retard Global',
            memberNumber: 'DH-003',
            joinedAt: new Date('2026-01-01T00:00:00.000Z'),
            status: 'active',
          },
          {
            id: 'm-clean-pending',
            fullName: 'Nouveau En Attente',
            memberNumber: 'DH-004',
            joinedAt: new Date('2026-04-01T00:00:00.000Z'),
            status: 'active',
          },
        ],
        activeAllocations: [
          // m-uptodate-with-arrears paid 2026-04 directly (e.g. edge case) while Jan/Feb/Mar remain unpaid
          {
            memberId: 'm-uptodate-with-arrears',
            month: '2026-04',
            expectedAmount: 2000,
            allocatedAmount: 2000,
          },
        ],
        exemptions: [
          {
            id: 'ex-1',
            memberId: 'm-exempt-with-arrears',
            month: '2026-04',
            reason: 'Cas social',
          },
        ],
      }),
    } as unknown as SassRepository;

    const service = new SassService(repo);
    const actor = makeActor({ permissions: ['finances:manage'] });

    const lateRes = await service.getOverview(actor, { month: '2026-04', status: 'late' }, now);
    // Only m-pending-with-arrears (pending on current month + sassStatus late) must be counted & returned as late
    expect(lateRes.summary.lateCount).toBe(1);
    expect(lateRes.members.map((m) => m.memberId)).toEqual(['m-pending-with-arrears']);
    expect(lateRes.members.length).toBe(lateRes.summary.lateCount);

    const exemptRes = await service.getOverview(actor, { month: '2026-04', status: 'exempt' }, now);
    expect(exemptRes.summary.exemptCount).toBe(1);
    expect(exemptRes.members.map((m) => m.memberId)).toEqual(['m-exempt-with-arrears']);
    expect(exemptRes.members[0]?.sassStatus).toBe('late');

    const upToDateRes = await service.getOverview(
      actor,
      { month: '2026-04', status: 'up_to_date' },
      now,
    );
    expect(upToDateRes.summary.upToDateCount).toBe(1);
    expect(upToDateRes.members.map((m) => m.memberId)).toEqual(['m-uptodate-with-arrears']);

    const pendingRes = await service.getOverview(
      actor,
      { month: '2026-04', status: 'pending' },
      now,
    );
    expect(pendingRes.summary.pendingCount).toBe(1);
    expect(pendingRes.members.map((m) => m.memberId)).toEqual(['m-clean-pending']);
  });

  it('S2: Sass and Cash routers enforce Cache-Control: no-store on all responses', async () => {
    const authService = {
      resolveSession: vi.fn().mockResolvedValue(
        makeActor({ permissions: ['finances:manage'] }),
      ),
    } as unknown as AuthService;
    const sassService = {
      getConfig: vi.fn().mockResolvedValue(null),
    } as unknown as SassService;
    const cashService = {
      getSummary: vi.fn().mockResolvedValue({
        month: '2026-04',
        monthlyTotalIn: 0,
        monthlyTotalOut: 0,
        balance: 0,
      }),
    } as unknown as CashService;

    const app = express();
    app.use('/api/v1/sass', createSassRouter(authService, sassService));
    app.use('/api/v1/cash', createCashRouter(authService, cashService));
    app.use(errorHandler);

    const sassRes = await request(app).get('/api/v1/sass/config');
    expect(sassRes.status).toBe(200);
    expect(sassRes.headers['cache-control']).toBe('no-store');

    const cashRes = await request(app).get('/api/v1/cash/summary');
    expect(cashRes.status).toBe(200);
    expect(cashRes.headers['cache-control']).toBe('no-store');
  });
});
