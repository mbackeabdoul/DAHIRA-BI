import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  FIXED_PERMISSIONS,
  SYSTEM_ROLE_DEFINITIONS,
  type AccountRoleType,
  type PermissionId,
} from '../../domain/permissions.js';
import {
  evaluateRegistrationRateLimit,
  REGISTRATION_WINDOW_MS,
} from '../../domain/rate-limit.js';
import type {
  AuthRepository,
  LoginAccountRecord,
  RegisterDahiraRecordInput,
  RegisteredDahiraRecord,
  SessionRecord,
} from './auth.repository.js';

export function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

export function getPrismaUniqueTargets(error: unknown): string[] {
  if (!isPrismaUniqueError(error)) return [];
  const target = (error as { meta?: { target?: unknown } }).meta?.target;
  if (Array.isArray(target)) {
    return target.filter((item): item is string => typeof item === 'string');
  }
  if (typeof target === 'string') {
    return [target];
  }
  return [];
}

export function isPrismaUniqueTarget(error: unknown, ...candidates: string[]): boolean {
  const targets = getPrismaUniqueTargets(error);
  return candidates.some((candidate) => targets.includes(candidate));
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findRecentRegistrationTimestamps(ipKey: string, since: Date): Promise<Date[]> {
    const rows = await this.prisma.registrationRateRecord.findMany({
      where: { ipKey, createdAt: { gt: since } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    return rows.map((r) => r.createdAt);
  }

  async existsAccountByPhone(phone: string): Promise<boolean> {
    const found = await this.prisma.account.findUnique({ where: { phone }, select: { id: true } });
    return found !== null;
  }

  async createDahiraWithDieuwrigne(input: RegisterDahiraRecordInput): Promise<RegisteredDahiraRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Verrou transactionnel PostgreSQL par IP pour empêcher tout TOCTOU sur RM-19
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.ipKey}))`;

        const windowStart = new Date(input.now.getTime() - REGISTRATION_WINDOW_MS);
        const recentRows = await tx.registrationRateRecord.findMany({
          where: { ipKey: input.ipKey, createdAt: { gt: windowStart } },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        });
        const rateDecision = evaluateRegistrationRateLimit(
          recentRows.map((r) => r.createdAt),
          input.now,
        );
        if (rateDecision.blocked) {
          throw new DomainError(
            429,
            'RATE_LIMITED',
            'Trop d’inscriptions depuis cette adresse IP. Réessayez plus tard.',
            rateDecision.retryAfterSeconds,
          );
        }

        for (const perm of FIXED_PERMISSIONS) {
          await tx.permission.upsert({
            where: { id: perm.id },
            update: { label: perm.label },
            create: { id: perm.id, label: perm.label },
          });
        }

        const dahira = await tx.dahira.create({
          data: { name: input.name, city: input.city, status: 'active' },
        });

        const account = await tx.account.create({
          data: {
            dahiraId: dahira.id,
            accountType: 'dieuwrigne',
            fullName: input.fullName,
            phone: input.phone,
            passwordHash: input.passwordHash,
            mustChangePassword: false,
            isActive: true,
          },
        });

        const member = await tx.member.create({
          data: {
            dahiraId: dahira.id,
            accountId: account.id,
            memberNumber: 'DH-001',
            joinedAt: input.now,
            status: 'active',
          },
        });

        for (const roleDef of SYSTEM_ROLE_DEFINITIONS) {
          const role = await tx.role.create({
            data: {
              dahiraId: dahira.id,
              code: roleDef.code,
              name: roleDef.name,
              isSystem: true,
            },
          });
          if (roleDef.permissions.length > 0) {
            await tx.rolePermission.createMany({
              data: roleDef.permissions.map((permissionId) => ({ roleId: role.id, permissionId })),
            });
          }
        }

        await tx.registrationRateRecord.create({
          data: { ipKey: input.ipKey, createdAt: input.now },
        });

        await tx.session.create({
          data: {
            accountId: account.id,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
          },
        });

        return {
          dahira: {
            id: dahira.id,
            name: dahira.name,
            city: dahira.city,
            status: dahira.status,
            createdAt: dahira.createdAt,
          },
          account: {
            id: account.id,
            accountType: account.accountType as AccountRoleType,
            fullName: account.fullName,
            phone: account.phone,
            mustChangePassword: account.mustChangePassword,
          },
          member: {
            id: member.id,
            memberNumber: member.memberNumber,
            joinedAt: member.joinedAt,
            status: member.status,
          },
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'phone')) {
        throw new DomainError(409, 'PHONE_ALREADY_EXISTS', 'Ce numéro de téléphone est déjà associé à un compte.');
      }
      throw error;
    }
  }

  async findLoginBlockUntil(phone: string): Promise<Date | null> {
    const block = await this.prisma.loginBlock.findUnique({ where: { phone } });
    return block?.blockedUntil ?? null;
  }

  async recordLoginFailure(
    phone: string,
    now: Date,
    windowStart: Date,
    maxFailures: number,
    blockUntil: Date,
  ): Promise<void> {
    await this.prisma.loginAttempt.create({ data: { phone, failedAt: now } });
    const failures = await this.prisma.loginAttempt.count({
      where: { phone, failedAt: { gt: windowStart } },
    });
    if (failures >= maxFailures) {
      await this.prisma.$transaction([
        this.prisma.loginBlock.upsert({
          where: { phone },
          update: { blockedUntil: blockUntil },
          create: { phone, blockedUntil: blockUntil },
        }),
        this.prisma.loginAttempt.deleteMany({ where: { phone } }),
      ]);
    }
  }

  async clearLoginFailures(phone: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.loginAttempt.deleteMany({ where: { phone } }),
      this.prisma.loginBlock.deleteMany({ where: { phone } }),
    ]);
  }

  async findAccountForLogin(phone: string): Promise<LoginAccountRecord | null> {
    const account = await this.prisma.account.findUnique({
      where: { phone },
      include: {
        dahira: { select: { id: true, name: true, city: true, status: true } },
        member: {
          select: {
            status: true,
            roleAssignments: {
              include: { role: { include: { permissions: true } } },
            },
          },
        },
      },
    });
    if (!account) return null;

    return {
      id: account.id,
      accountType: account.accountType as AccountRoleType,
      fullName: account.fullName,
      phone: account.phone,
      passwordHash: account.passwordHash,
      mustChangePassword: account.mustChangePassword,
      isActive: account.isActive,
      dahira: account.dahira
        ? {
            id: account.dahira.id,
            name: account.dahira.name,
            city: account.dahira.city,
            status: account.dahira.status,
          }
        : null,
      memberStatus: account.member?.status ?? null,
      rolePermissionLists: (account.member?.roleAssignments ?? []).map((ra) =>
        ra.role.permissions.map((rp) => rp.permissionId as PermissionId),
      ),
    };
  }

  async createSession(accountId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.prisma.session.create({ data: { accountId, tokenHash, expiresAt } });
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        account: {
          include: {
            dahira: {
              select: { id: true, name: true, city: true, status: true, logoUpdatedAt: true },
            },
            member: {
              select: {
                id: true,
                status: true,
                roleAssignments: {
                  include: { role: { include: { permissions: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!session) return null;

    return {
      sessionId: session.id,
      expiresAt: session.expiresAt,
      revokedAt: session.revokedAt,
      account: {
        id: session.account.id,
        accountType: session.account.accountType as AccountRoleType,
        fullName: session.account.fullName,
        phone: session.account.phone,
        isActive: session.account.isActive,
        mustChangePassword: session.account.mustChangePassword,
        dahiraId: session.account.dahiraId,
        dahiraName: session.account.dahira?.name ?? null,
        dahiraCity: session.account.dahira?.city ?? null,
        dahiraStatus: session.account.dahira?.status ?? null,
        dahiraLogoUpdatedAt: session.account.dahira?.logoUpdatedAt ?? null,
        memberId: session.account.member?.id ?? null,
        memberStatus: session.account.member?.status ?? null,
        rolePermissionLists: (session.account.member?.roleAssignments ?? []).map((ra) =>
          ra.role.permissions.map((rp) => rp.permissionId as PermissionId),
        ),
      },
    };
  }

  async revokeSession(sessionId: string, revokedAt: Date): Promise<void> {
    await this.prisma.session.update({ where: { id: sessionId }, data: { revokedAt } });
  }

  async findPasswordHashByAccountId(accountId: string): Promise<string | null> {
    const row = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: { passwordHash: true },
    });
    return row?.passwordHash ?? null;
  }

  async updatePassword(accountId: string, newPasswordHash: string): Promise<void> {
    await this.prisma.account.update({
      where: { id: accountId },
      data: { passwordHash: newPasswordHash, mustChangePassword: false },
    });
  }
}
