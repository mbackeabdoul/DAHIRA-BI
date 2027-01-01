import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import { validateCreateCollectionInput } from '../../domain/collections.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { CollectionsEventRepository } from './collections-event.repository.js';
import { buildCollectionComputed } from './collections.read.service.js';
import type { CollectionsRepository } from './collections.repository.js';
import {
  parseOptionalEventId,
  validateRecordCollectionPaymentInput,
  type CollectionSummaryDto,
  type RecordCollectionPaymentResult,
} from './collections.schemas.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CollectionsWriteService {
  constructor(
    private readonly repo: CollectionsRepository,
    private readonly eventRepo?: CollectionsEventRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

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
    const eventId = parseOptionalEventId(body.eventId);

    const { collection, activeMembers } = await this.repo.createCollection({
      dahiraId: actor.dahiraId!,
      ...validated,
      eventId,
      createdByAccountId: actor.accountId,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'collection.created',
      summary: `Création de la collecte « ${collection.name} »`,
      targetType: 'collection',
      targetId: collection.id,
      metadata: { collectionId: collection.id, name: collection.name, eventId },
    });

    return buildCollectionComputed(collection, activeMembers).summaryDto;
  }

  async updateCollectionEvent(
    actor: AuthenticatedContext,
    collectionId: string,
    body: Record<string, unknown>,
  ): Promise<CollectionSummaryDto> {
    assertHasPermission(actor.permissions, 'finances:manage');
    if (!UUID_REGEX.test(collectionId.trim())) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de collecte invalide.');
    }
    if (!('eventId' in body)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le champ eventId est obligatoire.');
    }
    const eventId = body.eventId === null ? null : parseOptionalEventId(body.eventId);
    if (body.eventId !== null && eventId === null) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant d’événement invalide.');
    }
    if (!this.eventRepo) {
      throw new DomainError(500, 'INTERNAL_ERROR', 'Service de rattachement événement indisponible.');
    }

    const { collection, activeMembers } = await this.eventRepo.updateCollectionEvent({
      dahiraId: actor.dahiraId!,
      collectionId: collectionId.trim(),
      eventId,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'collection.event_linked',
      summary: eventId
        ? `Rattachement de la collecte « ${collection.name} » à un événement`
        : `Détachement de la collecte « ${collection.name} » de son événement`,
      targetType: 'collection',
      targetId: collection.id,
      metadata: { collectionId: collection.id, eventId },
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

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'collection.payment_recorded',
      summary: `Paiement collecte « ${summaryDto.name} » (${validated.amount} FCFA)`,
      targetType: 'collection_payment',
      targetId: res.payment.id,
      metadata: {
        collectionId,
        memberId: validated.memberId,
        amount: validated.amount,
        receiptReference: validated.receiptReference,
      },
    });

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

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'finances',
      action: 'collection.closed',
      summary: `Clôture de la collecte « ${closed.name} »`,
      targetType: 'collection',
      targetId: closed.id,
      metadata: { collectionId: closed.id },
    });

    return buildCollectionComputed(closed, []).summaryDto;
  }
}
