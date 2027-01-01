import { DomainError } from './access-control.js';
import { assertValidFcfaAmount } from './money.js';

export type DiayanteCampaignStatus = 'open' | 'closed';
export type DiayanteStatus = 'pending' | 'confirmed' | 'cancelled';

export interface CreateCampaignInput {
  name: unknown;
  description?: unknown;
  targetAmount?: unknown;
}

export interface ValidatedCreateCampaignInput {
  name: string;
  description: string | null;
  targetAmount: number | null;
}

export interface DiayanteCampaignRef {
  id: string;
  name: string;
  status: DiayanteCampaignStatus;
}

export interface ResolvedDiayanteCause {
  campaignId: string | null;
  causeLabel: string;
}

export interface DiayanteSummary {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
  cancelledCount: number;
}

export interface MemberDiayanteSummary {
  confirmedTotal: number;
  confirmedCount: number;
  pendingTotal: number;
  pendingCount: number;
}

export function validateCreateCampaignInput(
  input: CreateCampaignInput,
): ValidatedCreateCampaignInput {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 160) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le nom de la campagne Diayante est obligatoire (160 caractères maximum).',
    );
  }

  let description: string | null = null;
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== 'string') {
      throw new DomainError(400, 'VALIDATION_ERROR', 'La description de la campagne est invalide.');
    }
    const trimmed = input.description.trim();
    if (trimmed.length > 1000) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'La description ne peut pas dépasser 1000 caractères.',
      );
    }
    description = trimmed || null;
  }

  const targetAmount =
    input.targetAmount !== undefined && input.targetAmount !== null
      ? assertValidFcfaAmount(input.targetAmount, 'L’objectif indicatif')
      : null;

  return { name, description, targetAmount };
}

export function assertCampaignOpen(status: DiayanteCampaignStatus): void {
  if (status !== 'open') {
    throw new DomainError(
      409,
      'CAMPAIGN_CLOSED',
      'Cette campagne Diayante est clôturée et n’accepte plus de dons.',
    );
  }
}

export function assertCampaignCanClose(status: DiayanteCampaignStatus): void {
  if (status !== 'open') {
    throw new DomainError(
      409,
      'CAMPAIGN_ALREADY_CLOSED',
      'Cette campagne Diayante est déjà clôturée.',
    );
  }
}

export function assertMemberActiveForDiayante(memberStatus: 'active' | 'disabled'): void {
  if (memberStatus !== 'active') {
    throw new DomainError(
      400,
      'MEMBER_DISABLED',
      'Un membre désactivé ne peut pas faire l’objet d’un encaissement Diayante.',
    );
  }
}

export function assertDonationAmount(amount: unknown): number {
  return assertValidFcfaAmount(amount, 'Le montant du Diayante');
}

export function assertReceiptReference(receiptReference: unknown): string {
  const trimmed = typeof receiptReference === 'string' ? receiptReference.trim() : '';
  if (!trimmed || trimmed.length > 100) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'La référence de reçu est obligatoire (100 caractères maximum).',
    );
  }
  return trimmed;
}

export function resolveDiayanteCause(params: {
  campaign: DiayanteCampaignRef | null;
  causeLabel?: unknown;
}): ResolvedDiayanteCause {
  const rawCause =
    typeof params.causeLabel === 'string' ? params.causeLabel.trim() : '';
  if (rawCause.length > 200) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Le libellé de la cause ne peut pas dépasser 200 caractères.',
    );
  }

  if (params.campaign) {
    assertCampaignOpen(params.campaign.status);
    return {
      campaignId: params.campaign.id,
      causeLabel: rawCause || params.campaign.name,
    };
  }

  if (!rawCause) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      'Veuillez sélectionner une campagne ouverte ou indiquer une cause libre.',
    );
  }

  return {
    campaignId: null,
    causeLabel: rawCause,
  };
}

export function assertDonationCanBeConfirmed(params: {
  status: DiayanteStatus;
  memberStatus: 'active' | 'disabled';
  campaignStatus?: DiayanteCampaignStatus | null;
}): void {
  if (params.status === 'confirmed') {
    throw new DomainError(409, 'ALREADY_CONFIRMED', 'Ce Diayante a déjà été confirmé.');
  }
  if (params.status === 'cancelled') {
    throw new DomainError(
      409,
      'ALREADY_CANCELLED',
      'Ce Diayante a été annulé et ne peut pas être confirmé.',
    );
  }
  if (params.campaignStatus === 'closed') {
    throw new DomainError(
      409,
      'CAMPAIGN_CLOSED',
      'La campagne Diayante associée est clôturée.',
    );
  }
  assertMemberActiveForDiayante(params.memberStatus);
}

export function computeDiayanteSummary(
  donations: readonly { amount: number; status: DiayanteStatus }[],
): DiayanteSummary {
  let confirmedTotal = 0;
  let confirmedCount = 0;
  let pendingTotal = 0;
  let pendingCount = 0;
  let cancelledCount = 0;

  for (const donation of donations) {
    if (donation.status === 'confirmed') {
      confirmedTotal += donation.amount;
      confirmedCount += 1;
    } else if (donation.status === 'pending') {
      pendingTotal += donation.amount;
      pendingCount += 1;
    } else if (donation.status === 'cancelled') {
      cancelledCount += 1;
    }
  }

  return {
    confirmedTotal,
    confirmedCount,
    pendingTotal,
    pendingCount,
    cancelledCount,
  };
}

export function computeMemberDiayanteSummary(
  donations: readonly { amount: number; status: DiayanteStatus }[],
): MemberDiayanteSummary {
  const full = computeDiayanteSummary(donations);
  return {
    confirmedTotal: full.confirmedTotal,
    confirmedCount: full.confirmedCount,
    pendingTotal: full.pendingTotal,
    pendingCount: full.pendingCount,
  };
}
