import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  CollectionPaymentStatus,
  CollectionScope,
  CollectionStatus,
} from '../../domain/collections.js';
import type { EventStatus, EventType } from '../../domain/events.js';
import type { CollectionLinkedEventDto, CollectionPaymentDto } from './collections.schemas.js';

export interface MemberBasicRecord {
  id: string;
  fullName: string;
  memberNumber: string;
  status: 'active' | 'disabled';
}

export interface CollectionFullRecord {
  id: string;
  name: string;
  description: string | null;
  targetAmount: number | null;
  amountPerMember: number | null;
  dueDate: Date | null;
  isMandatory: boolean;
  scope: CollectionScope;
  status: CollectionStatus;
  event: CollectionLinkedEventDto | null;
  closedAt: Date | null;
  createdAt: Date;
  participants: MemberBasicRecord[];
  payments: CollectionPaymentDto[];
}

export const COLLECTION_EVENT_SELECT = {
  id: true,
  title: true,
  type: true,
  status: true,
  startsAt: true,
} as const;

export const COLLECTION_INCLUDE = {
  event: { select: COLLECTION_EVENT_SELECT },
  participants: {
    include: {
      member: {
        select: {
          id: true,
          memberNumber: true,
          status: true,
          account: { select: { fullName: true } },
        },
      },
    },
  },
  payments: {
    include: {
      member: {
        select: {
          id: true,
          memberNumber: true,
          status: true,
          account: { select: { fullName: true } },
        },
      },
    },
    orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
  },
} satisfies Prisma.CollectionInclude;

export type CollectionRow = Prisma.CollectionGetPayload<{ include: typeof COLLECTION_INCLUDE }>;

export function mapMemberRow(m: {
  id: string;
  memberNumber: string;
  status: string;
  account: { fullName: string };
}): MemberBasicRecord {
  return {
    id: m.id,
    fullName: m.account.fullName,
    memberNumber: m.memberNumber,
    status: m.status as 'active' | 'disabled',
  };
}

export function mapCollectionRow(row: CollectionRow): CollectionFullRecord {
  const byId = new Map<string, MemberBasicRecord>();
  for (const p of row.participants) {
    byId.set(p.member.id, mapMemberRow(p.member));
  }
  const payments: CollectionPaymentDto[] = row.payments.map((pay) => {
    if (!byId.has(pay.member.id)) {
      byId.set(pay.member.id, mapMemberRow(pay.member));
    }
    return {
      id: pay.id,
      memberId: pay.memberId,
      memberFullName: pay.member.account.fullName,
      memberNumber: pay.member.memberNumber,
      cashEntryId: pay.cashEntryId,
      amount: pay.amount,
      receiptReference: pay.receiptReference,
      paidAt: pay.paidAt,
      status: pay.status as CollectionPaymentStatus,
      cancelledAt: pay.cancelledAt,
      cancellationReason: pay.cancellationReason,
    };
  });

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetAmount: row.targetAmount,
    amountPerMember: row.amountPerMember,
    dueDate: row.dueDate,
    isMandatory: row.isMandatory,
    scope: row.scope as CollectionScope,
    status: row.status as CollectionStatus,
    event: row.event
      ? {
          id: row.event.id,
          title: row.event.title,
          type: row.event.type as EventType,
          status: row.event.status as EventStatus,
          startsAt: row.event.startsAt,
        }
      : null,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    participants: [...byId.values()],
    payments,
  };
}

export async function listActiveMembers(
  db: PrismaClient | Prisma.TransactionClient,
  dahiraId: string,
): Promise<MemberBasicRecord[]> {
  const rows = await db.member.findMany({
    where: { dahiraId, status: 'active' },
    select: {
      id: true,
      memberNumber: true,
      status: true,
      account: { select: { fullName: true } },
    },
    orderBy: [{ createdAt: 'asc' }],
  });
  return rows.map(mapMemberRow);
}
