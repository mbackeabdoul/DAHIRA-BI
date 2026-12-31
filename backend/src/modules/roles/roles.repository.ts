import type { PermissionId } from '../../domain/permissions.js';

export interface RoleDto {
  id: string;
  code: string | null;
  name: string;
  isSystem: boolean;
  permissions: PermissionId[];
}

export interface RolesRepository {
  findManyByDahira(dahiraId: string): Promise<RoleDto[]>;
  createCustomRole(dahiraId: string, name: string, permissions: PermissionId[]): Promise<RoleDto>;
  existsRoleAndMemberInDahira(dahiraId: string, roleId: string, memberId: string): Promise<boolean>;
  assignRole(roleId: string, memberId: string, assignedByAccountId: string): Promise<void>;
  removeRole(roleId: string, memberId: string): Promise<void>;
}
