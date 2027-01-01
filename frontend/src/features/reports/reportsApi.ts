import { ApiError, httpClient } from '../../api/httpClient';
import type { CashEntryDirection, CashEntryType, ExpenseCategory } from '../../api/types';

export const REPORTS_QUERY_KEY = ['cash', 'reports'] as const;

export interface ReportEntriesByType {
  sassMonthly: number;
  collection: number;
  diayante: number;
  manualIn: number;
}

export interface ReportExpenseCategoryItem {
  category: ExpenseCategory;
  label: string;
  amount: number;
  count: number;
}

export interface ReportCancellationItem {
  id: string;
  occurredAt: string;
  receiptReference: string;
  reversedEntryId: string | null;
  reversedEntryType: CashEntryType | null;
  reversedReceiptReference: string | null;
  reversedLabel: string | null;
  direction: CashEntryDirection;
  amount: number;
  reason: string;
  createdByName: string;
}

export interface ReportCancellationsSummary {
  count: number;
  totalReversedIn: number;
  totalReversedOut: number;
  netImpact: number;
  items: ReportCancellationItem[];
}

export interface MonthlyFinancialReport {
  month: string;
  generatedAt: string;
  dahira: { name: string; city: string };
  openingBalance: number;
  entriesByType: ReportEntriesByType;
  totalIn: number;
  expensesByCategory: ReportExpenseCategoryItem[];
  totalOut: number;
  cancellations: ReportCancellationsSummary;
  netVariation: number;
  closingBalance: number;
}

export function getReportApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export async function fetchMonthlyReport(
  month: string,
  signal?: AbortSignal,
): Promise<MonthlyFinancialReport> {
  const { data } = await httpClient.get<MonthlyFinancialReport>('/cash/reports/monthly', {
    params: { month },
    signal,
  });
  return data;
}

function extractFilename(contentDisposition: string | undefined, month: string): string {
  if (contentDisposition) {
    const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
    if (match?.[1]) {
      return match[1];
    }
  }
  return `rapport-financier-${month}.csv`;
}

export async function downloadMonthlyReportCsv(month: string): Promise<void> {
  const response = await httpClient.get<Blob>('/cash/reports/monthly/export', {
    params: { month },
    responseType: 'blob',
  });
  const header = response.headers?.['content-disposition'] as string | undefined;
  const filename = extractFilename(header, month);
  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data as BlobPart], { type: 'text/csv;charset=utf-8' });

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const reportsApi = {
  fetchMonthlyReport,
  downloadMonthlyReportCsv,
};
