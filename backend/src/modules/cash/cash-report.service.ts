import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import {
  computeMonthlyFinancialReport,
  formatMonthlyReportCsv,
  getMonthDateRangeUtc,
  type MonthlyFinancialReport,
} from '../../domain/financial-report.js';
import { getCurrentYearMonthAndDay } from '../../domain/sass.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  CashReportRepository,
  FinanceActiveMemberDto,
} from './cash-report.repository.js';

function resolveReportMonth(monthParam: unknown, now: Date): string {
  if (monthParam === undefined) {
    return getCurrentYearMonthAndDay(now).month;
  }
  if (typeof monthParam !== 'string') {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Paramètre month invalide (format attendu : AAAA-MM).',
    );
  }
  return monthParam;
}

export class CashReportService {
  constructor(private readonly repo: CashReportRepository) {}

  async getMonthlyReport(
    actor: AuthenticatedContext,
    monthParam?: unknown,
    now: Date = new Date(),
  ): Promise<MonthlyFinancialReport> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const month = resolveReportMonth(monthParam, now);
    const { start, endExclusive } = getMonthDateRangeUtc(month);

    const raw = await this.repo.getMonthlyReportData(actor.dahiraId!, start, endExclusive);

    return computeMonthlyFinancialReport({
      month,
      generatedAt: now.toISOString(),
      dahira: raw.dahira,
      openingBalance: raw.openingBalance,
      monthEntries: raw.monthEntries,
    });
  }

  async exportMonthlyReportCsv(
    actor: AuthenticatedContext,
    monthParam?: unknown,
    now: Date = new Date(),
  ): Promise<{ month: string; filename: string; csv: string }> {
    assertHasPermission(actor.permissions, 'finances:manage');

    const month = resolveReportMonth(monthParam, now);
    const { start, endExclusive } = getMonthDateRangeUtc(month);

    const raw = await this.repo.getMonthlyReportData(actor.dahiraId!, start, endExclusive);

    const report = computeMonthlyFinancialReport({
      month,
      generatedAt: now.toISOString(),
      dahira: raw.dahira,
      openingBalance: raw.openingBalance,
      monthEntries: raw.monthEntries,
    });

    const csv = formatMonthlyReportCsv(report, raw.monthEntries);

    return {
      month,
      filename: `rapport-financier-${month}.csv`,
      csv,
    };
  }

  async listActiveMembers(
    actor: AuthenticatedContext,
  ): Promise<{ members: FinanceActiveMemberDto[] }> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const members = await this.repo.listActiveMembersForFinance(actor.dahiraId!);
    return { members };
  }
}
