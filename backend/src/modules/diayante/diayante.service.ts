import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import {
  computeDiayanteSummary,
  computeMemberDiayanteSummary,
  validateCreateCampaignInput,
} from '../../domain/diayante.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import type { DiayanteRepository } from './diayante.repository.js';
import {
  parseCampaignStatusFilter,
  parseDonationStatusFilter,
  validateConfirmDonationInput,
  validateDeclarationInput,
  validateDirectDonationInput,
  type DiayanteCampaignManagerDto,
  type DiayanteCampaignPublicDto,
  type DiayanteDonationDto,
  type ListDiayanteDonationsResult,
  type MemberDiayanteResult,
} from './diayante.schemas.js';

export class DiayanteService {
  constructor(
    private readonly repo: DiayanteRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  async listCampaigns(
    actor: AuthenticatedContext,
    filters: { status?: string } = {},
  ): Promise<Array<DiayanteCampaignPublicDto | DiayanteCampaignManagerDto>> {
    const status = parseCampaignStatusFilter(filters.status);
    const campaigns = await this.repo.listCampaigns(actor.dahiraId!, status);
    const canManageFinances = actor.permissions.includes('finances:manage');

    if (canManageFinances) {
      return campaigns;
    }
    return campaigns.map(({ id, name, description, targetAmount, status: st, closedAt, createdAt }) => ({
      id,
      name,
      description,
      targetAmount,
      status: st,
      closedAt,
      createdAt,
    }));
  }

  async createCampaign(
    actor: AuthenticatedContext,
    body: Record<string, unknown>,
  ): Promise<DiayanteCampaignManagerDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateCreateCampaignInput({
      name: body.name,
      description: body.description,
      targetAmount: body.targetAmount,
    });
    const campaign = await this.repo.createCampaign({
      dahiraId: actor.dahiraId!,
      ...validated,
      createdByAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'diayante.campaign_created',
      summary: `Création campagne Diayante « ${campaign.name} »`,
      targetType: 'diayante_campaign',
      targetId: campaign.id,
      metadata: { campaignId: campaign.id, name: campaign.name, targetAmount: campaign.targetAmount },
    });
    return campaign;
  }

  async closeCampaign(
    actor: AuthenticatedContext,
    campaignId: string,
    now: Date = new Date(),
  ): Promise<DiayanteCampaignManagerDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const campaign = await this.repo.closeCampaign({
      dahiraId: actor.dahiraId!,
      campaignId,
      actorAccountId: actor.accountId,
      now,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'diayante.campaign_closed',
      summary: `Clôture campagne Diayante « ${campaign.name} »`,
      targetType: 'diayante_campaign',
      targetId: campaign.id,
      metadata: { campaignId: campaign.id },
    });
    return campaign;
  }

  async getMyDiayante(actor: AuthenticatedContext): Promise<MemberDiayanteResult> {
    if (!actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre requis.');
    }
    const donations = await this.repo.listMemberDonations(actor.dahiraId!, actor.memberId);
    const summary = computeMemberDiayanteSummary(donations);
    return { summary, donations };
  }

  async declarePromise(
    actor: AuthenticatedContext,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<DiayanteDonationDto> {
    if (!actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre requis.');
    }
    const validated = validateDeclarationInput(body);
    return this.repo.declarePromise({
      dahiraId: actor.dahiraId!,
      memberId: actor.memberId,
      amount: validated.amount,
      campaignId: validated.campaignId,
      causeLabel: validated.causeLabel,
      actorAccountId: actor.accountId,
      now,
    });
  }

  async listDonations(
    actor: AuthenticatedContext,
    filters: { status?: string; campaignId?: string } = {},
  ): Promise<ListDiayanteDonationsResult> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const status = parseDonationStatusFilter(filters.status);
    const campaignId = filters.campaignId?.trim() || undefined;

    const allDonations = await this.repo.listDonations(actor.dahiraId!, { campaignId });
    const summary = computeDiayanteSummary(allDonations);
    const donations = status
      ? allDonations.filter((d) => d.status === status)
      : allDonations;

    return { summary, donations };
  }

  async createDirectDonation(
    actor: AuthenticatedContext,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<{ donation: DiayanteDonationDto; cashEntry: CashEntryDto }> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateDirectDonationInput(body, now);
    const res = await this.repo.createDirectDonation({
      dahiraId: actor.dahiraId!,
      ...validated,
      actorAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'diayante.donation_recorded',
      summary: `Don Diayante enregistré (${res.donation.amount} FCFA)`,
      targetType: 'diayante_donation',
      targetId: res.donation.id,
      metadata: { donationId: res.donation.id, amount: res.donation.amount, causeLabel: res.donation.causeLabel },
    });
    return res;
  }

  async confirmDonation(
    actor: AuthenticatedContext,
    donationId: string,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<{ donation: DiayanteDonationDto; cashEntry: CashEntryDto }> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateConfirmDonationInput(body, now);
    const res = await this.repo.confirmDonation({
      dahiraId: actor.dahiraId!,
      donationId,
      receiptReference: validated.receiptReference,
      receivedAt: validated.receivedAt,
      actorAccountId: actor.accountId,
    });
    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'diayante.donation_confirmed',
      summary: `Confirmation promesse Diayante (${res.donation.amount} FCFA)`,
      targetType: 'diayante_donation',
      targetId: res.donation.id,
      metadata: { donationId: res.donation.id, amount: res.donation.amount, receiptReference: validated.receiptReference },
    });
    return res;
  }
}
