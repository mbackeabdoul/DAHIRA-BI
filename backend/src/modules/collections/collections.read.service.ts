import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import {
  computeCollectionProgress,
  computeParticipantStatus,
  type CollectionPaymentStatus,
  type CollectionStatus,
} from '../../domain/collections.js';
import type { EventStatus, EventType } from '../../domain/events.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  CollectionFullRecord,
  CollectionsRepository,
  MemberBasicRecord,
} from './collections.repository.js';
import {
  parseCollectionStatusFilter,
  parseParticipantStatusFilter,
  type CollectionDetailDto,
  type CollectionParticipantDetailDto,
  type CollectionSummaryDto,
  type MemberCollectionItemDto,
} from './collections.schemas.js';

export function resolveCollectionParticipants(
  collection: CollectionFullRecord,
  activeMembers: readonly MemberBasicRecord[],
): MemberBasicRecord[] {
  const byId = new Map<string, MemberBasicRecord>();
  if (collection.scope === 'all_active' && collection.status === 'open') {
    for (const m of activeMembers) {
      byId.set(m.id, m);
    }
  }
  for (const p of collection.participants) {
    byId.set(p.id, p);
  }
  return [...byId.values()];
}

export function buildCollectionComputed(
  collection: CollectionFullRecord,
  activeMembers: readonly MemberBasicRecord[],
) {
  const resolvedParticipants = resolveCollectionParticipants(collection, activeMembers);
  const memberById = new Map(resolvedParticipants.map((m) => [m.id, m]));

  const progress = computeCollectionProgress({
    targetAmount: collection.targetAmount,
    amountPerMember: collection.amountPerMember,
    participants: resolvedParticipants.map((m) => ({
      memberId: m.id,
      memberStatus: m.status,
    })),
    payments: collection.payments.map((p) => ({
      memberId: p.memberId,
      amount: p.amount,
      status: p.status,
    })),
    collectionStatus: collection.status,
  });

  const summaryDto: CollectionSummaryDto = {
    id: collection.id,
    name: collection.name,
    description: collection.description,
    targetAmount: collection.targetAmount,
    amountPerMember: collection.amountPerMember,
    effectiveTargetAmount: progress.effectiveTargetAmount,
    dueDate: collection.dueDate,
    isMandatory: collection.isMandatory,
    scope: collection.scope,
    status: collection.status,
    totalCollected: progress.totalCollected,
    remainingAmount: progress.remainingAmount,
    progressPercent: progress.progressPercent,
    paidParticipantsCount: progress.paidParticipantsCount,
    activeParticipantsCount: progress.activeParticipantsCount,
    event: collection.event,
    closedAt: collection.closedAt,
    createdAt: collection.createdAt,
  };

  const participantDtos: CollectionParticipantDetailDto[] = progress.participants.map((p) => {
    const member = memberById.get(p.memberId)!;
    return {
      memberId: p.memberId,
      fullName: member.fullName,
      memberNumber: member.memberNumber,
      memberStatus: p.memberStatus,
      expectedAmount: p.expectedAmount,
      paidAmount: p.paidAmount,
      remainingAmount: p.remainingAmount,
      status: p.status,
    };
  });

  return { summaryDto, progress, participantDtos };
}

export class CollectionsReadService {
  constructor(private readonly repo: CollectionsRepository) {}

  async listCollections(
    actor: AuthenticatedContext,
    filters: { status?: string } = {},
  ): Promise<CollectionSummaryDto[]> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const status = parseCollectionStatusFilter(filters.status);
    const { collections, activeMembers } = await this.repo.listCollections(actor.dahiraId!, status);
    return collections.map((col) => buildCollectionComputed(col, activeMembers).summaryDto);
  }

  async getCollectionDetail(
    actor: AuthenticatedContext,
    collectionId: string,
    filters: { participantStatus?: string } = {},
  ): Promise<CollectionDetailDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const participantStatus = parseParticipantStatusFilter(filters.participantStatus);

    const found = await this.repo.findCollectionById(actor.dahiraId!, collectionId);
    if (!found) {
      throw new DomainError(404, 'NOT_FOUND', 'Collecte introuvable.');
    }

    const { summaryDto, progress, participantDtos } = buildCollectionComputed(
      found.collection,
      found.activeMembers,
    );

    const participants = participantStatus
      ? participantDtos.filter((p) => p.status === participantStatus)
      : participantDtos;

    return {
      collection: summaryDto,
      summary: progress.summary,
      participants,
      payments: found.collection.payments,
    };
  }

  async getMyCollections(actor: AuthenticatedContext): Promise<MemberCollectionItemDto[]> {
    if (!actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre requis.');
    }

    const rows = await this.repo.listForMember(actor.dahiraId!, actor.memberId);
    return rows.map((row) => {
      const myPaidAmount = row.payments
        .filter((p) => p.status === 'active')
        .reduce((acc, p) => acc + p.amount, 0);
      const myRemainingAmount =
        row.amountPerMember !== null ? Math.max(0, row.amountPerMember - myPaidAmount) : 0;
      const myStatus = computeParticipantStatus({
        expectedAmount: row.amountPerMember,
        paidAmount: myPaidAmount,
      });

      return {
        id: row.id,
        name: row.name,
        description: row.description,
        dueDate: row.dueDate,
        isMandatory: row.isMandatory,
        status: row.status as CollectionStatus,
        amountPerMember: row.amountPerMember,
        myPaidAmount,
        myRemainingAmount,
        myStatus,
        event: row.event
          ? {
              id: row.event.id,
              title: row.event.title,
              type: row.event.type as EventType,
              status: row.event.status as EventStatus,
              startsAt: row.event.startsAt,
            }
          : null,
        payments: row.payments.map((p) => ({
          id: p.id,
          amount: p.amount,
          receiptReference: p.receiptReference,
          paidAt: p.paidAt,
          status: p.status as CollectionPaymentStatus,
          cancelledAt: p.cancelledAt,
          cancellationReason: p.cancellationReason,
        })),
      };
    });
  }
}
