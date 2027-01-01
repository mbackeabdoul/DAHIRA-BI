import type { PrismaClient } from '@prisma/client';
import { DomainError } from '../../domain/access-control.js';
import type { AllowedImageMime } from '../../domain/media.js';

export interface MemberPhotoTarget {
  id: string;
  memberNumber: string;
  accountType: 'dieuwrigne' | 'member';
}

export interface MemberPhotoUpdateResult {
  memberId: string;
  hasPhoto: true;
  photoMimeType: AllowedImageMime;
  photoUpdatedAt: string;
}

export interface MemberPhotoDeleteResult {
  memberId: string;
  hasPhoto: false;
  photoUpdatedAt: null;
}

export interface StoredMemberPhoto {
  bytes: Uint8Array;
  mimeType: string;
  updatedAt: Date;
}

export interface MemberPhotoRepository {
  findTarget(memberId: string, dahiraId: string): Promise<MemberPhotoTarget | null>;
  updatePhoto(
    memberId: string,
    dahiraId: string,
    bytes: Uint8Array,
    mimeType: AllowedImageMime,
    now: Date,
  ): Promise<MemberPhotoUpdateResult>;
  deletePhoto(memberId: string, dahiraId: string): Promise<MemberPhotoDeleteResult>;
  getPhoto(memberId: string, dahiraId: string): Promise<StoredMemberPhoto | null>;
}

export class PrismaMemberPhotoRepository implements MemberPhotoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findTarget(memberId: string, dahiraId: string): Promise<MemberPhotoTarget | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      select: {
        id: true,
        memberNumber: true,
        account: { select: { accountType: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      memberNumber: row.memberNumber,
      accountType: row.account.accountType === 'dieuwrigne' ? 'dieuwrigne' : 'member',
    };
  }

  async updatePhoto(
    memberId: string,
    dahiraId: string,
    bytes: Uint8Array,
    mimeType: AllowedImageMime,
    now: Date,
  ): Promise<MemberPhotoUpdateResult> {
    const updated = await this.prisma.member.updateMany({
      where: { id: memberId, dahiraId },
      data: {
        photoBytes: Buffer.from(bytes),
        photoMimeType: mimeType,
        photoUpdatedAt: now,
      },
    });
    if (updated.count !== 1) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }
    return {
      memberId,
      hasPhoto: true,
      photoMimeType: mimeType,
      photoUpdatedAt: now.toISOString(),
    };
  }

  async deletePhoto(memberId: string, dahiraId: string): Promise<MemberPhotoDeleteResult> {
    const updated = await this.prisma.member.updateMany({
      where: { id: memberId, dahiraId },
      data: {
        photoBytes: null,
        photoMimeType: null,
        photoUpdatedAt: null,
      },
    });
    if (updated.count !== 1) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }
    return {
      memberId,
      hasPhoto: false,
      photoUpdatedAt: null,
    };
  }

  async getPhoto(memberId: string, dahiraId: string): Promise<StoredMemberPhoto | null> {
    const row = await this.prisma.member.findFirst({
      where: { id: memberId, dahiraId },
      select: { photoBytes: true, photoMimeType: true, photoUpdatedAt: true },
    });
    if (!row || !row.photoBytes || !row.photoMimeType || !row.photoUpdatedAt) {
      return null;
    }
    return {
      bytes: new Uint8Array(row.photoBytes),
      mimeType: row.photoMimeType,
      updatedAt: row.photoUpdatedAt,
    };
  }
}
