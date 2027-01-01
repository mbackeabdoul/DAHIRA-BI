import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import {
  assertCollectionCanClose,
  assertCollectionOpenForPayment,
  assertMemberActiveForCollection,
  assertMemberInCollectionScope,
  type CollectionPaymentStatus,
  type CollectionScope,
  type CollectionStatus,
} from '../../domain/collections.js';
import { acquireFinanceLock } from '../../infrastructure/finance-lock.js';
import { isPrismaUniqueTarget } from '../auth/prisma-auth.repository.js';
import type { CashEntryDto } from '../cash/cash.repository.js';
import { CASH_ENTRY_INCLUDE, mapCashEntry } from '../cash/cash-entry-mapper.js';
import { assertEventAvailableForCollectionLink } from './collections-event.repository.js';
import {
  COLLECTION_EVENT_SELECT,
  COLLECTION_INCLUDE,
  listActiveMembers,
  mapCollectionRow,
  type CollectionFullRecord,
  type MemberBasicRecord,
} from './collections-mapper.js';
import type { CollectionPaymentDto } from './collections.schemas.js';

export type { CollectionFullRecord, MemberBasicRecord };

export class CollectionsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listCollections(dahiraId: string, status?: CollectionStatus) {
    const [rows, activeMembers] = await Promise.all([
      this.prisma.collection.findMany({
        where: { dahiraId, ...(status ? { status } : {}) },
        include: COLLECTION_INCLUDE,
        orderBy: [{ createdAt: 'desc' }],
      }),
      listActiveMembers(this.prisma, dahiraId),
    ]);
    return { collections: rows.map(mapCollectionRow), activeMembers };
  }

  async findCollectionById(dahiraId: string, collectionId: string) {
    const row = await this.prisma.collection.findFirst({
      where: { id: collectionId, dahiraId },
      include: COLLECTION_INCLUDE,
    });
    if (!row) return null;
    const activeMembers =
      row.scope === 'all_active' && row.status === 'open'
        ? await listActiveMembers(this.prisma, dahiraId)
        : [];
    return { collection: mapCollectionRow(row), activeMembers };
  }

  async listForMember(dahiraId: string, memberId: string) {
    return this.prisma.collection.findMany({
      where: {
        dahiraId,
        OR: [
          { status: 'open', scope: 'all_active' },
          { participants: { some: { memberId } } },
          { payments: { some: { memberId } } },
        ],
      },
      include: {
        event: { select: COLLECTION_EVENT_SELECT },
        payments: {
          where: { memberId },
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async createCollection(input: {
    dahiraId: string;
    name: string;
    description: string | null;
    targetAmount: number | null;
    amountPerMember: number | null;
    dueDate: Date | null;
    isMandatory: boolean;
    scope: CollectionScope;
    participantMemberIds: string[];
    eventId?: string | null;
    createdByAccountId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      if (input.eventId) {
        await assertEventAvailableForCollectionLink(tx, input.dahiraId, input.eventId);
      }
      if (input.scope === 'selected') {
        const members = await tx.member.findMany({
          where: { dahiraId: input.dahiraId, id: { in: input.participantMemberIds } },
          select: { id: true, status: true },
        });
        if (members.length !== input.participantMemberIds.length) {
          throw new DomainError(
            404,
            'NOT_FOUND',
            'Un ou plusieurs membres sélectionnés sont introuvables.',
          );
        }
        for (const m of members) {
          assertMemberActiveForCollection(m.status as 'active' | 'disabled');
        }
      }

      const created = await tx.collection.create({
        data: {
          dahiraId: input.dahiraId,
          eventId: input.eventId ?? null,
          name: input.name,
          description: input.description,
          targetAmount: input.targetAmount,
          amountPerMember: input.amountPerMember,
          dueDate: input.dueDate,
          isMandatory: input.isMandatory,
          scope: input.scope,
          status: 'open',
          createdByAccountId: input.createdByAccountId,
          ...(input.scope === 'selected'
            ? {
                participants: {
                  create: input.participantMemberIds.map((memberId) => ({
                    dahiraId: input.dahiraId,
                    memberId,
                  })),
                },
              }
            : {}),
        },
        include: COLLECTION_INCLUDE,
      });

      const activeMembers =
        input.scope === 'all_active' ? await listActiveMembers(tx, input.dahiraId) : [];
      return { collection: mapCollectionRow(created), activeMembers };
    });
  }

  async recordPayment(input: {
    dahiraId: string;
    collectionId: string;
    memberId: string;
    amount: number;
    receiptReference: string;
    paidAt: Date;
    actorAccountId: string;
  }): Promise<{
    payment: CollectionPaymentDto;
    cashEntry: CashEntryDto;
    collection: CollectionFullRecord;
    activeMembers: MemberBasicRecord[];
  }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await acquireFinanceLock(tx, input.dahiraId);

        const col = await tx.collection.findFirst({
          where: { id: input.collectionId, dahiraId: input.dahiraId },
          include: { participants: { select: { memberId: true } } },
        });
        if (!col) throw new DomainError(404, 'NOT_FOUND', 'Collecte introuvable.');
        assertCollectionOpenForPayment(col.status as CollectionStatus);

        const member = await tx.member.findFirst({
          where: { id: input.memberId, dahiraId: input.dahiraId },
          include: { account: { select: { fullName: true } } },
        });
        if (!member) throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
        assertMemberActiveForCollection(member.status as 'active' | 'disabled');

        assertMemberInCollectionScope({
          scope: col.scope as CollectionScope,
          memberId: member.id,
          participantMemberIds: new Set(col.participants.map((p) => p.memberId)),
        });

        const cashCreated = await tx.cashEntry.create({
          data: {
            dahiraId: input.dahiraId,
            direction: 'in',
            entryType: 'collection',
            category: null,
            amount: input.amount,
            label: `Collecte ${col.name} — ${member.account.fullName}`,
            receiptReference: input.receiptReference,
            occurredAt: input.paidAt,
            createdByAccountId: input.actorAccountId,
          },
        });

        const payment = await tx.collectionPayment.create({
          data: {
            dahiraId: input.dahiraId,
            collectionId: col.id,
            memberId: member.id,
            cashEntryId: cashCreated.id,
            amount: input.amount,
            receiptReference: input.receiptReference,
            paidAt: input.paidAt,
            status: 'active',
            createdByAccountId: input.actorAccountId,
          },
        });

        const [cashFull, updatedCol, activeMembers] = await Promise.all([
          tx.cashEntry.findUniqueOrThrow({
            where: { id: cashCreated.id },
            include: CASH_ENTRY_INCLUDE,
          }),
          tx.collection.findUniqueOrThrow({ where: { id: col.id }, include: COLLECTION_INCLUDE }),
          col.scope === 'all_active' ? listActiveMembers(tx, input.dahiraId) : Promise.resolve([]),
        ]);

        return {
          payment: {
            id: payment.id,
            memberId: payment.memberId,
            memberFullName: member.account.fullName,
            memberNumber: member.memberNumber,
            cashEntryId: payment.cashEntryId,
            amount: payment.amount,
            receiptReference: payment.receiptReference,
            paidAt: payment.paidAt,
            status: payment.status as CollectionPaymentStatus,
            cancelledAt: payment.cancelledAt,
            cancellationReason: payment.cancellationReason,
          },
          cashEntry: mapCashEntry(cashFull),
          collection: mapCollectionRow(updatedCol),
          activeMembers,
        };
      });
    } catch (error) {
      if (isPrismaUniqueTarget(error, 'receipt_reference', 'receiptReference')) {
        throw new DomainError(
          409,
          'RECEIPT_REFERENCE_ALREADY_EXISTS',
          'Cette référence de reçu est déjà utilisée dans cette dahira.',
        );
      }
      throw error;
    }
  }

  async closeCollection(input: {
    dahiraId: string;
    collectionId: string;
    actorAccountId: string;
    now: Date;
  }) {
    return this.prisma.$transaction(async (tx) => {
      await acquireFinanceLock(tx, input.dahiraId);

      const col = await tx.collection.findFirst({
        where: { id: input.collectionId, dahiraId: input.dahiraId },
        include: { payments: { select: { memberId: true } } },
      });
      if (!col) throw new DomainError(404, 'NOT_FOUND', 'Collecte introuvable.');
      assertCollectionCanClose(col.status as CollectionStatus);

      if (col.scope === 'all_active') {
        const activeMembers = await tx.member.findMany({
          where: { dahiraId: input.dahiraId, status: 'active' },
          select: { id: true },
        });
        const snapshotIds = new Set<string>(activeMembers.map((m) => m.id));
        for (const p of col.payments) snapshotIds.add(p.memberId);
        if (snapshotIds.size > 0) {
          await tx.collectionParticipant.createMany({
            data: [...snapshotIds].map((memberId) => ({
              collectionId: col.id,
              memberId,
              dahiraId: input.dahiraId,
            })),
            skipDuplicates: true,
          });
        }
      }

      const closed = await tx.collection.update({
        where: { id: col.id },
        data: { status: 'closed', closedAt: input.now, closedByAccountId: input.actorAccountId },
        include: COLLECTION_INCLUDE,
      });

      return mapCollectionRow(closed);
    });
  }
}
