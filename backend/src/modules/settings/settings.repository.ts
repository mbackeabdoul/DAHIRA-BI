import type { DahiraExportInput } from '../../domain/dahira-export.js';
import type { ValidatedDahiraSettingsUpdate } from '../../domain/dahira-settings.js';
import type { AllowedImageMime } from '../../domain/media.js';

export interface DahiraSettingsDto {
  id: string;
  name: string;
  city: string;
  address: string | null;
  description: string | null;
  hasLogo: boolean;
  logoUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredImageRecord {
  bytes: Uint8Array;
  mimeType: string;
  updatedAt: Date;
}

export interface LogoUpdateResult {
  hasLogo: true;
  logoMimeType: AllowedImageMime;
  logoUpdatedAt: string;
}

export interface LogoDeleteResult {
  hasLogo: false;
  logoUpdatedAt: null;
}

export type DahiraExportRawData = Omit<DahiraExportInput, 'exportedAt'>;

export interface SettingsRepository {
  getSettings(dahiraId: string): Promise<DahiraSettingsDto | null>;
  updateSettings(
    dahiraId: string,
    data: ValidatedDahiraSettingsUpdate,
  ): Promise<DahiraSettingsDto>;
  updateLogo(
    dahiraId: string,
    bytes: Uint8Array,
    mimeType: AllowedImageMime,
    now: Date,
  ): Promise<LogoUpdateResult>;
  deleteLogo(dahiraId: string): Promise<LogoDeleteResult>;
  getLogo(dahiraId: string): Promise<StoredImageRecord | null>;
  loadExportData(dahiraId: string): Promise<DahiraExportRawData | null>;
}
