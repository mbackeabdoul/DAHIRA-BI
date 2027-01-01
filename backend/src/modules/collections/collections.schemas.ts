import { DomainError } from '../../domain/access-control.js';
import type {
  CollectionParticipantsSummary,
  CollectionPaymentStatus,
  CollectionScope,
  CollectionStatus,
  ParticipantPaymentStatus,
} from '../../domain/collections.js';
import type { EventStatus, EventType } from '../../domain/events.js';
import { assertValidFcfaAmount } from '../../domain/money.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import { parseOptionalOccurredAt } from '../cash/cash.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CollectionLinkedEventDto {
  id: string;
  title: string;
  type: EventType;
  status: EventStatus;
  startsAt: Date;
}

export interface CollectionSummaryDto {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  amountPerMember: number | null;
  effectiveTargetAmount: number;
  dueDate: Date | null;
  isMandatory: boolean;
  scope: CollectionScope;
  status: CollectionStatus;
  totalCollected: number;
  remainingAmount: number;
  progressPercent: number;
  paidParticipantsCount: number;
  activeParticipantsCount: number;
  event: CollectionLinkedEventDto | null;
  closedAt: Date | null;
  createdAt: Date;
}

export interface CollectionParticipantDetailDto {
  memberId: string;
  fullName: string;
  memberNumber: string;
  memberStatus: 'active' | 'disabled';
  expectedAmount: number | null;
  paidAmount: number;
  remainingAmount: number;
  status: ParticipantPaymentStatus;
}

export interface CollectionPaymentDto {
  id: string;
  memberId: string;
  memberFullName: string;
  memberNumber: string;
  cashEntryId: string;
  amount: number;
  receiptReference: string;
  paidAt: Date;
  status: CollectionPaymentStatus;
  cancelledAt: Date | null;
  cancellationReason: string | null;
}

export interface CollectionDetailDto {
  collection: CollectionSummaryDto;
  summary: CollectionParticipantsSummary;
  participants: CollectionParticipantDetailDto[];
  payments: CollectionPaymentDto[];
}

export interface MemberCollectionItemDto {
  id: string;
  name: string;
  description: string | null;
  dueDate: Date | null;
  isMandatory: boolean;
  status: CollectionStatus;
  amountPerMember: number | null;
  myPaidAmount: number;
  myRemainingAmount: number;
  myStatus: ParticipantPaymentStatus;
  event: CollectionLinkedEventDto | null;
  payments: Array<{
    id: string;
    amount: number;
    receiptReference: string;
    paidAt: Date;
    status: CollectionPaymentStatus;
    cancelledAt: Date | null;
    cancellationReason: string | null;
  }>;
}

export interface RecordCollectionPaymentResult {
  payment: CollectionPaymentDto;
  cashEntry: CashEntryDto;
  collectionProgress: {
    totalCollected: number;
    remainingAmount: number;
    progressPercent: number;
  };
}

export function parseCollectionStatusFilter(raw?: string): CollectionStatus | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw !== 'open' && raw !== 'closed') {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Statut de collecte invalide (open ou closed).');
  }
  return raw;
}

export function parseParticipantStatusFilter(raw?: string): ParticipantPaymentStatus | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw !== 'paid' && raw !== 'partial' && raw !== 'unpaid') {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Filtre participantStatus invalide (paid, partial ou unpaid).',
    );
  }
  return raw;
}

export function parseOptionalEventId(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string' || !UUID_REGEX.test(raw.trim())) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant d’événement invalide.');
  }
  return raw.trim();
}

export function validateRecordCollectionPaymentInput(
  body: Record<string, unknown>,
  now: Date,
): {
  memberId: string;
  amount: number;
  receiptReference: string;
  paidAt: Date;
} {
  const memberId = typeof body.memberId === 'string' ? body.memberId.trim() : '';
  if (!memberId) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'L’identifiant du membre est obligatoire.');
  }
  const amount = assertValidFcfaAmount(body.amount, 'Le montant du paiement');
  const receiptReference =
    typeof body.receiptReference === 'string' ? body.receiptReference.trim() : '';
  if (!receiptReference || receiptReference.length > 100) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'La référence de reçu est obligatoire (100 caractères maximum).',
    );
  }
  const paidAt = parseOptionalOccurredAt(body.paidAt, now);
  return { memberId, amount, receiptReference, paidAt };
}
