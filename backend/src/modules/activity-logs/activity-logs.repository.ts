import type { ActivityCategory } from '../../domain/activity-log.js';

export interface ActivityLogActorDto {
  id: string;
  fullName: string;
  accountType: string;
}

export interface ActivityLogItemDto {
  id: string;
  category: ActivityCategory;
  action: string;
  summary: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  actor: ActivityLogActorDto;
  createdAt: Date;
}

export interface CreateActivityLogRecordInput {
  dahiraId: string;
  actorAccountId: string;
  category: ActivityCategory;
  action: string;
  summary: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ListActivityLogsQuery {
  dahiraId: string;
  category?: ActivityCategory;
  actorAccountId?: string;
  fromDate?: Date;
  toDate?: Date;
  limit: number;
  offset: number;
}

export interface ListActivityLogsResult {
  total: number;
  limit: number;
  offset: number;
  items: ActivityLogItemDto[];
}

export interface ActivityLogsRepository {
  create(input: CreateActivityLogRecordInput): Promise<void>;
  list(query: ListActivityLogsQuery): Promise<ListActivityLogsResult>;
}
