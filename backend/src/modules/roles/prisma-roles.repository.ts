import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import type { PermissionId } from '../../domain/permissions.js';
import { isPrismaUniqueError } from '../auth/prisma-auth.repository.js';
import type { RoleDto, RolesRepository } from './roles.repository.js';

export class PrismaRolesRepository implements RolesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByDahira(dahiraId: string): Promise<RoleDto[]> {
    const roles = await this.prisma.role.findMany({
      where: { dahiraId },
      include: { permissions: true },
      orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
    });
    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      isSystem: r.isSystem,
      permissions: r.permissions.map((p) => p.permissionId as PermissionId),
    }));
  }

  async createCustomRole(
    dahiraId: string,
    name: string,
    permissions: PermissionId[],
  ): Promise<RoleDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const role = await tx.role.create({
          data: { dahiraId, name, isSystem: false },
        });
        await tx.rolePermission.createMany({
          data: permissions.map((permissionId) => ({ roleId: role.id, permissionId })),
        });
        return role;
      });
      return {
        id: created.id,
        code: created.code,
        name: created.name,
        isSystem: created.isSystem,
        permissions,
      };
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new DomainError(
          409,
          'ROLE_NAME_ALREADY_EXISTS',
          'Un rôle portant ce nom existe déjà dans votre dahira.',
        );
      }
      throw error;
    }
  }

  async existsRoleAndMemberInDahira(
    dahiraId: string,
    roleId: string,
    memberId: string,
  ): Promise<boolean> {
    const [role, member] = await Promise.all([
      this.prisma.role.findFirst({ where: { id: roleId, dahiraId }, select: { id: true } }),
      this.prisma.member.findFirst({ where: { id: memberId, dahiraId }, select: { id: true } }),
    ]);
    return role !== null && member !== null;
  }

  async assignRole(roleId: string, memberId: string, assignedByAccountId: string): Promise<void> {
    await this.prisma.roleAssignment.upsert({
      where: { roleId_memberId: { roleId, memberId } },
      update: {},
      create: { roleId, memberId, assignedByAccountId },
    });
  }

  async removeRole(roleId: string, memberId: string): Promise<void> {
    await this.prisma.roleAssignment.deleteMany({ where: { roleId, memberId } });
  }
}
