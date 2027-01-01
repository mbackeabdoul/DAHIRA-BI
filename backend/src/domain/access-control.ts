import type { AccountRoleType, PermissionId } from './permissions.js';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'DAHIRA_SUSPENDED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'PHONE_ALREADY_EXISTS'
  | 'ROLE_NAME_ALREADY_EXISTS'
  | 'CANNOT_DISABLE_DIEUWRIGNE'
  | 'RECEIPT_REFERENCE_ALREADY_EXISTS'
  | 'INSUFFICIENT_BALANCE'
  | 'ALREADY_CANCELLED'
  | 'CANNOT_CANCEL_REVERSAL'
  | 'EXEMPTION_ALREADY_EXISTS'
  | 'MONTH_ALREADY_PAID'
  | 'MEMBER_DISABLED'
  | 'SASS_NOT_CONFIGURED'
  | 'INVALID_CSV'
  | 'NO_VALID_ROWS'
  | 'COLLECTION_CLOSED'
  | 'COLLECTION_ALREADY_CLOSED'
  | 'MEMBER_NOT_IN_COLLECTION'
  | 'CAMPAIGN_CLOSED'
  | 'CAMPAIGN_ALREADY_CLOSED'
  | 'ALREADY_CONFIRMED'
  | 'EVENT_CANCELLED'
  | 'EVENT_ALREADY_CANCELLED'
  | 'INVALID_IMAGE'
  | 'IMAGE_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export class DomainError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly retryAfterSeconds?: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    retryAfterSeconds?: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
  }
}

export interface DahiraAccessContext {
  accountType: AccountRoleType;
  isActive: boolean;
  mustChangePassword: boolean;
  dahiraStatus: 'active' | 'suspended' | null;
}

export function assertAccountCanAccessDahiraRoute(
  ctx: DahiraAccessContext,
  options: { allowWhenPasswordChangeRequired?: boolean } = {},
): void {
  if (!ctx.isActive) {
    throw new DomainError(401, 'UNAUTHORIZED', 'Compte désactivé ou session invalide.');
  }
  if (ctx.accountType === 'super_admin') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Accès refusé aux routes métier des dahiras.',
    );
  }
  if (ctx.dahiraStatus === 'suspended') {
    throw new DomainError(
      403,
      'DAHIRA_SUSPENDED',
      'Cette dahira est suspendue. Contactez l’administrateur de la plateforme.',
    );
  }
  if (ctx.mustChangePassword && !options.allowWhenPasswordChangeRequired) {
    throw new DomainError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Vous devez changer votre mot de passe avant d’accéder à votre espace.',
    );
  }
}

export function assertSuperAdminAccess(
  ctx: { accountType: AccountRoleType; mustChangePassword: boolean },
  options: { allowWhenPasswordChangeRequired?: boolean } = {},
): void {
  if (ctx.accountType !== 'super_admin') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Accès réservé au super administrateur.',
    );
  }
  if (ctx.mustChangePassword && !options.allowWhenPasswordChangeRequired) {
    throw new DomainError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Le super administrateur doit changer son mot de passe initial avant toute action.',
    );
  }
}

export function assertHasPermission(
  effectivePermissions: readonly PermissionId[],
  required: PermissionId,
): void {
  if (!effectivePermissions.includes(required)) {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Vous n’avez pas la permission d’effectuer cette action.',
    );
  }
}

export function assertCanReadMember(
  actorMemberId: string | null,
  targetMemberId: string,
  effectivePermissions: readonly PermissionId[],
): void {
  if (actorMemberId && actorMemberId === targetMemberId) {
    return;
  }
  if (effectivePermissions.includes('members:manage')) {
    return;
  }
  throw new DomainError(
    403,
    'FORBIDDEN',
    'Vous ne pouvez consulter que votre propre fiche.',
  );
}

export function assertCanReadMemberSass(
  actorMemberId: string | null,
  targetMemberId: string,
  effectivePermissions: readonly PermissionId[],
): void {
  if (actorMemberId && actorMemberId === targetMemberId) {
    return;
  }
  if (effectivePermissions.includes('finances:manage')) {
    return;
  }
  throw new DomainError(
    403,
    'FORBIDDEN',
    'Vous ne pouvez consulter que votre propre situation Sass.',
  );
}

export function assertCanReadMemberCard(
  actorMemberId: string | null,
  targetMemberId: string,
  effectivePermissions: readonly PermissionId[],
): void {
  if (actorMemberId && actorMemberId === targetMemberId) {
    return;
  }
  if (effectivePermissions.includes('members:manage')) {
    return;
  }
  throw new DomainError(
    403,
    'FORBIDDEN',
    'Vous ne pouvez consulter que votre propre carte de membre.',
  );
}

export function assertCanUpdateMember(
  actorAccountType: AccountRoleType,
  targetAccountType: AccountRoleType,
): void {
  if (targetAccountType === 'dieuwrigne' && actorAccountType !== 'dieuwrigne') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Seul le Dieuwrigne peut modifier sa propre fiche.',
    );
  }
}

export function assertCanDisableMember(
  targetAccountType: AccountRoleType,
  requestedStatus: 'active' | 'disabled',
): void {
  if (targetAccountType === 'dieuwrigne' && requestedStatus === 'disabled') {
    throw new DomainError(
      409,
      'CANNOT_DISABLE_DIEUWRIGNE',
      'Le compte du Dieuwrigne ne peut pas être désactivé.',
    );
  }
}

export function assertCanResetMemberPassword(actorAccountType: AccountRoleType): void {
  if (actorAccountType !== 'dieuwrigne') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Seul le Dieuwrigne peut réinitialiser le mot de passe d’un membre.',
    );
  }
}

export function assertCanManageRoles(actorAccountType: AccountRoleType): void {
  if (actorAccountType !== 'dieuwrigne') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Seul le Dieuwrigne peut gérer les rôles.',
    );
  }
}

export function assertIsDieuwrigne(actorAccountType: AccountRoleType): void {
  if (actorAccountType !== 'dieuwrigne') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Cette action est réservée exclusivement au Dieuwrigne.',
    );
  }
}

export function assertCanAccessDashboard(
  accountType: AccountRoleType,
  effectivePermissions: readonly PermissionId[],
): void {
  if (accountType === 'super_admin') {
    throw new DomainError(
      403,
      'FORBIDDEN',
      'Accès refusé au tableau de bord de la dahira.',
    );
  }
  if (accountType === 'dieuwrigne' || effectivePermissions.length > 0) {
    return;
  }
  throw new DomainError(
    403,
    'FORBIDDEN',
    'Accès au tableau de bord réservé aux responsables de la dahira.',
  );
}
