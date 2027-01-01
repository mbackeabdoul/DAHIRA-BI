import { DomainError } from './access-control.js';
import { assertValidFcfaAmount } from './money.js';

export type CollectionScope = 'all_active' | 'selected';
export type CollectionStatus = 'open' | 'closed';
export type CollectionPaymentStatus = 'active' | 'cancelled';
export type ParticipantPaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface CreateCollectionInput {
  name: unknown;
  description?: unknown;
  targetAmount?: unknown;
  amountPerMember?: unknown;
  dueDate?: unknown;
  isMandatory?: unknown;
  scope?: unknown;
  participantMemberIds?: unknown;
}

export interface ValidatedCreateCollectionInput {
  name: string;
  description: string | null;
  targetAmount: number | null;
  amountPerMember: number | null;
  dueDate: Date | null;
  isMandatory: boolean;
  scope: CollectionScope;
  participantMemberIds: string[];
}

export interface CollectionParticipantInput {
  memberId: string;
  memberStatus: 'active' | 'disabled';
}

export interface CollectionPaymentInput {
  memberId: string;
  amount: number;
  status: CollectionPaymentStatus;
}

export interface ParticipantProgressItem {
  memberId: string;
  memberStatus: 'active' | 'disabled';
  expectedAmount: number | null;
  paidAmount: number;
  remainingAmount: number;
  status: ParticipantPaymentStatus;
}

export interface CollectionParticipantsSummary {
  activeParticipantsCount: number;
  disabledParticipantsCount: number;
  paidCount: number;
  partialCount: number;
  unpaidActiveCount: number;
}

export interface CollectionProgressResult {
  effectiveTargetAmount: number;
  totalCollected: number;
  remainingAmount: number;
  progressPercent: number;
  paidParticipantsCount: number;
  activeParticipantsCount: number;
  summary: CollectionParticipantsSummary;
  participants: ParticipantProgressItem[];
}

function parseOptionalDueDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'La date limite de la collecte est invalide.');
  }
  return date;
}

function parseSelectedParticipants(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Veuillez sélectionner au moins un membre actif pour cette collecte.',
    );
  }
  const uniqueIds = new Set<string>();
  for (const id of raw) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de participant invalide.');
    }
    uniqueIds.add(id.trim());
  }
  if (uniqueIds.size === 0) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Veuillez sélectionner au moins un membre actif pour cette collecte.',
    );
  }
  return [...uniqueIds];
}

export function validateCreateCollectionInput(
  input: CreateCollectionInput,
): ValidatedCreateCollectionInput {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 160) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Le nom de la collecte est obligatoire (160 caractères max).');
  }

  let description: string | null = null;
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== 'string') {
      throw new DomainError(400, 'VALIDATION_ERROR', 'La description de la collecte est invalide.');
    }
    const trimmed = input.description.trim();
    if (trimmed.length > 1000) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'La description ne peut pas dépasser 1000 caractères.');
    }
    description = trimmed || null;
  }

  const targetAmount =
    input.targetAmount !== undefined && input.targetAmount !== null
      ? assertValidFcfaAmount(input.targetAmount, 'L’objectif global')
      : null;
  const amountPerMember =
    input.amountPerMember !== undefined && input.amountPerMember !== null
      ? assertValidFcfaAmount(input.amountPerMember, 'Le montant par participant')
      : null;
  if (targetAmount === null && amountPerMember === null) {
    throw new DomainError(400, 'VALIDATION_ERROR', 'Un objectif global ou un montant par participant est obligatoire.');
  }

  const scopeRaw = input.scope ?? 'all_active';
  if (scopeRaw !== 'all_active' && scopeRaw !== 'selected') {
    throw new DomainError(400, 'VALIDATION_ERROR', 'La portée doit être "all_active" ou "selected".');
  }

  if (input.isMandatory !== undefined && typeof input.isMandatory !== 'boolean') {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le champ isMandatory doit être un booléen.',
    );
  }

  return {
    name,
    description,
    targetAmount,
    amountPerMember,
    dueDate: parseOptionalDueDate(input.dueDate),
    isMandatory: input.isMandatory ?? false,
    scope: scopeRaw,
    participantMemberIds: scopeRaw === 'selected' ? parseSelectedParticipants(input.participantMemberIds) : [],
  };
}

export function assertCollectionOpenForPayment(status: CollectionStatus): void {
  if (status !== 'open') {
    throw new DomainError(409, 'COLLECTION_CLOSED', 'Cette collecte est clôturée et n’accepte plus de paiements.');
  }
}

export function assertCollectionCanClose(status: CollectionStatus): void {
  if (status !== 'open') {
    throw new DomainError(409, 'COLLECTION_ALREADY_CLOSED', 'Cette collecte est déjà clôturée.');
  }
}

export function assertMemberActiveForCollection(memberStatus: 'active' | 'disabled'): void {
  if (memberStatus !== 'active') {
    throw new DomainError(400, 'MEMBER_DISABLED', 'Un membre désactivé ne peut pas effectuer un paiement de collecte.');
  }
}

export function assertMemberInCollectionScope(params: {
  scope: CollectionScope;
  memberId: string;
  participantMemberIds: ReadonlySet<string>;
}): void {
  if (params.scope === 'selected' && !params.participantMemberIds.has(params.memberId)) {
    throw new DomainError(400, 'MEMBER_NOT_IN_COLLECTION', 'Ce membre ne fait pas partie des participants ciblés.');
  }
}

export function computeEffectiveTargetAmount(params: {
  targetAmount: number | null;
  amountPerMember: number | null;
  activeParticipantsCount: number;
}): number {
  if (params.targetAmount !== null) return params.targetAmount;
  if (params.amountPerMember !== null) {
    return params.amountPerMember * Math.max(0, params.activeParticipantsCount);
  }
  return 0;
}

export function computeParticipantStatus(params: {
  expectedAmount: number | null;
  paidAmount: number;
}): ParticipantPaymentStatus {
  if (params.expectedAmount !== null && params.expectedAmount > 0) {
    if (params.paidAmount <= 0) return 'unpaid';
    if (params.paidAmount >= params.expectedAmount) return 'paid';
    return 'partial';
  }
  return params.paidAmount > 0 ? 'paid' : 'unpaid';
}

export function computeCollectionProgress(params: {
  targetAmount: number | null;
  amountPerMember: number | null;
  participants: readonly CollectionParticipantInput[];
  payments: readonly CollectionPaymentInput[];
  collectionStatus?: CollectionStatus;
}): CollectionProgressResult {
  const paidByMember = new Map<string, number>();
  let totalCollected = 0;

  for (const payment of params.payments) {
    if (payment.status !== 'active') continue;
    totalCollected += payment.amount;
    paidByMember.set(payment.memberId, (paidByMember.get(payment.memberId) ?? 0) + payment.amount);
  }

  let activeParticipantsCount = 0;
  let disabledParticipantsCount = 0;
  let paidCount = 0;
  let partialCount = 0;
  let unpaidActiveCount = 0;

  const participants: ParticipantProgressItem[] = params.participants.map((p) => {
    const paidAmount = paidByMember.get(p.memberId) ?? 0;
    const expectedAmount = params.amountPerMember;
    const remainingAmount = expectedAmount !== null ? Math.max(0, expectedAmount - paidAmount) : 0;
    const status = computeParticipantStatus({ expectedAmount, paidAmount });

    if (p.memberStatus === 'active') {
      activeParticipantsCount += 1;
      if (status === 'paid') paidCount += 1;
      else if (status === 'partial') partialCount += 1;
      else unpaidActiveCount += 1;
    } else {
      disabledParticipantsCount += 1;
      if (status === 'paid') paidCount += 1;
      else if (status === 'partial') partialCount += 1;
    }

    return { memberId: p.memberId, memberStatus: p.memberStatus, expectedAmount, paidAmount, remainingAmount, status };
  });

  const targetParticipantsCount =
    params.collectionStatus === 'closed'
      ? params.participants.length
      : activeParticipantsCount;

  const effectiveTargetAmount = computeEffectiveTargetAmount({
    targetAmount: params.targetAmount,
    amountPerMember: params.amountPerMember,
    activeParticipantsCount: targetParticipantsCount,
  });
  const remainingAmount = Math.max(0, effectiveTargetAmount - totalCollected);
  const progressPercent =
    effectiveTargetAmount > 0 ? Math.min(100, Math.round((totalCollected * 100) / effectiveTargetAmount)) : 0;

  return {
    effectiveTargetAmount,
    totalCollected,
    remainingAmount,
    progressPercent,
    paidParticipantsCount: paidCount,
    activeParticipantsCount,
    summary: { activeParticipantsCount, disabledParticipantsCount, paidCount, partialCount, unpaidActiveCount },
    participants,
  };
}
