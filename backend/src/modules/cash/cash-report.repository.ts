import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import type {
  CashEntryDirection,
  CashEntryType,
  ExpenseCategory,
} from '../../domain/cash.js';
import type { MonthlyReportCashEntryInput } from '../../domain/financial-report.js';

export interface FinanceActiveMemberDto {
  id: string;
  fullName: string;
  memberNumber: string;
}

export interface MonthlyReportRawData {
  dahira: { name: string; city: string };
  openingBalance: number;
  monthEntries: MonthlyReportCashEntryInput[];
}

export interface CashReportRepository {
  getMonthlyReportData(
    dahiraId: string,
    start: Date,
    endExclusive: Date,
  ): Promise<MonthlyReportRawData>;
  listActiveMembersForFinance(dahiraId: string): Promise<FinanceActiveMemberDto[]>;
}

export class PrismaCashReportRepository implements CashReportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getMonthlyReportData(
    dahiraId: string,
    start: Date,
    endExclusive: Date,
  ): Promise<MonthlyReportRawData> {
    const [dahira, openingGroups, monthRows] = await Promise.all([
      this.prisma.dahira.findUnique({
        where: { id: dahiraId },
        select: { name: true, city: true },
      }),
      this.prisma.cashEntry.groupBy({
        by: ['direction'],
        where: {
          dahiraId,
          occurredAt: { lt: start },
        },
        _sum: { amount: true },
      }),
      this.prisma.cashEntry.findMany({
        where: {
          dahiraId,
          occurredAt: { gte: start, lt: endExclusive },
        },
        include: {
          createdBy: { select: { fullName: true } },
          reversalOf: {
            select: {
              id: true,
              entryType: true,
              receiptReference: true,
              label: true,
            },
          },
        },
        orderBy: [{ occurredAt: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    if (!dahira) {
      throw new DomainError(404, 'NOT_FOUND', 'Dahira introuvable.');
    }

    let openingIn = 0;
    let openingOut = 0;
    for (const group of openingGroups) {
      const sum = group._sum.amount ?? 0;
      if (group.direction === 'in') openingIn += sum;
      else openingOut += sum;
    }

    const monthEntries: MonthlyReportCashEntryInput[] = monthRows.map((row) => ({
      id: row.id,
      direction: row.direction as CashEntryDirection,
      entryType: row.entryType as CashEntryType,
      category: (row.category as ExpenseCategory | null) ?? null,
      amount: row.amount,
      label: row.label,
      receiptReference: row.receiptReference,
      occurredAt: row.occurredAt.toISOString(),
      createdByName: row.createdBy.fullName,
      cancellationReason: row.cancellationReason,
      reversedEntry: row.reversalOf
        ? {
            id: row.reversalOf.id,
            entryType: row.reversalOf.entryType as CashEntryType,
            receiptReference: row.reversalOf.receiptReference,
            label: row.reversalOf.label,
          }
        : null,
    }));

    return {
      dahira: { name: dahira.name, city: dahira.city },
      openingBalance: openingIn - openingOut,
      monthEntries,
    };
  }

  async listActiveMembersForFinance(dahiraId: string): Promise<FinanceActiveMemberDto[]> {
    const rows = await this.prisma.member.findMany({
      where: { dahiraId, status: 'active' },
      select: {
        id: true,
        memberNumber: true,
        account: { select: { fullName: true } },
      },
      orderBy: [{ account: { fullName: 'asc' } }, { memberNumber: 'asc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      fullName: row.account.fullName,
      memberNumber: row.memberNumber,
    }));
  }
}
