import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import type { AuthenticatedContext } from '../../../src/modules/auth/auth.repository.js';
import type { CashRepository } from '../../../src/modules/cash/cash.repository.js';
import { CashService } from '../../../src/modules/cash/cash.service.js';
import type { MembersRepository } from '../../../src/modules/members/members.repository.js';
import { MembersImportService } from '../../../src/modules/members/members-import.service.js';
import type { SassRepository } from '../../../src/modules/sass/sass.repository.js';
import { SassService } from '../../../src/modules/sass/sass.service.js';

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
  });
});
