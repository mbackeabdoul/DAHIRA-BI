import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type {
  CreateMemberBatchRowInput,
  CreateMembersBatchResult,
  MemberDto,
  MembersRepository,
  MemberTargetRecord,
} from './members.repository.js';

// Explicit select: NEVER loads photoBytes or photoMimeType in member queries
const MEMBER_SELECT = {
  id: true,
  memberNumber: true,
  joinedAt: true,
  status: true,
  photoUpdatedAt: true,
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
  photoUpdatedAt: Date | null;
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
    hasPhoto: m.photoUpdatedAt !== null,
    photoUpdatedAt: m.photoUpdatedAt ? m.photoUpdatedAt.toISOString() : null,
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
      select: MEMBER_SELECT,
      orderBy: [{ createdAt: 'asc' }],
    });
    return members.map(mapMember);
  }

  async findByAccountAndDahira(accountId: string, dahiraId: string): Promise<MemberDto | null> {
    const row = await this.prisma.member.findFirst({
      where: { accountId, dahiraId },
      select: MEMBER_SELECT,
    });
    return row ? mapMember(row) : null;
  }

  async findByIdAndDahira(memberId: string, dahiraId: string): Promise<MemberDto | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      select: MEMBER_SELECT,
    });
    return row ? mapMember(row) : null;
  }

  async findTargetByIdAndDahira(
    memberId: string,
    dahiraId: string,
  ): Promise<MemberTargetRecord | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      select: {
        id: true,
        account: { select: { id: true, phone: true, accountType: true } },
      },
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
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('members'), hashtext(${input.dahiraId}))`;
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
            select: MEMBER_SELECT,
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

  async createMembersBatch(input: {
    dahiraId: string;
    rows: CreateMemberBatchRowInput[];
  }): Promise<CreateMembersBatchResult> {
    if (input.rows.length === 0) {
      return { created: [], skippedPhones: [] };
    }

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('members'), hashtext(${input.dahiraId}))`;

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

            const candidatePhones = Array.from(new Set(input.rows.map((r) => r.phone)));
            const existingAccounts = await tx.account.findMany({
              where: { phone: { in: candidatePhones } },
              select: { phone: true },
            });
            const existingPhonesSet = new Set(existingAccounts.map((a) => a.phone));
            const seenInBatch = new Set<string>();
            const skippedPhones: string[] = [];
            const created: Array<{ rowNumber: number; member: MemberDto }> = [];

            for (const row of input.rows) {
              if (existingPhonesSet.has(row.phone) || seenInBatch.has(row.phone)) {
                skippedPhones.push(row.phone);
                continue;
              }
              seenInBatch.add(row.phone);
              maxNum += 1;
              const nextNumber = `DH-${String(maxNum).padStart(3, '0')}`;

              const account = await tx.account.create({
                data: {
                  dahiraId: input.dahiraId,
                  accountType: 'member',
                  fullName: row.fullName,
                  phone: row.phone,
                  passwordHash: row.passwordHash,
                  mustChangePassword: true,
                  isActive: true,
                },
              });

              const member = await tx.member.create({
                data: {
                  dahiraId: input.dahiraId,
                  accountId: account.id,
                  memberNumber: nextNumber,
                  joinedAt: row.joinedAt,
                  status: 'active',
                },
                select: MEMBER_SELECT,
              });

              created.push({
                rowNumber: row.rowNumber,
                member: mapMember(member),
              });
            }

            return { created, skippedPhones };
          },
          { timeout: 30_000, maxWait: 10_000 },
        );
      } catch (error) {
        if (attempt < maxAttempts && isPrismaUniqueTarget(error, 'phone')) {
          // Cross-dahira phone race rolled back the whole transaction cleanly: retry and filter duplicates in batch
          continue;
        }
        throw error;
      }
    }

    throw new DomainError(500, 'INTERNAL_ERROR', 'Impossible d’importer le lot de membres.');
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
          select: MEMBER_SELECT,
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
        select: MEMBER_SELECT,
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
