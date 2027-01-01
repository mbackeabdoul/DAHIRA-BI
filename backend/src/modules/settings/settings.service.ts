import { assertIsDieuwrigne, DomainError } from '../../domain/access-control.js';
import {
  buildDahiraExportFilename,
  buildDahiraExportPayload,
  type DahiraExportPayload,
} from '../../domain/dahira-export.js';
import {
  validateDahiraSettingsInput,
  type DahiraSettingsInput,
} from '../../domain/dahira-settings.js';
import { validateUploadedImage } from '../../domain/media.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  DahiraSettingsDto,
  LogoDeleteResult,
  LogoUpdateResult,
  SettingsRepository,
  StoredImageRecord,
} from './settings.repository.js';

export class SettingsService {
  constructor(
    private readonly repo: SettingsRepository,
    private readonly activityLog: ActivityLogRecorder,
  ) {}

  async getSettings(actor: AuthenticatedContext): Promise<DahiraSettingsDto> {
    assertIsDieuwrigne(actor.accountType);
    const settings = await this.repo.getSettings(actor.dahiraId!);
    if (!settings) {
      throw new DomainError(404, 'NOT_FOUND', 'Dahira introuvable.');
    }
    return settings;
  }

  async updateSettings(
    actor: AuthenticatedContext,
    input: DahiraSettingsInput,
  ): Promise<DahiraSettingsDto> {
    assertIsDieuwrigne(actor.accountType);
    const validated = validateDahiraSettingsInput(input);
    const updated = await this.repo.updateSettings(actor.dahiraId!, validated);

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'settings',
      action: 'settings.updated',
      summary: `Mise à jour des paramètres de la dahira (${updated.name})`,
      targetType: 'dahira',
      targetId: updated.id,
      metadata: {
        updatedFields: Object.keys(validated),
      },
    });

    return updated;
  }

  async uploadLogo(
    actor: AuthenticatedContext,
    bytes: Uint8Array | null | undefined,
    declaredContentType: string | undefined,
    now: Date = new Date(),
  ): Promise<LogoUpdateResult> {
    assertIsDieuwrigne(actor.accountType);
    const validated = validateUploadedImage(bytes, declaredContentType);
    const result = await this.repo.updateLogo(
      actor.dahiraId!,
      validated.bytes,
      validated.mimeType,
      now,
    );

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'settings',
      action: 'settings.logo_updated',
      summary: 'Mise à jour du logo de la dahira',
      targetType: 'dahira',
      targetId: actor.dahiraId!,
      metadata: {
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
      },
    });

    return result;
  }

  async deleteLogo(actor: AuthenticatedContext): Promise<LogoDeleteResult> {
    assertIsDieuwrigne(actor.accountType);
    const result = await this.repo.deleteLogo(actor.dahiraId!);

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'settings',
      action: 'settings.logo_deleted',
      summary: 'Suppression du logo de la dahira',
      targetType: 'dahira',
      targetId: actor.dahiraId!,
    });

    return result;
  }

  async getLogo(actor: AuthenticatedContext): Promise<StoredImageRecord> {
    const logo = await this.repo.getLogo(actor.dahiraId!);
    if (!logo) {
      throw new DomainError(404, 'NOT_FOUND', 'Aucun logo enregistré pour cette dahira.');
    }
    return logo;
  }

  async exportDahiraJson(
    actor: AuthenticatedContext,
    now: Date = new Date(),
  ): Promise<{ filename: string; payload: DahiraExportPayload }> {
    assertIsDieuwrigne(actor.accountType);
    const rawData = await this.repo.loadExportData(actor.dahiraId!);
    if (!rawData) {
      throw new DomainError(404, 'NOT_FOUND', 'Dahira introuvable.');
    }

    const payload = buildDahiraExportPayload({
      exportedAt: now,
      ...rawData,
    });
    const filename = buildDahiraExportFilename(now);

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'settings',
      action: 'settings.export_downloaded',
      summary: `Téléchargement de l’export JSON de sauvegarde (${filename})`,
      targetType: 'dahira',
      targetId: actor.dahiraId!,
      metadata: { filename, formatVersion: payload.formatVersion },
    });

    return { filename, payload };
  }
}
