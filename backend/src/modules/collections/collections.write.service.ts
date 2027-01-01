import { assertHasPermission } from '../../domain/access-control.js';
import { validateCreateCollectionInput } from '../../domain/collections.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import { buildCollectionComputed } from './collections.read.service.js';
import type { CollectionsRepository } from './collections.repository.js';
import {
  validateRecordCollectionPaymentInput,
  type CollectionSummaryDto,
  type RecordCollectionPaymentResult,
} from './collections.schemas.js';

export class CollectionsWriteService {
  constructor(private readonly repo: CollectionsRepository) {}

  async createCollection(
    actor: AuthenticatedContext,
    body: Record<string, unknown>,
  ): Promise<CollectionSummaryDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateCreateCollectionInput({
      name: body.name,
      description: body.description,
      targetAmount: body.targetAmount,
      amountPerMember: body.amountPerMember,
      dueDate: body.dueDate,
      isMandatory: body.isMandatory,
      scope: body.scope,
      participantMemberIds: body.participantMemberIds,
    });

    const { collection, activeMembers } = await this.repo.createCollection({
      dahiraId: actor.dahiraId!,
      ...validated,
      createdByAccountId: actor.accountId,
    });

    return buildCollectionComputed(collection, activeMembers).summaryDto;
  }

  async recordPayment(
    actor: AuthenticatedContext,
    collectionId: string,
    body: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<RecordCollectionPaymentResult> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const validated = validateRecordCollectionPaymentInput(body, now);

    const res = await this.repo.recordPayment({
      dahiraId: actor.dahiraId!,
      collectionId,
      memberId: validated.memberId,
      amount: validated.amount,
      receiptReference: validated.receiptReference,
      paidAt: validated.paidAt,
      actorAccountId: actor.accountId,
    });

    const { summaryDto } = buildCollectionComputed(res.collection, res.activeMembers);

    return {
      payment: res.payment,
      cashEntry: res.cashEntry,
      collectionProgress: {
        totalCollected: summaryDto.totalCollected,
        remainingAmount: summaryDto.remainingAmount,
        progressPercent: summaryDto.progressPercent,
      },
    };
  }

  async closeCollection(
    actor: AuthenticatedContext,
    collectionId: string,
    now: Date = new Date(),
  ): Promise<CollectionSummaryDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    const closed = await this.repo.closeCollection({
      dahiraId: actor.dahiraId!,
      collectionId,
      actorAccountId: actor.accountId,
      now,
    });

    return buildCollectionComputed(closed, []).summaryDto;
  }
}
