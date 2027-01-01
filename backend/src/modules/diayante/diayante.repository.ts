import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  assertCampaignCanClose,
  assertDonationCanBeConfirmed,
  assertMemberActiveForDiayante,
  resolveDiayanteCause,
  type DiayanteCampaignStatus,
  type DiayanteStatus,
} from '../../domain/diayante.js';
import { acquireFinanceLock } from '../../infrastructure/finance-lock.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import { CASH_ENTRY_INCLUDE, mapCashEntry } from '../cash/cash-entry-mapper.js';
import {
  DONATION_INCLUDE,
  findCampaignRefTx,
  mapCampaignWithAggregates,
  mapDonationRow,
} from './diayante-mapper.js';
import type {
  DiayanteCampaignManagerDto,
  DiayanteDonationDto,
} from './diayante.schemas.js';

function handleReceiptDuplicate(error: unknown): never {
  if (isPrismaUniqueTarget(error, 'receipt_reference', 'receiptReference')) {
    throw new DomainError(
      409,
      'RECEIPT_REFERENCE_ALREADY_EXISTS',
      'Cette référence de reçu est déjà utilisée dans cette dahira.',
    );
  }
  throw error;
}

export class DiayanteRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listCampaigns(dahiraId: string, status?: DiayanteCampaignStatus) {
    const rows = await this.prisma.diayanteCampaign.findMany({
      where: { dahiraId, ...(status ? { status } : {}) },
      include: { donations: { select: { amount: true, status: true } } },
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(mapCampaignWithAggregates);
  }

  async createCampaign(input: {
    dahiraId: string;
    name: string;
    description: string | null;
    targetAmount: number | null;
    createdByAccountId: string;
  }): Promise<DiayanteCampaignManagerDto> {
    const created = await this.prisma.diayanteCampaign.create({
      data: {
        dahiraId: input.dahiraId,
        name: input.name,
        description: input.description,
        targetAmount: input.targetAmount,
        status: 'open',
        createdByAccountId: input.createdByAccountId,
      },
      include: { donations: { select: { amount: true, status: true } } },
    });
    return mapCampaignWithAggregates(created);
  }

  async closeCampaign(input: {
    dahiraId: string;
    campaignId: string;
    actorAccountId: string;
    now: Date;
  }): Promise<DiayanteCampaignManagerDto> {
    return this.prisma.$transaction(async (tx) => {
      await acquireFinanceLock(tx, input.dahiraId);

      const campaign = await tx.diayanteCampaign.findFirst({
        where: { id: input.campaignId, dahiraId: input.dahiraId },
      });
      if (!campaign) throw new DomainError(404, 'NOT_FOUND', 'Campagne Diayante introuvable.');
      assertCampaignCanClose(campaign.status as DiayanteCampaignStatus);

      const updated = await tx.diayanteCampaign.update({
        where: { id: campaign.id },
        data: { status: 'closed', closedAt: input.now, closedByAccountId: input.actorAccountId },
        include: { donations: { select: { amount: true, status: true } } },
      });
      return mapCampaignWithAggregates(updated);
    });
  }

  async listDonations(dahiraId: string, filters: { campaignId?: string } = {}) {
    const rows = await this.prisma.diayanteDonation.findMany({
      where: { dahiraId, ...(filters.campaignId ? { campaignId: filters.campaignId } : {}) },
      include: DONATION_INCLUDE,
      orderBy: [{ declaredAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(mapDonationRow);
  }

  async listMemberDonations(dahiraId: string, memberId: string) {
    const rows = await this.prisma.diayanteDonation.findMany({
      where: { dahiraId, memberId },
      include: { campaign: { select: { name: true } } },
      orderBy: [{ declaredAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => ({
      id: row.id,
      campaignId: row.campaignId,
      campaignName: row.campaign?.name ?? null,
      causeLabel: row.causeLabel,
      amount: row.amount,
      status: row.status as DiayanteStatus,
      receiptReference: row.receiptReference,
      declaredAt: row.declaredAt,
      confirmedAt: row.confirmedAt,
      cancelledAt: row.cancelledAt,
      cancellationReason: row.cancellationReason,
    }));
  }

  async declarePromise(input: {
    dahiraId: string;
    memberId: string;
    amount: number;
    campaignId: string | null;
    causeLabel?: unknown;
    actorAccountId: string;
    now: Date;
  }): Promise<DiayanteDonationDto> {
    return this.prisma.$transaction(async (tx) => {
      await acquireFinanceLock(tx, input.dahiraId);

      const member = await tx.member.findFirst({
        where: { id: input.memberId, dahiraId: input.dahiraId },
        select: { id: true, status: true },
      });
      if (!member) throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
      assertMemberActiveForDiayante(member.status as 'active' | 'disabled');

      const campaignRef = await findCampaignRefTx(tx, input.dahiraId, input.campaignId);
      const resolved = resolveDiayanteCause({ campaign: campaignRef, causeLabel: input.causeLabel });

      const created = await tx.diayanteDonation.create({
        data: {
          dahiraId: input.dahiraId,
          campaignId: resolved.campaignId,
          causeLabel: resolved.causeLabel,
          memberId: member.id,
          amount: input.amount,
          status: 'pending',
          cashEntryId: null,
          receiptReference: null,
          declaredAt: input.now,
          createdByAccountId: input.actorAccountId,
        },
        include: DONATION_INCLUDE,
      });

      return mapDonationRow(created);
    });
  }

  async createDirectDonation(input: {
    dahiraId: string;
    memberId: string;
    amount: number;
    receiptReference: string;
    campaignId: string | null;
    causeLabel?: unknown;
    receivedAt: Date;
    actorAccountId: string;
  }): Promise<{ donation: DiayanteDonationDto; cashEntry: CashEntryDto }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await acquireFinanceLock(tx, input.dahiraId);

        const member = await tx.member.findFirst({
          where: { id: input.memberId, dahiraId: input.dahiraId },
          include: { account: { select: { fullName: true } } },
        });
        if (!member) throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
        assertMemberActiveForDiayante(member.status as 'active' | 'disabled');

        const campaignRef = await findCampaignRefTx(tx, input.dahiraId, input.campaignId);
        const resolved = resolveDiayanteCause({ campaign: campaignRef, causeLabel: input.causeLabel });

        const cashCreated = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'in',
            entryType: 'diayante',
            category: null,
            amount: input.amount,
            label: `Diayante (${resolved.causeLabel}) — ${member.account.fullName}`,
            receiptReference: input.receiptReference,
            occurredAt: input.receivedAt,
            createdByAccountId: input.actorAccountId,
          },
        });

        const donation = await tx.diayanteDonation.create({
          data: {
            dahiraId: input.dahiraId,
            campaignId: resolved.campaignId,
            causeLabel: resolved.causeLabel,
            memberId: member.id,
            amount: input.amount,
            status: 'confirmed',
            cashEntryId: cashCreated.id,
            receiptReference: input.receiptReference,
            declaredAt: input.receivedAt,
            confirmedAt: input.receivedAt,
            confirmedByAccountId: input.actorAccountId,
            createdByAccountId: input.actorAccountId,
          },
          include: DONATION_INCLUDE,
        });

        const cashFull = await tx.cashEntry.findUniqueOrThrow({
          where: { id: cashCreated.id },
          include: CASH_ENTRY_INCLUDE,
        });
        return { donation: mapDonationRow(donation), cashEntry: mapCashEntry(cashFull) };
      });
    } catch (error) {
      handleReceiptDuplicate(error);
    }
  }

  async confirmDonation(input: {
    dahiraId: string;
    donationId: string;
    receiptReference: string;
    receivedAt: Date;
    actorAccountId: string;
  }): Promise<{ donation: DiayanteDonationDto; cashEntry: CashEntryDto }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await acquireFinanceLock(tx, input.dahiraId);

        const target = await tx.diayanteDonation.findFirst({
          where: { id: input.donationId, dahiraId: input.dahiraId },
          include: DONATION_INCLUDE,
        });
        if (!target) throw new DomainError(404, 'NOT_FOUND', 'Don Diayante introuvable.');

        assertDonationCanBeConfirmed({
          status: target.status as DiayanteStatus,
          memberStatus: target.member.status as 'active' | 'disabled',
          campaignStatus: (target.campaign?.status as DiayanteCampaignStatus | undefined) ?? null,
        });

        const cashCreated = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'in',
            entryType: 'diayante',
            category: null,
            amount: target.amount,
            label: `Diayante (${target.causeLabel}) — ${target.member.account.fullName}`,
            receiptReference: input.receiptReference,
            occurredAt: input.receivedAt,
            createdByAccountId: input.actorAccountId,
          },
        });

        const updated = await tx.diayanteDonation.update({
          where: { id: target.id },
          data: {
            status: 'confirmed',
            cashEntryId: cashCreated.id,
            receiptReference: input.receiptReference,
            confirmedAt: input.receivedAt,
            confirmedByAccountId: input.actorAccountId,
          },
          include: DONATION_INCLUDE,
        });

        const cashFull = await tx.cashEntry.findUniqueOrThrow({
          where: { id: cashCreated.id },
          include: CASH_ENTRY_INCLUDE,
        });
        return { donation: mapDonationRow(updated), cashEntry: mapCashEntry(cashFull) };
      });
    } catch (error) {
      handleReceiptDuplicate(error);
    }
  }
}
