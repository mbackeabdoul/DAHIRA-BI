import type { Prisma, PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  allocateSassPayment,
  maxYearMonth,
  resolveMonthlyRate,
  toYearMonthInDakar,
  type ExistingMonthAllocation,
  type SassAllocationItem,
} from '../../domain/sass.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import { mapCashEntry } from '../cash/prisma-cash.repository.js';
import type {
  SassConfigRecord,
  SassExemptionDto,
  SassMemberDetailData,
  SassOverviewData,
  SassPaymentDto,
  SassRepository,
} from './sass.repository.js';

const CASH_ENTRY_INCLUDE = {
  createdBy: { select: { id: true, fullName: true } },
  reversedBy: { select: { id: true } },
  sassPayment: { select: { id: true } },
} as const;

async function lockDahiraFinance(tx: Prisma.TransactionClient, dahiraId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('finance'), hashtext(${dahiraId}))`;
}

export class PrismaSassRepository implements SassRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findConfig(dahiraId: string): Promise<SassConfigRecord | null> {
    const [config, rates] = await Promise.all([
      this.prisma.sassConfig.findUnique({ where: { dahiraId } }),
      this.prisma.sassMonthlyRate.findMany({
        where: { dahiraId },
        orderBy: { effectiveFromMonth: 'asc' },
        select: { effectiveFromMonth: true, monthlyAmount: true },
      }),
    ]);

    if (!config) return null;
    return {
      id: config.id,
      dahiraId: config.dahiraId,
      monthlyAmount: config.monthlyAmount,
      dueDay: config.dueDay,
      lateThresholdMonths: config.lateThresholdMonths,
      firstConfiguredMonth: config.firstConfiguredMonth,
      rates,
    };
  }

  async upsertConfig(input: {
    dahiraId: string;
    monthlyAmount: number;
    dueDay: number;
    lateThresholdMonths: number;
    currentMonth: string;
    nextMonth: string;
    actorAccountId: string;
  }): Promise<SassConfigRecord> {
    return this.prisma.$transaction(async (tx) => {
      await lockDahiraFinance(tx, input.dahiraId);

      const existing = await tx.sassConfig.findUnique({ where: { dahiraId: input.dahiraId } });
      const existingRates = await tx.sassMonthlyRate.findMany({
        where: { dahiraId: input.dahiraId },
        orderBy: { effectiveFromMonth: 'asc' },
        select: { effectiveFromMonth: true, monthlyAmount: true },
      });

      let savedConfig;
      if (!existing) {
        savedConfig = await tx.sassConfig.create({
          data: {
            dahiraId: input.dahiraId,
            monthlyAmount: input.monthlyAmount,
            dueDay: input.dueDay,
            lateThresholdMonths: input.lateThresholdMonths,
            firstConfiguredMonth: input.currentMonth,
          },
        });

        await tx.sassMonthlyRate.create({
          data: {
            dahiraId: input.dahiraId,
            effectiveFromMonth: input.currentMonth,
            monthlyAmount: input.monthlyAmount,
            createdByAccountId: input.actorAccountId,
          },
        });
      } else {
        const plannedNextAmount = resolveMonthlyRate(input.nextMonth, existingRates);

        savedConfig = await tx.sassConfig.update({
          where: { dahiraId: input.dahiraId },
          data: {
            monthlyAmount: input.monthlyAmount,
            dueDay: input.dueDay,
            lateThresholdMonths: input.lateThresholdMonths,
          },
        });

        if (input.monthlyAmount !== plannedNextAmount) {
          await tx.sassMonthlyRate.upsert({
            where: {
              dahiraId_effectiveFromMonth: {
                dahiraId: input.dahiraId,
                effectiveFromMonth: input.nextMonth,
              },
            },
            update: {
              monthlyAmount: input.monthlyAmount,
              createdByAccountId: input.actorAccountId,
            },
            create: {
              dahiraId: input.dahiraId,
              effectiveFromMonth: input.nextMonth,
              monthlyAmount: input.monthlyAmount,
              createdByAccountId: input.actorAccountId,
            },
          });
        }
      }

      const rates = await tx.sassMonthlyRate.findMany({
        where: { dahiraId: input.dahiraId },
        orderBy: { effectiveFromMonth: 'asc' },
        select: { effectiveFromMonth: true, monthlyAmount: true },
      });

      return {
        id: savedConfig.id,
        dahiraId: savedConfig.dahiraId,
        monthlyAmount: savedConfig.monthlyAmount,
        dueDay: savedConfig.dueDay,
        lateThresholdMonths: savedConfig.lateThresholdMonths,
        firstConfiguredMonth: savedConfig.firstConfiguredMonth,
        rates,
      };
    });
  }

  async findOverviewData(dahiraId: string): Promise<SassOverviewData> {
    const [config, members, activeAllocations, exemptions] = await Promise.all([
      this.findConfig(dahiraId),
      this.prisma.member.findMany({
        where: { dahiraId },
        include: { account: { select: { fullName: true } } },
        orderBy: [{ createdAt: 'asc' }],
      }),
      this.prisma.sassPaymentAllocation.findMany({
        where: {
          dahiraId,
          sassPayment: { status: 'active' },
        },
        select: {
          memberId: true,
          month: true,
          expectedAmount: true,
          allocatedAmount: true,
        },
      }),
      this.prisma.sassExemption.findMany({
        where: { dahiraId },
        select: {
          id: true,
          memberId: true,
          month: true,
          reason: true,
        },
      }),
    ]);

    return {
      config,
      members: members.map((m) => ({
        id: m.id,
        fullName: m.account.fullName,
        memberNumber: m.memberNumber,
        status: m.status,
        joinedAt: m.joinedAt,
      })),
      activeAllocations,
      exemptions,
    };
  }

  async findMemberSassDetailData(
    dahiraId: string,
    memberId: string,
  ): Promise<SassMemberDetailData | null> {
    const member = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      include: { account: { select: { fullName: true } } },
    });

    if (!member) return null;

    const [config, payments, exemptions] = await Promise.all([
      this.findConfig(dahiraId),
      this.prisma.sassPayment.findMany({
        where: { dahiraId, memberId },
        include: {
          allocations: {
            orderBy: { month: 'asc' },
            select: { month: true, expectedAmount: true, allocatedAmount: true },
          },
        },
        orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.sassExemption.findMany({
        where: { dahiraId, memberId },
        orderBy: { month: 'asc' },
        select: { id: true, month: true, reason: true, createdAt: true },
      }),
    ]);

    return {
      member: {
        id: member.id,
        fullName: member.account.fullName,
        memberNumber: member.memberNumber,
        status: member.status,
        joinedAt: member.joinedAt,
      },
      config,
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        receiptReference: p.receiptReference,
        paidAt: p.paidAt,
        status: p.status,
        cancelledAt: p.cancelledAt,
        cancellationReason: p.cancellationReason,
        allocations: p.allocations,
      })),
      exemptions,
    };
  }

  async recordPayment(input: {
    dahiraId: string;
    memberId: string;
    amount: number;
    receiptReference: string;
    paidAt: Date;
    actorAccountId: string;
  }): Promise<{
    payment: SassPaymentDto;
    allocations: SassAllocationItem[];
    cashEntry: CashEntryDto;
  }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockDahiraFinance(tx, input.dahiraId);

        const config = await tx.sassConfig.findUnique({ where: { dahiraId: input.dahiraId } });
        if (!config) {
          throw new DomainError(
            400,
            'SASS_NOT_CONFIGURED',
            'Le Sass mensuel doit être configuré avant d’enregistrer un paiement.',
          );
        }

        const rates = await tx.sassMonthlyRate.findMany({
          where: { dahiraId: input.dahiraId },
          orderBy: { effectiveFromMonth: 'asc' },
          select: { effectiveFromMonth: true, monthlyAmount: true },
        });
        if (rates.length === 0) {
          throw new DomainError(
            400,
            'SASS_NOT_CONFIGURED',
            'Le Sass mensuel doit être configuré avant d’enregistrer un paiement.',
          );
        }

        const member = await tx.member.findFirst({
          where: { id: input.memberId, dahiraId: input.dahiraId },
          include: { account: { select: { fullName: true } } },
        });
        if (!member) {
          throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
        }
        if (member.status === 'disabled') {
          throw new DomainError(
            400,
            'MEMBER_DISABLED',
            'Impossible d’enregistrer un paiement pour un membre désactivé.',
          );
        }

        const [activeAllocations, exemptions] = await Promise.all([
          tx.sassPaymentAllocation.findMany({
            where: {
              dahiraId: input.dahiraId,
              memberId: member.id,
              sassPayment: { status: 'active' },
            },
            orderBy: { createdAt: 'asc' },
            select: { month: true, expectedAmount: true, allocatedAmount: true },
          }),
          tx.sassExemption.findMany({
            where: { dahiraId: input.dahiraId, memberId: member.id },
            select: { month: true },
          }),
        ]);

        const existingByMonth = new Map<string, ExistingMonthAllocation>();
        for (const alloc of activeAllocations) {
          const prev = existingByMonth.get(alloc.month);
          if (prev) {
            prev.paidAmount += alloc.allocatedAmount;
          } else {
            existingByMonth.set(alloc.month, {
              expectedAmount: alloc.expectedAmount,
              paidAmount: alloc.allocatedAmount,
            });
          }
        }

        const exemptMonths = new Set(exemptions.map((e) => e.month));
        const startMonth = maxYearMonth(
          config.firstConfiguredMonth,
          toYearMonthInDakar(member.joinedAt),
        );

        const allocations = allocateSassPayment({
          amount: input.amount,
          startMonth,
          rates,
          exemptMonths,
          existingAllocationsByMonth: existingByMonth,
        });

        const cashEntryCreated = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'in',
            entryType: 'sass_monthly',
            category: null,
            amount: input.amount,
            label: `Sass mensuel — ${member.account.fullName}`,
            receiptReference: input.receiptReference,
            occurredAt: input.paidAt,
            createdByAccountId: input.actorAccountId,
          },
        });

        const payment = await tx.sassPayment.create({
          data: {
            dahiraId: input.dahiraId,
            memberId: member.id,
            cashEntryId: cashEntryCreated.id,
            amount: input.amount,
            receiptReference: input.receiptReference,
            paidAt: input.paidAt,
            status: 'active',
            createdByAccountId: input.actorAccountId,
          },
        });

        await tx.sassPaymentAllocation.createMany({
          data: allocations.map((a) => ({
            dahiraId: input.dahiraId,
            sassPaymentId: payment.id,
            memberId: member.id,
            month: a.month,
            expectedAmount: a.expectedAmount,
            allocatedAmount: a.allocatedAmount,
          })),
        });

        const cashEntryFull = await tx.cashEntry.findUniqueOrThrow({
          where: { id: cashEntryCreated.id },
          include: CASH_ENTRY_INCLUDE,
        });

        return {
          payment: {
            id: payment.id,
            memberId: payment.memberId,
            cashEntryId: payment.cashEntryId,
            amount: payment.amount,
            receiptReference: payment.receiptReference,
            paidAt: payment.paidAt,
            status: payment.status,
          },
          allocations,
          cashEntry: mapCashEntry(cashEntryFull),
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'receipt_reference', 'receiptReference')) {
        throw new DomainError(
          409,
          'RECEIPT_REFERENCE_ALREADY_EXISTS',
          'Cette référence de reçu est déjà utilisée dans cette dahira.',
        );
      }
      throw error;
    }
  }

  async createExemptions(input: {
    dahiraId: string;
    memberId: string;
    months: string[];
    reason: string | null;
    actorAccountId: string;
  }): Promise<SassExemptionDto[]> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockDahiraFinance(tx, input.dahiraId);

        const member = await tx.member.findFirst({
          where: { id: input.memberId, dahiraId: input.dahiraId },
          select: { id: true, status: true },
        });
        if (!member) {
          throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
        }
        if (member.status === 'disabled') {
          throw new DomainError(
            400,
            'MEMBER_DISABLED',
            'Impossible d’exonérer un membre désactivé.',
          );
        }

        const existingPaid = await tx.sassPaymentAllocation.findFirst({
          where: {
            dahiraId: input.dahiraId,
            memberId: member.id,
            month: { in: input.months },
            sassPayment: { status: 'active' },
          },
          select: { month: true },
        });
        if (existingPaid) {
          throw new DomainError(
            409,
            'MONTH_ALREADY_PAID',
            `Le mois ${existingPaid.month} comporte déjà un paiement Sass actif.`,
          );
        }

        const existingExemption = await tx.sassExemption.findFirst({
          where: {
            dahiraId: input.dahiraId,
            memberId: member.id,
            month: { in: input.months },
          },
          select: { month: true },
        });
        if (existingExemption) {
          throw new DomainError(
            409,
            'EXEMPTION_ALREADY_EXISTS',
            `Une exonération existe déjà pour le mois ${existingExemption.month}.`,
          );
        }

        const created: SassExemptionDto[] = [];
        for (const month of input.months) {
          const row = await tx.sassExemption.create({
            data: {
              dahiraId: input.dahiraId,
              memberId: member.id,
              month,
              reason: input.reason,
              createdByAccountId: input.actorAccountId,
            },
          });
          created.push({
            id: row.id,
            memberId: row.memberId,
            month: row.month,
            reason: row.reason,
            createdByAccountId: row.createdByAccountId,
            createdAt: row.createdAt,
          });
        }

        return created;
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'month', 'member_id')) {
        throw new DomainError(
          409,
          'EXEMPTION_ALREADY_EXISTS',
          'Une exonération existe déjà pour ce mois.',
        );
      }
      throw error;
    }
  }

  async deleteExemption(dahiraId: string, exemptionId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockDahiraFinance(tx, dahiraId);

      const exemption = await tx.sassExemption.findFirst({
        where: { id: exemptionId, dahiraId },
      });
      if (!exemption) {
        throw new DomainError(404, 'NOT_FOUND', 'Exonération introuvable.');
      }

      const activePaymentOnMonth = await tx.sassPaymentAllocation.findFirst({
        where: {
          dahiraId,
          memberId: exemption.memberId,
          month: exemption.month,
          sassPayment: { status: 'active' },
        },
        select: { id: true },
      });
      if (activePaymentOnMonth) {
        throw new DomainError(
          409,
          'MONTH_ALREADY_PAID',
          'Impossible de lever une exonération sur un mois déjà réglé.',
        );
      }

      await tx.sassExemption.delete({ where: { id: exemption.id } });
    });
  }
}
