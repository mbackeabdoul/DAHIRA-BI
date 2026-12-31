import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../../src/domain/access-control.js';
import { hashPassword } from '../../../src/infrastructure/security.js';
import type { AuthenticatedContext, AuthRepository } from '../../../src/modules/auth/auth.repository.js';
import { AuthService } from '../../../src/modules/auth/auth.service.js';
import type { MembersRepository } from '../../../src/modules/members/members.repository.js';
import { MembersService } from '../../../src/modules/members/members.service.js';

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

describe('Services: Security & Business Rules (RM-03, RM-04, RM-05)', () => {
  it('AuthService.changePassword checks current password (401) BEFORE newPassword policy (400)', async () => {
    const hashed = await hashPassword('CurrentPass2026!');
    const repo = {
      findPasswordHashByAccountId: vi.fn().mockResolvedValue(hashed),
      updatePassword: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuthRepository;
    const service = new AuthService(repo, {
      port: 3001,
      nodeEnv: 'test',
      frontendOrigin: 'http://localhost:5173',
      cookieSecure: false,
      cookieSameSite: 'lax',
      sessionTtlMs: 3600_000,
    });

    await expect(
      service.changePassword(makeActor(), {
        currentPassword: 'WrongCurrentPassword!',
        newPassword: '123', // also weak -> must still return 401 first!
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
    expect(repo.updatePassword).not.toHaveBeenCalled();
  });

  it('AuthService.changePassword rejects reusing the same password with 400 VALIDATION_ERROR (RM-03 / US-14 / super_admin)', async () => {
    const hashed = await hashPassword('SamePassword2026!');
    const repo = {
      findPasswordHashByAccountId: vi.fn().mockResolvedValue(hashed),
      updatePassword: vi.fn().mockResolvedValue(undefined),
    } as unknown as AuthRepository;
    const service = new AuthService(repo, {
      port: 3001,
      nodeEnv: 'test',
      frontendOrigin: 'http://localhost:5173',
      cookieSecure: false,
      cookieSameSite: 'lax',
      sessionTtlMs: 3600_000,
    });

    // Member mandatory change
    await expect(
      service.changePassword(makeActor({ mustChangePassword: true }), {
        currentPassword: 'SamePassword2026!',
        newPassword: 'SamePassword2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });

    // Super admin
    await expect(
      service.changePassword(
        makeActor({ accountType: 'super_admin', dahiraId: null, dahiraStatus: null }),
        {
          currentPassword: 'SamePassword2026!',
          newPassword: 'SamePassword2026!',
        },
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });

    // Valid distinct password succeeds
    await expect(
      service.changePassword(makeActor(), {
        currentPassword: 'SamePassword2026!',
        newPassword: 'BrandNewPass2026!',
      }),
    ).resolves.toBeUndefined();
    expect(repo.updatePassword).toHaveBeenCalledTimes(1);
  });

  it('MembersService.getById checks assertCanReadMember BEFORE querying repository (403 for simple member)', async () => {
    const repo = {
      findByIdAndDahira: vi.fn().mockResolvedValue(null),
    } as unknown as MembersRepository;
    const service = new MembersService(repo);

    await expect(
      service.getById(makeActor({ memberId: 'm1', permissions: [] }), 'm-other-dahira'),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(repo.findByIdAndDahira).not.toHaveBeenCalled();

    // User with members:manage still gets 404 when member is not in their dahira
    await expect(
      service.getById(makeActor({ memberId: 'm1', permissions: ['members:manage'] }), 'm-other-dahira'),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    expect(repo.findByIdAndDahira).toHaveBeenCalledTimes(1);
  });

  it('MembersService.updateMember forbids a delegate from updating the Dieuwrigne profile (403 FORBIDDEN)', async () => {
    const repo = {
      findTargetByIdAndDahira: vi.fn().mockResolvedValue({
        id: 'm-chef',
        accountId: 'a-chef',
        phone: '770000001',
        accountType: 'dieuwrigne',
      }),
      updateMember: vi.fn(),
    } as unknown as MembersRepository;
    const service = new MembersService(repo);

    await expect(
      service.updateMember(
        makeActor({ accountType: 'member', permissions: ['members:manage'] }),
        'm-chef',
        { fullName: 'Hacked Chef' },
      ),
    ).rejects.toBeInstanceOf(DomainError);

    await expect(
      service.updateMember(
        makeActor({ accountType: 'member', permissions: ['members:manage'] }),
        'm-chef',
        { fullName: 'Hacked Chef' },
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    expect(repo.updateMember).not.toHaveBeenCalled();
  });
});
