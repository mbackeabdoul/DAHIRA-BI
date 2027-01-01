import { DomainError } from '../../domain/access-control.js';
import {
  assertDonationAmount,
  assertReceiptReference,
  type DiayanteCampaignStatus,
  type DiayanteStatus,
  type DiayanteSummary,
  type MemberDiayanteSummary,
} from '../../domain/diayante.js';
import { parseOptionalOccurredAt } from '../cash/cash.service.js';

export interface DiayanteCampaignPublicDto {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  status: DiayanteCampaignStatus;
  closedAt: Date | null;
  createdAt: Date;
}

export interface DiayanteCampaignManagerDto extends DiayanteCampaignPublicDto {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
}

export interface DiayanteDonationDto {
  id: string;
  memberId: string;
  memberFullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  campaignId: string | null;
  campaignName: string | null;
  causeLabel: string;
  amount: number;
  status: DiayanteStatus;
  cashEntryId: string | null;
  receiptReference: string | null;
  declaredAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
}

export interface MemberDiayanteDonationDto {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  causeLabel: string;
  amount: number;
  status: DiayanteStatus;
  receiptReference: string | null;
  declaredAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
}

export interface ListDiayanteDonationsResult {
  summary: DiayanteSummary;
  donations: DiayanteDonationDto[];
}

export interface MemberDiayanteResult {
  summary: MemberDiayanteSummary;
  donations: MemberDiayanteDonationDto[];
}

export function parseCampaignStatusFilter(raw?: string): DiayanteCampaignStatus | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw !== 'open' && raw !== 'closed') {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Statut de campagne invalide (open ou closed).');
  }
  return raw;
}

export function parseDonationStatusFilter(raw?: string): DiayanteStatus | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw !== 'pending' && raw !== 'confirmed' && raw !== 'cancelled') {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Statut de don Diayante invalide (pending, confirmed ou cancelled).',
    );
  }
  return raw;
}

export function parseOptionalCampaignId(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de campagne invalide.');
  }
  const trimmed = raw.trim();
  return trimmed || null;
}

export function validateDeclarationInput(body: Record<string, unknown>) {
  const amount = assertDonationAmount(body.amount);
  const campaignId = parseOptionalCampaignId(body.campaignId);
  return { amount, campaignId, causeLabel: body.causeLabel };
}

export function validateDirectDonationInput(body: Record<string, unknown>, now: Date) {
  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  if (!memberId) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'L’identifiant du membre est obligatoire.');
  }
  const amount = assertDonationAmount(body.amount);
  const receiptReference = assertReceiptReference(body.receiptReference);
  const campaignId = parseOptionalCampaignId(body.campaignId);
  const receivedAt = parseOptionalOccurredAt(body.receivedAt, now);
  return { memberId, amount, receiptReference, campaignId, causeLabel: body.causeLabel, receivedAt };
}

export function validateConfirmDonationInput(body: Record<string, unknown>, now: Date) {
  const receiptReference = assertReceiptReference(body.receiptReference);
  const receivedAt = parseOptionalOccurredAt(body.receivedAt, now);
  return { receiptReference, receivedAt };
}
