import type {
  SassAllocationItem,
  SassMonthStatus,
  SassMonthlyRatePoint,
  SassOverviewMetrics,
} from '../../domain/sass.js';
import type { CashEntryDto } from '../cash/cash.repository.js';

export interface SassConfigRecord {
  id: string;
  dahiraId: string;
  monthlyAmount: number;
  dueDay: number;
  lateThresholdMonths: number;
  firstConfiguredMonth: string;
  rates: SassMonthlyRatePoint[];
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

export interface SassPaymentDto {
  id: string;
  memberId: string;
  cashEntryId: string;
  amount: number;
  receiptReference: string;
  paidAt: Date;
  status: 'active' | 'cancelled';
}

export interface SassExemptionDto {
  id: string;
  memberId: string;
  month: string;
  reason: string | null;
  createdByAccountId: string;
  createdAt: Date;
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

export interface SassOverviewDto {
  month: string;
  config: SassConfigDto | null;
  summary: SassOverviewMetrics;
  members: SassOverviewMemberDto[];
}

export interface SassMemberDetailData {
  member: {
    id: string;
    fullName: string;
    memberNumber: string;
    status: 'active' | 'disabled';
    joinedAt: Date;
  };
  config: SassConfigRecord | null;
  payments: Array<{
    id: string;
    amount: number;
    receiptReference: string;
    paidAt: Date;
    status: 'active' | 'cancelled';
    cancelledAt: Date | null;
    cancellationReason: string | null;
    allocations: SassAllocationItem[];
  }>;
  exemptions: Array<{
    id: string;
    month: string;
    reason: string | null;
    createdAt: Date;
  }>;
}

export interface SassOverviewData {
  config: SassConfigRecord | null;
  members: Array<{
    id: string;
    fullName: string;
    memberNumber: string;
    status: 'active' | 'disabled';
    joinedAt: Date;
  }>;
  activeAllocations: Array<{
    memberId: string;
    month: string;
    expectedAmount: number;
    allocatedAmount: number;
  }>;
  exemptions: Array<{
    id: string;
    memberId: string;
    month: string;
    reason: string | null;
  }>;
}

export interface SassMemberDetailDto {
  member: {
    id: string;
    fullName: string;
    memberNumber: string;
    status: 'active' | 'disabled';
    joinedAt: Date;
  };
  config: SassConfigDto | null;
  currentMonth: string;
  sassStatus: SassMonthStatus;
  unpaidDueMonthsCount: number;
  months: Array<{
    month: string;
    expectedAmount: number;
    paidAmount: number;
    remainingAmount: number;
    status: SassMonthStatus;
    exemptionReason: string | null;
  }>;
  payments: SassMemberDetailData['payments'];
  exemptions: SassMemberDetailData['exemptions'];
}

export interface SassRepository {
  findConfig(dahiraId: string): Promise<SassConfigRecord | null>;

  upsertConfig(input: {
    dahiraId: string;
    monthlyAmount: number;
    dueDay: number;
    lateThresholdMonths: number;
    currentMonth: string;
    nextMonth: string;
    actorAccountId: string;
  }): Promise<SassConfigRecord>;

  findOverviewData(dahiraId: string): Promise<SassOverviewData>;

  findMemberSassDetailData(
    dahiraId: string,
    memberId: string,
  ): Promise<SassMemberDetailData | null>;

  recordPayment(input: {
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
  }>;

  createExemptions(input: {
    dahiraId: string;
    memberId: string;
    months: string[];
    reason: string | null;
    actorAccountId: string;
  }): Promise<SassExemptionDto[]>;

  deleteExemption(dahiraId: string, exemptionId: string): Promise<void>;
}
