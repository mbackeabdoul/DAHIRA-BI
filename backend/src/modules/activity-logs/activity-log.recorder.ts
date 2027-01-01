import {
  sanitizeActivityMetadata,
  type ActivityAction,
  type ActivityCategory,
} from '../../domain/activity-log.js';
import type { ActivityLogsRepository } from './activity-logs.repository.js';

export interface RecordActivityEntry {
  dahiraId: string;
  actorAccountId: string;
  category: ActivityCategory;
  action: ActivityAction | string;
  summary: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

const MAX_SUMMARY_LENGTH = 500;

export class ActivityLogRecorder {
  constructor(private readonly repo: ActivityLogsRepository) {}

  async record(entry: RecordActivityEntry): Promise<void> {
    const trimmedSummary = entry.summary.trim().slice(0, MAX_SUMMARY_LENGTH);
    const safeMetadata = sanitizeActivityMetadata(entry.metadata);

    await this.repo.create({
      dahiraId: entry.dahiraId,
      actorAccountId: entry.actorAccountId,
      category: entry.category,
      action: entry.action,
      summary: trimmedSummary || entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      metadata: safeMetadata,
    });
  }
}
