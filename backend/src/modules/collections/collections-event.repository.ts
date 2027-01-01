import type { Prisma, PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import { assertEventScheduled, type EventStatus } from '../../domain/events.js';
import {
  COLLECTION_INCLUDE,
  listActiveMembers,
  mapCollectionRow,
  type CollectionFullRecord,
  type MemberBasicRecord,
} from './collections-mapper.js';

export async function assertEventAvailableForCollectionLink(
  db: PrismaClient | Prisma.TransactionClient,
  dahiraId: string,
  eventId: string,
): Promise<void> {
  const event = await db.event.findFirst({
    where: { id: eventId, dahiraId },
    select: { id: true, status: true },
  });
  if (!event) {
    throw new DomainError(404, 'NOT_FOUND', 'Événement introuvable.');
  }
  assertEventScheduled(event.status as EventStatus);
}

export class CollectionsEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async updateCollectionEvent(input: {
    dahiraId: string;
    collectionId: string;
    eventId: string | null;
  }): Promise<{
    collection: CollectionFullRecord;
    activeMembers: MemberBasicRecord[];
  }> {
    return this.prisma.$transaction(async (tx) => {
      const col = await tx.collection.findFirst({
        where: { id: input.collectionId, dahiraId: input.dahiraId },
        select: { id: true, status: true, scope: true },
      });
      if (!col) {
        throw new DomainError(404, 'NOT_FOUND', 'Collecte introuvable.');
      }
      if (col.status !== 'open') {
        throw new DomainError(
          409,
          'COLLECTION_CLOSED',
          'Cette collecte est clôturée et ne peut plus être rattachée ou détachée d’un événement.',
        );
      }

      if (input.eventId !== null) {
        await assertEventAvailableForCollectionLink(tx, input.dahiraId, input.eventId);
      }

      const updated = await tx.collection.update({
        where: { id: col.id },
        data: { eventId: input.eventId },
        include: COLLECTION_INCLUDE,
      });

      const activeMembers =
        col.scope === 'all_active' ? await listActiveMembers(tx, input.dahiraId) : [];

      return {
        collection: mapCollectionRow(updated),
        activeMembers,
      };
    });
  }
}
