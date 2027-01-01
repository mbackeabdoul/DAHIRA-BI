import type { PrismaClient } from '@prisma/client';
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
    _dahiraId: string,
    bytes: Uint8Array,
    mimeType: AllowedImageMime,
    now: Date,
  ): Promise<MemberPhotoUpdateResult> {
    const updated = await this.prisma.member.update({
      where: { id: memberId },
      data: {
        photoBytes: Buffer.from(bytes),
        photoMimeType: mimeType,
        photoUpdatedAt: now,
      },
      select: { id: true, photoUpdatedAt: true },
    });
    return {
      memberId: updated.id,
      hasPhoto: true,
      photoMimeType: mimeType,
      photoUpdatedAt: (updated.photoUpdatedAt ?? now).toISOString(),
    };
  }

  async deletePhoto(memberId: string, _dahiraId: string): Promise<MemberPhotoDeleteResult> {
    await this.prisma.member.update({
      where: { id: memberId },
      data: {
        photoBytes: null,
        photoMimeType: null,
        photoUpdatedAt: null,
      },
      select: { id: true },
    });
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
