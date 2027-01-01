import { assertHasPermission, DomainError } from '../../domain/access-control.js';
import {
  CSV_TEMPLATE_CONTENT,
  parseAndValidateMembersCsv,
  type CsvPreviewResult,
  type CsvRowError,
} from '../../domain/csv-import.js';
import { generateTemporaryPassword } from '../../domain/password.js';
import { hashPassword } from '../../infrastructure/security.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { MemberDto, MembersRepository } from './members.repository.js';

export interface CsvImportCreatedItem {
  rowNumber: number;
  member: MemberDto;
  temporaryPassword: string;
}

export interface CsvImportSkippedItem {
  rowNumber: number;
  fullName: string;
  phone: string;
  errors: CsvRowError[];
}

export interface CsvImportConfirmResult {
  summary: {
    totalRows: number;
    createdCount: number;
    skippedCount: number;
  };
  created: CsvImportCreatedItem[];
  skipped: CsvImportSkippedItem[];
}

export class MembersImportService {
  constructor(
    private readonly repo: MembersRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  getTemplate(actor: AuthenticatedContext): string {
    assertHasPermission(actor.permissions, 'members:manage');
    return CSV_TEMPLATE_CONTENT;
  }

  async previewCsv(actor: AuthenticatedContext, rawCsv: unknown): Promise<CsvPreviewResult> {
    assertHasPermission(actor.permissions, 'members:manage');

    const initialParse = parseAndValidateMembersCsv(rawCsv);
    const candidatePhones = Array.from(
      new Set(
        initialParse.rows
          .map((row) => row.normalizedPhone)
          .filter((phone): phone is string => phone !== null),
      ),
    );

    const existingPhones = await this.repo.findExistingPhones(candidatePhones);
    return parseAndValidateMembersCsv(rawCsv, existingPhones);
  }

  async confirmCsv(
    actor: AuthenticatedContext,
    rawCsv: unknown,
    now: Date = new Date(),
  ): Promise<CsvImportConfirmResult> {
    assertHasPermission(actor.permissions, 'members:manage');

    // Full server-side revalidation including global phone uniqueness (RM-06)
    const preview = await this.previewCsv(actor, rawCsv);

    const skipped: CsvImportSkippedItem[] = preview.rows
      .filter((row) => row.status === 'error')
      .map((row) => ({
        rowNumber: row.rowNumber,
        fullName: row.fullName,
        phone: row.phone,
        errors: row.errors,
      }));

    const validRows = preview.rows.filter((row) => row.status === 'valid');

    if (validRows.length === 0) {
      throw new DomainError(
        400,
        'NO_VALID_ROWS',
        'Aucune ligne valide à importer.',
        undefined,
        {
          summary: {
            totalRows: preview.summary.totalRows,
            createdCount: 0,
            skippedCount: skipped.length,
          },
          skipped,
        },
      );
    }

    const preparedRows: Array<{
      rowNumber: number;
      fullName: string;
      rawPhone: string;
      phone: string;
      temporaryPassword: string;
      passwordHash: string;
      joinedAt: Date;
    }> = [];

    for (const row of validRows) {
      const temporaryPassword = generateTemporaryPassword();
      const passwordHash = await hashPassword(temporaryPassword);
      preparedRows.push({
        rowNumber: row.rowNumber,
        fullName: row.fullName,
        rawPhone: row.phone,
        phone: row.normalizedPhone!,
        temporaryPassword,
        passwordHash,
        joinedAt: row.joinedAt ?? now,
      });
    }

    const batchResult = await this.repo.createMembersBatch({
      dahiraId: actor.dahiraId!,
      rows: preparedRows.map((row) => ({
        rowNumber: row.rowNumber,
        fullName: row.fullName,
        phone: row.phone,
        passwordHash: row.passwordHash,
        joinedAt: row.joinedAt,
      })),
    });

    const preparedByRowNumber = new Map(preparedRows.map((row) => [row.rowNumber, row]));
    const createdRowNumbers = new Set<number>();
    const created: CsvImportCreatedItem[] = [];

    for (const item of batchResult.created) {
      const prepared = preparedByRowNumber.get(item.rowNumber);
      if (!prepared) continue;
      createdRowNumbers.add(item.rowNumber);
      created.push({
        rowNumber: item.rowNumber,
        member: item.member,
        temporaryPassword: prepared.temporaryPassword,
      });
    }

    const skippedPhonesSet = new Set(batchResult.skippedPhones);
    for (const row of preparedRows) {
      if (createdRowNumbers.has(row.rowNumber)) continue;
      if (skippedPhonesSet.has(row.phone)) {
        skipped.push({
          rowNumber: row.rowNumber,
          fullName: row.fullName,
          phone: row.rawPhone,
          errors: [
            {
              code: 'PHONE_ALREADY_EXISTS',
              message: 'Ce numéro de téléphone est déjà associé à un compte.',
            },
          ],
        });
      }
    }

    created.sort((a, b) => a.rowNumber - b.rowNumber);
    skipped.sort((a, b) => a.rowNumber - b.rowNumber);

    if (created.length === 0) {
      throw new DomainError(
        400,
        'NO_VALID_ROWS',
        'Aucune ligne valide à importer.',
        undefined,
        {
          summary: {
            totalRows: preview.summary.totalRows,
            createdCount: 0,
            skippedCount: skipped.length,
          },
          skipped,
        },
      );
    }

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.csv_imported',
      summary: `Import CSV de ${created.length} membre(s) (${skipped.length} ignoré(s))`,
      targetType: 'member',
      metadata: {
        totalRows: preview.summary.totalRows,
        createdCount: created.length,
        skippedCount: skipped.length,
      },
    });

    return {
      summary: {
        totalRows: preview.summary.totalRows,
        createdCount: created.length,
        skippedCount: skipped.length,
      },
      created,
      skipped,
    };
  }
}
