import { assertCanManageRoles, DomainError } from '../../domain/access-control.js';
import { FIXED_PERMISSIONS, validateCustomRolePermissions } from '../../domain/permissions.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { RoleDto, RolesRepository } from './roles.repository.js';

export type { RoleDto };

export class RolesService {
  constructor(private readonly repo: RolesRepository) {}

  async listRoles(actor: AuthenticatedContext): Promise<RoleDto[]> {
    assertCanManageRoles(actor.accountType);
    return this.repo.findManyByDahira(actor.dahiraId!);
  }

  listFixedPermissions(actor: AuthenticatedContext) {
    assertCanManageRoles(actor.accountType);
    return FIXED_PERMISSIONS.map((p) => ({ id: p.id, label: p.label }));
  }

  async createCustomRole(
    actor: AuthenticatedContext,
    input: { name: string; permissions: string[] },
  ): Promise<RoleDto> {
    assertCanManageRoles(actor.accountType);

    const name = input.name.trim();
    if (!name) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le nom du rôle est obligatoire.');
    }

    const permCheck = validateCustomRolePermissions(input.permissions);
    if (!permCheck.valid) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Les permissions doivent provenir exclusivement du catalogue fixe autorisé.',
      );
    }

    return this.repo.createCustomRole(actor.dahiraId!, name, permCheck.permissions);
  }

  async assignRole(actor: AuthenticatedContext, roleId: string, memberId: string): Promise<void> {
    assertCanManageRoles(actor.accountType);
    const exists = await this.repo.existsRoleAndMemberInDahira(actor.dahiraId!, roleId, memberId);
    if (!exists) {
      throw new DomainError(404, 'NOT_FOUND', 'Rôle ou membre introuvable.');
    }
    await this.repo.assignRole(roleId, memberId, actor.accountId);
  }

  async removeRole(actor: AuthenticatedContext, roleId: string, memberId: string): Promise<void> {
    assertCanManageRoles(actor.accountType);
    const exists = await this.repo.existsRoleAndMemberInDahira(actor.dahiraId!, roleId, memberId);
    if (!exists) {
      throw new DomainError(404, 'NOT_FOUND', 'Rôle ou membre introuvable.');
    }
    await this.repo.removeRole(roleId, memberId);
  }
}
