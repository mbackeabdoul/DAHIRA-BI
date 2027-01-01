import type { PrismaClient } from '@prisma/client';
import type { ValidatedDahiraSettingsUpdate } from '../../domain/dahira-settings.js';
import type { AllowedImageMime } from '../../domain/media.js';
import { loadDahiraExportData } from './prisma-export-loader.js';
import type {
  DahiraExportRawData,
  DahiraSettingsDto,
  LogoDeleteResult,
  LogoUpdateResult,
  SettingsRepository,
  StoredImageRecord,
} from './settings.repository.js';

const SETTINGS_SELECT = {
  id: true,
  name: true,
  city: true,
  address: true,
  description: true,
  logoUpdatedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

function mapSettings(row: {
  id: string;
  name: string;
  city: string;
  address: string | null;
  description: string | null;
  logoUpdatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): DahiraSettingsDto {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    address: row.address,
    description: row.description,
    hasLogo: row.logoUpdatedAt !== null,
    logoUpdatedAt: row.logoUpdatedAt ? row.logoUpdatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaSettingsRepository implements SettingsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getSettings(dahiraId: string): Promise<DahiraSettingsDto | null> {
    const row = await this.prisma.dahira.findUnique({
      where: { id: dahiraId },
      select: SETTINGS_SELECT,
    });
    return row ? mapSettings(row) : null;
  }

  async updateSettings(
    dahiraId: string,
    data: ValidatedDahiraSettingsUpdate,
  ): Promise<DahiraSettingsDto> {
    const updated = await this.prisma.dahira.update({
      where: { id: dahiraId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.city !== undefined ? { city: data.city } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
      },
      select: SETTINGS_SELECT,
    });
    return mapSettings(updated);
  }

  async updateLogo(
    dahiraId: string,
    bytes: Uint8Array,
    mimeType: AllowedImageMime,
    now: Date,
  ): Promise<LogoUpdateResult> {
    const updated = await this.prisma.dahira.update({
      where: { id: dahiraId },
      data: {
        logoBytes: Buffer.from(bytes),
        logoMimeType: mimeType,
        logoUpdatedAt: now,
      },
      select: { logoUpdatedAt: true },
    });
    return {
      hasLogo: true,
      logoMimeType: mimeType,
      logoUpdatedAt: (updated.logoUpdatedAt ?? now).toISOString(),
    };
  }

  async deleteLogo(dahiraId: string): Promise<LogoDeleteResult> {
    await this.prisma.dahira.update({
      where: { id: dahiraId },
      data: {
        logoBytes: null,
        logoMimeType: null,
        logoUpdatedAt: null,
      },
      select: { id: true },
    });
    return { hasLogo: false, logoUpdatedAt: null };
  }

  async getLogo(dahiraId: string): Promise<StoredImageRecord | null> {
    const row = await this.prisma.dahira.findUnique({
      where: { id: dahiraId },
      select: { logoBytes: true, logoMimeType: true, logoUpdatedAt: true },
    });
    if (!row || !row.logoBytes || !row.logoMimeType || !row.logoUpdatedAt) {
      return null;
    }
    return {
      bytes: new Uint8Array(row.logoBytes),
      mimeType: row.logoMimeType,
      updatedAt: row.logoUpdatedAt,
    };
  }

  async loadExportData(dahiraId: string): Promise<DahiraExportRawData | null> {
    return loadDahiraExportData(this.prisma, dahiraId);
  }
}
