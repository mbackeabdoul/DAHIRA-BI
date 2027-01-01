import { DomainError } from './access-control.js';
import {
  computeCashBalance,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  type CashEntryDirection,
  type CashEntryType,
  type ExpenseCategory,
} from './cash.js';
import { addMonths, isValidYearMonth } from './sass.js';

export interface MonthlyReportCashEntryInput {
  id: string;
  direction: CashEntryDirection;
  entryType: CashEntryType;
  category: ExpenseCategory | null;
  amount: number;
  label: string;
  receiptReference: string;
  occurredAt: string;
  createdByName: string;
  cancellationReason: string | null;
  reversedEntry?: {
    id: string;
    entryType: CashEntryType;
    receiptReference: string;
    label: string;
  } | null;
}

export interface ComputeMonthlyFinancialReportInput {
  month: string;
  generatedAt: string;
  dahira: { name: string; city: string };
  openingBalance: number;
  monthEntries: readonly MonthlyReportCashEntryInput[];
}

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

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

export function getMonthDateRangeUtc(month: string): { start: Date; endExclusive: Date } {
  if (!isValidYearMonth(month)) {
    throw new DomainError(400, 'VALIDATION_ERROR', `Mois invalide "${month}" (format attendu : AAAA-MM).`);
  }
  const nextMonth = addMonths(month, 1);
  return {
    start: new Date(`${month}-01T00:00:00.000Z`),
    endExclusive: new Date(`${nextMonth}-01T00:00:00.000Z`),
  };
}

export function computeMonthlyFinancialReport(
  input: ComputeMonthlyFinancialReportInput,
): MonthlyFinancialReport {
  if (!isValidYearMonth(input.month)) {
    throw new DomainError(400, 'VALIDATION_ERROR', `Mois invalide "${input.month}" (format attendu : AAAA-MM).`);
  }
  if (!Number.isSafeInteger(input.openingBalance)) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Le solde d’ouverture doit être un entier.');
  }

  const entriesByType: ReportEntriesByType = { sassMonthly: 0, collection: 0, diayante: 0, manualIn: 0 };
  const expenseMap = new Map<ExpenseCategory, { amount: number; count: number }>(
    EXPENSE_CATEGORIES.map((cat) => [cat, { amount: 0, count: 0 }]),
  );

  let totalReversedIn = 0;
  let totalReversedOut = 0;
  const cancellationItems: ReportCancellationItem[] = [];

  for (const entry of input.monthEntries) {
    if (entry.entryType === 'sass_monthly') entriesByType.sassMonthly += entry.amount;
    else if (entry.entryType === 'collection') entriesByType.collection += entry.amount;
    else if (entry.entryType === 'diayante') entriesByType.diayante += entry.amount;
    else if (entry.entryType === 'manual_in') entriesByType.manualIn += entry.amount;
    else if (entry.entryType === 'expense') {
      const bucket = expenseMap.get(entry.category ?? 'other')!;
      bucket.amount += entry.amount;
      bucket.count += 1;
    } else if (entry.entryType === 'reversal') {
      if (entry.direction === 'out') totalReversedIn += entry.amount;
      else totalReversedOut += entry.amount;
      cancellationItems.push({
        id: entry.id,
        occurredAt: entry.occurredAt,
        receiptReference: entry.receiptReference,
        reversedEntryId: entry.reversedEntry?.id ?? null,
        reversedEntryType: entry.reversedEntry?.entryType ?? null,
        reversedReceiptReference: entry.reversedEntry?.receiptReference ?? null,
        reversedLabel: entry.reversedEntry?.label ?? null,
        direction: entry.direction,
        amount: entry.amount,
        reason: entry.cancellationReason ?? '',
        createdByName: entry.createdByName,
      });
    }
  }

  const totalIn =
    entriesByType.sassMonthly + entriesByType.collection + entriesByType.diayante + entriesByType.manualIn;
  const expensesByCategory: ReportExpenseCategoryItem[] = EXPENSE_CATEGORIES.map((category) => {
    const bucket = expenseMap.get(category)!;
    return { category, label: EXPENSE_CATEGORY_LABELS[category], amount: bucket.amount, count: bucket.count };
  });

  const totalOut = expensesByCategory.reduce((sum, item) => sum + item.amount, 0);
  const netImpact = totalReversedOut - totalReversedIn;
  const netVariation = totalIn - totalOut + netImpact;
  const closingBalance = input.openingBalance + netVariation;

  if (
    closingBalance !== input.openingBalance + netVariation ||
    netVariation !== computeCashBalance(input.monthEntries)
  ) {
    throw new DomainError(500, 'INTERNAL_ERROR', 'Incohérence comptable lors du calcul du rapport mensuel.');
  }

  return {
    month: input.month,
    generatedAt: input.generatedAt,
    dahira: { name: input.dahira.name, city: input.dahira.city },
    openingBalance: input.openingBalance,
    entriesByType,
    totalIn,
    expensesByCategory,
    totalOut,
    cancellations: {
      count: cancellationItems.length,
      totalReversedIn,
      totalReversedOut,
      netImpact,
      items: cancellationItems,
    },
    netVariation,
    closingBalance,
  };
}

export function sanitizeCsvCell(value: string): string {
  const raw = String(value);
  const needsNeutralization =
    FORMULA_TRIGGER_REGEX.test(raw) || FORMULA_TRIGGER_REGEX.test(raw.trimStart());
  const singleLine = raw.replace(/\r\n|\r|\n/g, ' ');
  const safe = needsNeutralization ? `'${singleLine}` : singleLine;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatCsvNumber(value: number): string {
  if (!Number.isSafeInteger(value)) {
    throw new DomainError(500, 'INTERNAL_ERROR', 'Valeur numérique CSV invalide.');
  }
  return String(value);
}

export function formatMonthlyReportCsv(
  report: MonthlyFinancialReport,
  entries: readonly MonthlyReportCashEntryInput[] = [],
): string {
  const headers = [
    'Date', 'Type', 'Sens', 'Catégorie', 'Libellé',
    'Référence reçu', 'Montant (FCFA)', 'Motif annulation', 'Auteur',
  ];
  const lines: string[] = [
    `${sanitizeCsvCell('Rapport financier mensuel')};${sanitizeCsvCell(report.month)}`,
    `${sanitizeCsvCell('Dahira')};${sanitizeCsvCell(report.dahira.name)};${sanitizeCsvCell(report.dahira.city)}`,
    `${sanitizeCsvCell('Généré le')};${sanitizeCsvCell(report.generatedAt)}`,
    '',
    `${sanitizeCsvCell('Synthèse')};${sanitizeCsvCell('Montant (FCFA)')}`,
    `${sanitizeCsvCell("Solde d'ouverture")};${formatCsvNumber(report.openingBalance)}`,
    `${sanitizeCsvCell('Entrées - Sass mensuel')};${formatCsvNumber(report.entriesByType.sassMonthly)}`,
    `${sanitizeCsvCell('Entrées - Collectes')};${formatCsvNumber(report.entriesByType.collection)}`,
    `${sanitizeCsvCell('Entrées - Diayante')};${formatCsvNumber(report.entriesByType.diayante)}`,
    `${sanitizeCsvCell('Entrées - Autres entrées manuelles')};${formatCsvNumber(report.entriesByType.manualIn)}`,
    `${sanitizeCsvCell('Total des entrées')};${formatCsvNumber(report.totalIn)}`,
    ...report.expensesByCategory.map(
      (cat) => `${sanitizeCsvCell(`Dépenses - ${cat.label}`)};${formatCsvNumber(cat.amount)}`,
    ),
    `${sanitizeCsvCell('Total des dépenses')};${formatCsvNumber(report.totalOut)}`,
    `${sanitizeCsvCell('Annulations - Impact net')};${formatCsvNumber(report.cancellations.netImpact)}`,
    `${sanitizeCsvCell('Variation nette du mois')};${formatCsvNumber(report.netVariation)}`,
    `${sanitizeCsvCell('Solde de clôture')};${formatCsvNumber(report.closingBalance)}`,
    '',
    headers.map(sanitizeCsvCell).join(';'),
    ...entries.map((e) =>
      [
        sanitizeCsvCell(e.occurredAt),
        sanitizeCsvCell(e.entryType),
        sanitizeCsvCell(e.direction),
        sanitizeCsvCell(e.category ? EXPENSE_CATEGORY_LABELS[e.category] : ''),
        sanitizeCsvCell(e.label),
        sanitizeCsvCell(e.receiptReference),
        formatCsvNumber(e.amount),
        sanitizeCsvCell(e.cancellationReason ?? ''),
        sanitizeCsvCell(e.createdByName),
      ].join(';'),
    ),
  ];

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
