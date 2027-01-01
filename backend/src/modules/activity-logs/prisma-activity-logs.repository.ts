import { Prisma, type PrismaClient } from '@prisma/client';
import type { ActivityCategory } from '../../domain/activity-log.js';
import type {
  ActivityLogItemDto,
  ActivityLogsRepository,
  CreateActivityLogRecordInput,
  ListActivityLogsQuery,
  ListActivityLogsResult,
} from './activity-logs.repository.js';

export class PrismaActivityLogsRepository implements ActivityLogsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateActivityLogRecordInput): Promise<void> {
    await this.prisma.activityLog.create({
      data: {
        dahiraId: input.dahiraId,
        actorAccountId: input.actorAccountId,
        category: input.category,
        action: input.action,
        summary: input.summary,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        metadata:
          input.metadata === undefined || input.metadata === null
            ? Prisma.DbNull
            : (input.metadata as Prisma.InputJsonValue),
      },
    });
  }

  async list(query: ListActivityLogsQuery): Promise<ListActivityLogsResult> {
    const where: Prisma.ActivityLogWhereInput = {
      dahiraId: query.dahiraId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.actorAccountId ? { actorAccountId: query.actorAccountId } : {}),
      ...(query.fromDate || query.toDate
        ? {
            createdAt: {
              ...(query.fromDate ? { gte: query.fromDate } : {}),
              ...(query.toDate ? { lte: query.toDate } : {}),
            },
          }
        : {}),
    };

    const [total, rows] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        select: {
          id: true,
          category: true,
          action: true,
          summary: true,
          targetType: true,
          targetId: true,
          metadata: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              fullName: true,
              accountType: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit,
        skip: query.offset,
      }),
    ]);

    const items: ActivityLogItemDto[] = rows.map((row) => ({
      id: row.id,
      category: row.category as ActivityCategory,
      action: row.action,
      summary: row.summary,
      targetType: row.targetType,
      targetId: row.targetId,
      metadata:
        row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : null,
      actor: {
        id: row.actor.id,
        fullName: row.actor.fullName,
        accountType: row.actor.accountType,
      },
      createdAt: row.createdAt,
    }));

    return {
      total,
      limit: query.limit,
      offset: query.offset,
      items,
    };
  }
}
