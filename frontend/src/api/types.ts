export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'DAHIRA_SUSPENDED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'PHONE_ALREADY_EXISTS'
  | 'ROLE_NAME_ALREADY_EXISTS'
  | 'CANNOT_DISABLE_DIEUWRIGNE'
  | 'RECEIPT_REFERENCE_ALREADY_EXISTS'
  | 'INSUFFICIENT_BALANCE'
  | 'ALREADY_CANCELLED'
  | 'CANNOT_CANCEL_REVERSAL'
  | 'EXEMPTION_ALREADY_EXISTS'
  | 'MONTH_ALREADY_PAID'
  | 'MEMBER_DISABLED'
  | 'SASS_NOT_CONFIGURED'
  | 'COLLECTION_CLOSED'
  | 'COLLECTION_ALREADY_CLOSED'
  | 'MEMBER_NOT_IN_COLLECTION'
  | 'CAMPAIGN_CLOSED'
  | 'CAMPAIGN_ALREADY_CLOSED'
  | 'ALREADY_CONFIRMED'
  | 'INVALID_CSV'
  | 'NO_VALID_ROWS'
  | 'EVENT_CANCELLED'
  | 'EVENT_ALREADY_CANCELLED'
  | 'INVALID_IMAGE'
  | 'IMAGE_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface MemberItem {
  id: string;
  fullName: string;
  phone: string;
  memberNumber: string;
  joinedAt: string;
  status: 'active' | 'disabled';
  accountType: 'dieuwrigne' | 'member';
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
  roles: Array<{ id: string; name: string; isSystem: boolean }>;
}

export interface RoleItem {
  id: string;
  code: string | null;
  name: string;
  isSystem: boolean;
  permissions: string[];
}

export interface FixedPermission {
  id: string;
  label: string;
}

export interface AuthMeResponse {
  account: {
    id: string;
    accountType: 'dieuwrigne' | 'member';
    fullName: string;
    phone: string;
    mustChangePassword: boolean;
  };
  dahira: {
    id: string;
    name: string;
    city: string;
    status: 'active' | 'suspended';
    hasLogo?: boolean;
    logoUpdatedAt?: string | null;
  };
  memberId: string | null;
  permissions: string[];
}

export interface SuperAdminProfile {
  accountId: string;
  fullName: string;
  phone: string;
  mustChangePassword: boolean;
}

export interface SuperAdminDahiraItem {
  dahiraId: string;
  name: string;
  city: string;
  status: 'active' | 'suspended';
  createdAt: string;
  dieuwrigneName: string;
  dieuwrignePhone: string;
  activeMemberCount: number;
  disabledMemberCount: number;
}


// ── Lot 2 : Sass mensuel ──────────────────────────────────────────────

export type SassMonthStatus = 'up_to_date' | 'partial' | 'late' | 'exempt' | 'pending';

export interface SassMonthlyRatePoint {
  effectiveFromMonth: string;
  monthlyAmount: number;
}

export interface SassConfigDto {
  monthlyAmount: number;
  currentMonthAmount: number;
  nextMonthAmount: number;
  nextEffectiveFromMonth: string | null;
  dueDay: number;
  lateThresholdMonths: number;
  firstConfiguredMonth: string;
  rates: SassMonthlyRatePoint[];
}

export interface SassAllocationItem {
  month: string;
  expectedAmount: number;
  allocatedAmount: number;
}

export interface SassOverviewMetrics {
  totalActiveMembers: number;
  eligibleMembersCount: number;
  upToDateCount: number;
  partialCount: number;
  lateCount: number;
  exemptCount: number;
  pendingCount: number;
  disabledMembersCount: number;
  totalExpectedAmount: number;
  totalCollectedAmount: number;
  collectionRatePercent: number;
  upToDateMembersRatePercent: number;
}

export interface SassOverviewMemberDto {
  memberId: string;
  fullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  monthStatus: SassMonthStatus | null;
  sassStatus: SassMonthStatus | null;
  expectedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  unpaidDueMonthsCount: number;
  exemptionId: string | null;
  exemptionReason: string | null;
}

export interface SassOverviewResponse {
  month: string;
  config: SassConfigDto | null;
  summary: SassOverviewMetrics;
  members: SassOverviewMemberDto[];
}

export interface SassPaymentDto {
  id: string;
  memberId: string;
  cashEntryId: string;
  amount: number;
  receiptReference: string;
  paidAt: string;
  status: 'active' | 'cancelled';
}

export interface SassPaymentRecordResponse {
  payment: SassPaymentDto;
  allocations: SassAllocationItem[];
  cashEntry: CashEntryDto;
}

export interface SassExemptionDto {
  id: string;
  memberId: string;
  month: string;
  reason: string | null;
  createdByAccountId: string;
  createdAt: string;
}

export interface SassMemberMonthItem {
  month: string;
  expectedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: SassMonthStatus;
  exemptionReason: string | null;
}

export interface SassMemberPaymentItem {
  id: string;
  amount: number;
  receiptReference: string;
  paidAt: string;
  status: 'active' | 'cancelled';
  cancelledAt: string | null;
  cancellationReason: string | null;
  allocations: SassAllocationItem[];
}

export interface SassMemberExemptionItem {
  id: string;
  month: string;
  reason: string | null;
  createdAt: string;
}

export interface SassMemberHistoryResponse {
  member: {
    id: string;
    fullName: string;
    memberNumber: string;
    status: 'active' | 'disabled';
    joinedAt: string;
  };
  config: SassConfigDto | null;
  currentMonth: string;
  sassStatus: SassMonthStatus;
  unpaidDueMonthsCount: number;
  months: SassMemberMonthItem[];
  payments: SassMemberPaymentItem[];
  exemptions: SassMemberExemptionItem[];
}

// ── Lot 2 : Caisse immuable ───────────────────────────────────────────

export type CashEntryDirection = 'in' | 'out';
export type CashEntryType =
  | 'sass_monthly'
  | 'collection'
  | 'diayante'
  | 'manual_in'
  | 'expense'
  | 'reversal';

export const EXPENSE_CATEGORIES = [
  'utilities',
  'rent',
  'event_logistics',
  'social_aid',
  'supplies',
  'transport',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  utilities: 'Eau / Électricité',
  rent: 'Loyer / Local',
  event_logistics: 'Organisation & logistique',
  social_aid: 'Aide sociale',
  supplies: 'Fournitures & matériel',
  transport: 'Transport',
  other: 'Autre',
};

export interface CashEntryDto {
  id: string;
  direction: CashEntryDirection;
  entryType: CashEntryType;
  category: ExpenseCategory | null;
  amount: number;
  label: string;
  receiptReference: string;
  occurredAt: string;
  createdBy: {
    accountId: string;
    fullName: string;
  };
  isCancelled: boolean;
  reversalOfEntryId: string | null;
  reversedByEntryId: string | null;
  cancellationReason: string | null;
  sassPaymentId: string | null;
  collectionPaymentId?: string | null;
  diayanteDonationId?: string | null;
  createdAt: string;
}

export interface CashSummaryDto {
  month: string;
  monthlyTotalIn: number;
  monthlyTotalOut: number;
  balance: number;
}

export interface ActiveCashTotals {
  sassMonthlyIn: number;
  collectionIn?: number;
  diayanteIn?: number;
  manualIn: number;
  totalIn: number;
  expensesOut: number;
  netPeriod: number;
}

export interface CashEntriesResponse {
  balance: number;
  totals: ActiveCashTotals;
  entries: CashEntryDto[];
}

export interface CashEntryCreateResponse {
  entry: CashEntryDto;
  balance: number;
}

export interface CancelCashEntryResponse {
  reversalEntry: CashEntryDto;
  cancelledEntryId: string;
  cancelledSassPaymentId: string | null;
  cancelledCollectionPaymentId?: string | null;
  cancelledDiayanteDonationId?: string | null;
  balance: number;
}

// ── Lot 2 : Import CSV membres ────────────────────────────────────────

export type CsvRowErrorCode =
  | 'EMPTY_FULL_NAME'
  | 'INVALID_FULL_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_JOINED_AT'
  | 'DUPLICATE_IN_FILE'
  | 'PHONE_ALREADY_EXISTS';

export interface CsvRowError {
  code: CsvRowErrorCode;
  message: string;
}

export interface CsvPreviewRow {
  rowNumber: number;
  fullName: string;
  phone: string;
  normalizedPhone: string | null;
  joinedAt: string | null;
  status: 'valid' | 'error';
  errors: CsvRowError[];
}

export interface CsvPreviewResponse {
  summary: {
    totalRows: number;
    validCount: number;
    errorCount: number;
  };
  rows: CsvPreviewRow[];
}

export interface CsvConfirmCreatedItem {
  rowNumber: number;
  member: MemberItem;
  temporaryPassword: string;
}

export interface CsvConfirmSkippedItem {
  rowNumber: number;
  fullName: string;
  phone: string;
  errors: CsvRowError[];
}

export interface CsvConfirmResponse {
  summary: {
    totalRows: number;
    createdCount: number;
    skippedCount: number;
  };
  created: CsvConfirmCreatedItem[];
  skipped: CsvConfirmSkippedItem[];
}
