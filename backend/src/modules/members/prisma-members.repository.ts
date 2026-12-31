import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type {
  MemberDto,
  MembersRepository,
  MemberTargetRecord,
} from './members.repository.js';

const MEMBER_INCLUDE = {
  account: { select: { fullName: true, phone: true, accountType: true } },
  roleAssignments: {
    include: { role: { select: { id: true, name: true, isSystem: true } } },
  },
} as const;

function mapMember(m: {
  id: string;
  memberNumber: string;
  joinedAt: Date;
  status: 'active' | 'disabled';
  account: { fullName: string; phone: string; accountType: string };
  roleAssignments: Array<{ role: { id: string; name: string; isSystem: boolean } }>;
}): MemberDto {
  return {
    id: m.id,
    fullName: m.account.fullName,
    phone: m.account.phone,
    memberNumber: m.memberNumber,
    joinedAt: m.joinedAt,
    status: m.status,
    accountType: m.account.accountType === 'dieuwrigne' ? 'dieuwrigne' : 'member',
    roles: m.roleAssignments.map((ra) => ({
      id: ra.role.id,
      name: ra.role.name,
      isSystem: ra.role.isSystem,
    })),
  };
}

export class PrismaMembersRepository implements MembersRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findManyByDahira(
    dahiraId: string,
    filters: { search?: string; normalizedSearch?: string; status?: 'active' | 'disabled' },
  ): Promise<MemberDto[]> {
    const members = await this.prisma.member.findMany({
      where: {
        dahiraId,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? {
              OR: [
                { memberNumber: { contains: filters.search, mode: 'insensitive' } },
                { account: { fullName: { contains: filters.search, mode: 'insensitive' } } },
                { account: { phone: { contains: filters.normalizedSearch || filters.search } } },
              ],
            }
          : {}),
      },
      include: MEMBER_INCLUDE,
      orderBy: [{ createdAt: 'asc' }],
    });
    return members.map(mapMember);
  }

  async findByAccountAndDahira(accountId: string, dahiraId: string): Promise<MemberDto | null> {
    const row = await this.prisma.member.findFirst({
      where: { accountId, dahiraId },
      include: MEMBER_INCLUDE,
    });
    return row ? mapMember(row) : null;
  }

  async findByIdAndDahira(memberId: string, dahiraId: string): Promise<MemberDto | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      include: MEMBER_INCLUDE,
    });
    return row ? mapMember(row) : null;
  }

  async findTargetByIdAndDahira(
    memberId: string,
    dahiraId: string,
  ): Promise<MemberTargetRecord | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      include: { account: { select: { id: true, phone: true, accountType: true } } },
    });
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.account.id,
      phone: row.account.phone,
      accountType: row.account.accountType === 'dieuwrigne' ? 'dieuwrigne' : 'member',
    };
  }

  async existsAccountByPhone(phone: string): Promise<boolean> {
    const row = await this.prisma.account.findUnique({ where: { phone }, select: { id: true } });
    return row !== null;
  }

  async findExistingPhones(phones: readonly string[]): Promise<Set<string>> {
    if (phones.length === 0) return new Set();
    const rows = await this.prisma.account.findMany({
      where: { phone: { in: [...phones] } },
      select: { phone: true },
    });
    return new Set(rows.map((r) => r.phone));
  }

  async createMember(input: {
    dahiraId: string;
    fullName: string;
    phone: string;
    passwordHash: string;
    joinedAt: Date;
  }): Promise<MemberDto> {
    const maxAttempts = 5;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const created = await this.prisma.$transaction(async (tx) => {
          const existingNumbers = await tx.member.findMany({
            where: { dahiraId: input.dahiraId },
            select: { memberNumber: true },
          });
          let maxNum = 0;
          for (const row of existingNumbers) {
            const match = /^DH-(\d+)$/.exec(row.memberNumber);
            if (match) {
              const n = Number.parseInt(match[1]!, 10);
              if (n > maxNum) maxNum = n;
            }
          }
          const nextNumber = `DH-${String(maxNum + 1).padStart(3, '0')}`;

          const account = await tx.account.create({
            data: {
              dahiraId: input.dahiraId,
              accountType: 'member',
              fullName: input.fullName,
              phone: input.phone,
              passwordHash: input.passwordHash,
              mustChangePassword: true,
              isActive: true,
            },
          });

          return tx.member.create({
            data: {
              dahiraId: input.dahiraId,
              accountId: account.id,
              memberNumber: nextNumber,
              joinedAt: input.joinedAt,
              status: 'active',
            },
            include: MEMBER_INCLUDE,
          });
        });

        return mapMember(created);
      } catch (error) {
        if (isPrismaUniqueTarget(error, 'phone')) {
          throw new DomainError(
            409,
            'PHONE_ALREADY_EXISTS',
            'Ce numéro de téléphone est déjà associé à un compte.',
          );
        }
        if (
          attempt < maxAttempts &&
          isPrismaUniqueTarget(error, 'member_number', 'memberNumber')
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new DomainError(500, 'INTERNAL_ERROR', 'Impossible de générer un numéro de membre unique.');
  }

  async updateMember(input: {
    memberId: string;
    accountId: string;
    fullName?: string;
    phone?: string;
    joinedAt?: Date;
  }): Promise<MemberDto> {
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        if (input.fullName !== undefined || input.phone !== undefined) {
          await tx.account.update({
            where: { id: input.accountId },
            data: {
              ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
              ...(input.phone !== undefined ? { phone: input.phone } : {}),
            },
          });
        }
        return tx.member.update({
          where: { id: input.memberId },
          data: { ...(input.joinedAt ? { joinedAt: input.joinedAt } : {}) },
          include: MEMBER_INCLUDE,
        });
      });
      return mapMember(updated);
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'phone')) {
        throw new DomainError(409, 'PHONE_ALREADY_EXISTS', 'Ce numéro de téléphone est déjà associé à un compte.');
      }
      throw error;
    }
  }

  async updateMemberStatus(input: {
    memberId: string;
    accountId: string;
    status: 'active' | 'disabled';
  }): Promise<MemberDto> {
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: input.accountId },
        data: { isActive: input.status === 'active' },
      });
      if (input.status === 'disabled') {
        await tx.session.updateMany({
          where: { accountId: input.accountId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return tx.member.update({
        where: { id: input.memberId },
        data: { status: input.status },
        include: MEMBER_INCLUDE,
      });
    });
    return mapMember(updated);
  }

  async resetMemberPasswordAndRevokeSessions(accountId: string, passwordHash: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: accountId },
        data: { passwordHash, mustChangePassword: true },
      }),
      this.prisma.session.updateMany({
        where: { accountId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }
}
