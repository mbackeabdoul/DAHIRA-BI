import { describe, expect, it } from 'vitest';
import {
  assertAccountCanAccessDahiraRoute,
  assertCanDisableMember,
  assertCanResetMemberPassword,
  assertCanManageRoles,
  assertCanReadMember,
  assertCanReadMemberSass,
  assertCanUpdateMember,
  assertSuperAdminAccess,
  DomainError,
  type ErrorCode,
} from '../../../src/domain/access-control.js';

describe('Domain: Access control, error codes and invariants (RM-01..RM-18)', () => {
  it('allows an active dahira member with password changed to access dahira routes', () => {
    expect(() =>
      assertAccountCanAccessDahiraRoute({
        accountType: 'member',
        isActive: true,
        mustChangePassword: false,
        dahiraStatus: 'active',
      }),
    ).not.toThrow();
  });

  it('rejects super_admin on dahira business routes with 403 FORBIDDEN (RM-18)', () => {
    expect(() =>
      assertAccountCanAccessDahiraRoute({
        accountType: 'super_admin',
        isActive: true,
        mustChangePassword: false,
        dahiraStatus: null,
      }),
    ).toThrowError(DomainError);

    try {
      assertAccountCanAccessDahiraRoute({
        accountType: 'super_admin',
        isActive: true,
        mustChangePassword: false,
        dahiraStatus: null,
      });
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    }
  });

  it('rejects suspended dahira with 403 DAHIRA_SUSPENDED (RM-16)', () => {
    try {
      assertAccountCanAccessDahiraRoute({
        accountType: 'dieuwrigne',
        isActive: true,
        mustChangePassword: false,
        dahiraStatus: 'suspended',
      });
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('DAHIRA_SUSPENDED');
    }
  });

  it('rejects account with mustChangePassword=true with 403 PASSWORD_CHANGE_REQUIRED (RM-03)', () => {
    try {
      assertAccountCanAccessDahiraRoute({
        accountType: 'member',
        isActive: true,
        mustChangePassword: true,
        dahiraStatus: 'active',
      });
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }
  });

  it('rejects disabling the Dieuwrigne with 409 CANNOT_DISABLE_DIEUWRIGNE', () => {
    try {
      assertCanDisableMember('dieuwrigne', 'disabled');
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('CANNOT_DISABLE_DIEUWRIGNE');
    }
    expect(() => assertCanDisableMember('member', 'disabled')).not.toThrow();
    expect(() => assertCanDisableMember('member', 'active')).not.toThrow();
  });

  it('allows only Dieuwrigne to reset member password and manage roles (RM-14)', () => {
    expect(() => assertCanResetMemberPassword('dieuwrigne')).not.toThrow();
    expect(() => assertCanResetMemberPassword('member')).toThrowError(DomainError);
    expect(() => assertCanManageRoles('dieuwrigne')).not.toThrow();
    expect(() => assertCanManageRoles('member')).toThrowError(DomainError);
  });

  it('enforces RM-05 for reading own vs other member profile', () => {
    expect(() => assertCanReadMember('m1', 'm1', [])).not.toThrow();
    expect(() => assertCanReadMember('m1', 'm2', ['members:manage'])).not.toThrow();
    expect(() => assertCanReadMember('m1', 'm2', [])).toThrowError(DomainError);
  });

  it('protects Dieuwrigne profile from modification by delegates (RM-04)', () => {
    expect(() => assertCanUpdateMember('dieuwrigne', 'dieuwrigne')).not.toThrow();
    expect(() => assertCanUpdateMember('dieuwrigne', 'member')).not.toThrow();
    expect(() => assertCanUpdateMember('member', 'member')).not.toThrow();

    try {
      assertCanUpdateMember('member', 'dieuwrigne');
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    }
  });

  it('enforces super admin access and mandatory password change (RM-17)', () => {
    expect(() =>
      assertSuperAdminAccess({ accountType: 'super_admin', mustChangePassword: false }),
    ).not.toThrow();

    try {
      assertSuperAdminAccess({ accountType: 'super_admin', mustChangePassword: true });
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('PASSWORD_CHANGE_REQUIRED');
    }

    try {
      assertSuperAdminAccess({ accountType: 'dieuwrigne', mustChangePassword: false });
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    }
  });

  it('enforces RM-05 for reading own vs other member Sass history (assertCanReadMemberSass)', () => {
    expect(() => assertCanReadMemberSass('m1', 'm1', [])).not.toThrow();
    expect(() => assertCanReadMemberSass('m1', 'm2', ['finances:manage'])).not.toThrow();
    expect(() => assertCanReadMemberSass('m1', 'm2', ['members:manage'])).toThrowError(DomainError);

    try {
      assertCanReadMemberSass('m1', 'm2', []);
      expect.fail('Expected DomainError');
    } catch (e) {
      const err = e as DomainError;
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    }

    const lot2Codes: ErrorCode[] = [
      'METHOD_NOT_ALLOWED',
      'RECEIPT_REFERENCE_ALREADY_EXISTS',
      'INSUFFICIENT_BALANCE',
      'ALREADY_CANCELLED',
      'CANNOT_CANCEL_REVERSAL',
      'EXEMPTION_ALREADY_EXISTS',
      'MONTH_ALREADY_PAID',
      'MEMBER_DISABLED',
      'SASS_NOT_CONFIGURED',
      'INVALID_CSV',
      'NO_VALID_ROWS',
    ];
    expect(lot2Codes).toHaveLength(11);
  });
});
