import type { PrismaClient } from '@prisma/client';
import type {
  SuperAdminAccountRecord,
  SuperAdminDahiraRow,
  SuperAdminRepository,
} from './super-admin.repository.js';

export class PrismaSuperAdminRepository implements SuperAdminRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAccountByPhone(phone: string): Promise<SuperAdminAccountRecord | null> {
    return this.prisma.account.findUnique({
      where: { phone },
      select: {
        id: true,
        accountType: true,
        fullName: true,
        phone: true,
        passwordHash: true,
        mustChangePassword: true,
        isActive: true,
      },
    });
  }

  async createSession(accountId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.prisma.session.create({ data: { accountId, tokenHash, expiresAt } });
  }

  async listDahirasSummary(): Promise<SuperAdminDahiraRow[]> {
    const dahiras = await this.prisma.dahira.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        city: true,
        status: true,
        createdAt: true,
        accounts: {
          where: { accountType: 'dieuwrigne' },
          take: 1,
          select: { fullName: true, phone: true },
        },
        members: { select: { status: true } },
      },
    });

    return dahiras.map((d) => {
      const dieuwrigne = d.accounts[0];
      let activeMemberCount = 0;
      let disabledMemberCount = 0;
      for (const m of d.members) {
        if (m.status === 'active') activeMemberCount += 1;
        else disabledMemberCount += 1;
      }
      return {
        dahiraId: d.id,
        name: d.name,
        city: d.city,
        status: d.status,
        createdAt: d.createdAt,
        dieuwrigneName: dieuwrigne?.fullName ?? '',
        dieuwrignePhone: dieuwrigne?.phone ?? '',
        activeMemberCount,
        disabledMemberCount,
      };
    });
  }

  async updateDahiraStatusWithEvent(
    dahiraId: string,
    newStatus: 'active' | 'suspended',
    actorAccountId: string,
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.dahira.findUnique({
        where: { id: dahiraId },
        select: { id: true, name: true, city: true, status: true, createdAt: true },
      });
      if (!existing) return null;

      if (existing.status === newStatus) {
        return existing;
      }

      const dahira = await tx.dahira.update({
        where: { id: dahiraId },
        data: { status: newStatus },
        select: { id: true, name: true, city: true, status: true, createdAt: true },
      });

      await tx.dahiraStatusEvent.create({
        data: {
          dahiraId,
          previousStatus: existing.status,
          newStatus,
          actorAccountId,
        },
      });

      return dahira;
    });

    if (!updated) return null;

    return {
      dahiraId: updated.id,
      name: updated.name,
      city: updated.city,
      status: updated.status,
      createdAt: updated.createdAt,
    };
  }
}
