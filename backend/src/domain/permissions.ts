export const FIXED_PERMISSIONS = [
  { id: 'members:manage', label: 'Membres — Gérer les membres' },
  { id: 'finances:manage', label: 'Finances — Gérer les cotisations, Sass, Diayante et la caisse' },
  { id: 'events:manage', label: 'Événements — Gérer les événements et présences' },
  { id: 'lessons:manage', label: 'Leçons — Gérer les leçons' },
] as const;

export type PermissionId = (typeof FIXED_PERMISSIONS)[number]['id'];

export const FIXED_PERMISSION_IDS: PermissionId[] = FIXED_PERMISSIONS.map((p) => p.id);

const FIXED_PERMISSION_SET = new Set<string>(FIXED_PERMISSION_IDS);

export interface SystemRoleDefinition {
  code: string;
  name: string;
  permissions: PermissionId[];
}

export const SYSTEM_ROLE_DEFINITIONS: readonly SystemRoleDefinition[] = [
  {
    code: 'adjoint',
    name: 'Adjoint',
    permissions: ['members:manage', 'finances:manage', 'events:manage', 'lessons:manage'],
  },
  {
    code: 'tresorier',
    name: 'Trésorier',
    permissions: ['finances:manage'],
  },
  {
    code: 'secretaire',
    name: 'Secrétaire',
    permissions: ['members:manage', 'events:manage'],
  },
  {
    code: 'responsable_culturel',
    name: 'Responsable culturel',
    permissions: ['lessons:manage'],
  },
  {
    code: 'membre',
    name: 'Membre',
    permissions: [],
  },
] as const;

export function validateCustomRolePermissions(input: string[]): {
  valid: boolean;
  permissions: PermissionId[];
} {
  if (!Array.isArray(input) || input.length === 0) {
    return { valid: false, permissions: [] };
  }
  const unique = Array.from(new Set(input));
  for (const perm of unique) {
    if (!FIXED_PERMISSION_SET.has(perm)) {
      return { valid: false, permissions: [] };
    }
  }
  return { valid: true, permissions: unique as PermissionId[] };
}

export type AccountRoleType = 'dieuwrigne' | 'member' | 'super_admin';

export function computeEffectivePermissions(
  accountType: AccountRoleType,
  rolePermissionLists: readonly (readonly PermissionId[])[],
): PermissionId[] {
  if (accountType === 'dieuwrigne') {
    return [...FIXED_PERMISSION_IDS];
  }
  if (accountType === 'super_admin') {
    return [];
  }
  const set = new Set<PermissionId>();
  for (const list of rolePermissionLists) {
    for (const perm of list) {
      if (FIXED_PERMISSION_SET.has(perm)) {
        set.add(perm);
      }
    }
  }
  return Array.from(set);
}
