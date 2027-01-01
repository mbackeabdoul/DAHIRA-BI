import type { Prisma } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  computeMemberDiayanteSummary,
  type DiayanteCampaignRef,
  type DiayanteCampaignStatus,
  type DiayanteStatus,
} from '../../domain/diayante.js';
import type {
  DiayanteCampaignManagerDto,
  DiayanteDonationDto,
} from './diayante.schemas.js';

export const DONATION_INCLUDE = {
  member: {
    select: {
      id: true,
      memberNumber: true,
      status: true,
      account: { select: { fullName: true } },
    },
  },
  campaign: { select: { id: true, name: true, status: true } },
} as const;

export type DonationRow = Prisma.DiayanteDonationGetPayload<{
  include: typeof DONATION_INCLUDE;
}>;

export function mapDonationRow(row: DonationRow): DiayanteDonationDto {
  return {
    id: row.id,
    memberId: row.memberId,
    memberFullName: row.member.account.fullName,
    memberNumber: row.member.memberNumber,
    memberStatus: row.member.status as 'active' | 'disabled',
    campaignId: row.campaignId,
    campaignName: row.campaign?.name ?? null,
    causeLabel: row.causeLabel,
    amount: row.amount,
    status: row.status as DiayanteStatus,
    cashEntryId: row.cashEntryId,
    receiptReference: row.receiptReference,
    declaredAt: row.declaredAt,
    confirmedAt: row.confirmedAt,
    cancelledAt: row.cancelledAt,
    cancellationReason: row.cancellationReason,
  };
}

export function mapCampaignWithAggregates(row: {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  status: string;
  closedAt: Date | null;
  createdAt: Date;
  donations: Array<{ amount: number; status: string }>;
}): DiayanteCampaignManagerDto {
  const agg = computeMemberDiayanteSummary(
    row.donations.map((d) => ({ amount: d.amount, status: d.status as DiayanteStatus })),
  );
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetAmount: row.targetAmount,
    status: row.status as DiayanteCampaignStatus,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    ...agg,
  };
}

export async function findCampaignRefTx(
  tx: Prisma.TransactionClient,
  dahiraId: string,
  campaignId: string | null,
): Promise<DiayanteCampaignRef | null> {
  if (!campaignId) return null;
  const campaign = await tx.diayanteCampaign.findFirst({
    where: { id: campaignId, dahiraId },
    select: { id: true, name: true, status: true },
  });
  if (!campaign) {
    throw new DomainError(404, 'NOT_FOUND', 'Campagne Diayante introuvable.');
  }
  return {
    id: campaign.id,
    name: campaign.name,
    status: campaign.status as DiayanteCampaignStatus,
  };
}
