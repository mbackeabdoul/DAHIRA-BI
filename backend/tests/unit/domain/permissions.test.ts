import { describe, expect, it } from 'vitest';
import {
  FIXED_PERMISSIONS,
  FIXED_PERMISSION_IDS,
  SYSTEM_ROLE_DEFINITIONS,
  validateCustomRolePermissions,
  computeEffectivePermissions,
} from '../../../src/domain/permissions.js';

describe('Domain: Permissions catalog and roles (RM-04, RM-14)', () => {
  it('defines exactly 4 fixed functional permissions in Lot 1', () => {
    expect(FIXED_PERMISSION_IDS).toEqual([
      'members:manage',
      'finances:manage',
      'events:manage',
      'lessons:manage',
    ]);
    expect(FIXED_PERMISSIONS).toHaveLength(4);
  });

  it('maps system roles according to the cahier matrix', () => {
    const byCode = Object.fromEntries(SYSTEM_ROLE_DEFINITIONS.map((r) => [r.code, r.permissions]));
    expect(byCode.adjoint).toEqual([
      'members:manage',
      'finances:manage',
      'events:manage',
      'lessons:manage',
    ]);
    expect(byCode.tresorier).toEqual(['finances:manage']);
    expect(byCode.secretaire).toEqual(['members:manage', 'events:manage']);
    expect(byCode.responsable_culturel).toEqual(['lessons:manage']);
    expect(byCode.membre).toEqual([]);
  });

  it('accepts valid custom role permissions chosen from the fixed catalog', () => {
    const result = validateCustomRolePermissions(['members:manage', 'events:manage']);
    expect(result.valid).toBe(true);
    expect(result.permissions).toEqual(['members:manage', 'events:manage']);
  });

  it('rejects empty permissions or reserved/unknown permissions in a custom role', () => {
    expect(validateCustomRolePermissions([]).valid).toBe(false);
    expect(validateCustomRolePermissions(['roles:manage']).valid).toBe(false);
    expect(validateCustomRolePermissions(['settings:manage']).valid).toBe(false);
    expect(validateCustomRolePermissions(['backups:manage']).valid).toBe(false);
    expect(validateCustomRolePermissions(['members:password-reset']).valid).toBe(false);
    expect(validateCustomRolePermissions(['members:manage', 'unknown:perm']).valid).toBe(false);
  });

  it('grants all 4 functional permissions to Dieuwrigne and unions multiple assigned roles for members', () => {
    expect(computeEffectivePermissions('dieuwrigne', [])).toEqual(FIXED_PERMISSION_IDS);
    expect(computeEffectivePermissions('super_admin', [])).toEqual([]);
    expect(
      computeEffectivePermissions('member', [
        ['finances:manage'],
        ['members:manage', 'events:manage'],
      ]),
    ).toEqual(['finances:manage', 'members:manage', 'events:manage']);
  });
});
