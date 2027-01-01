import {
  assertCanReadMember,
  assertCanUpdateMember,
  assertHasPermission,
  DomainError,
} from '../../domain/access-control.js';
import { validateUploadedImage } from '../../domain/media.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type {
  MemberPhotoDeleteResult,
  MemberPhotoRepository,
  MemberPhotoUpdateResult,
  StoredMemberPhoto,
} from './member-photo.repository.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class MemberPhotoService {
  constructor(
    private readonly repo: MemberPhotoRepository,
    private readonly activityLog: ActivityLogRecorder,
  ) {}

  async uploadPhoto(
    actor: AuthenticatedContext,
    memberId: string,
    bytes: Uint8Array | null | undefined,
    declaredContentType: string | undefined,
    now: Date = new Date(),
  ): Promise<MemberPhotoUpdateResult> {
    assertHasPermission(actor.permissions, 'members:manage');

    if (!UUID_REGEX.test(memberId)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de membre invalide.');
    }

    const target = await this.repo.findTarget(memberId, actor.dahiraId!);
    if (!target) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    // RM-06: only Dieuwrigne can update their own photo
    assertCanUpdateMember(actor.accountType, target.accountType);

    const validated = validateUploadedImage(bytes, declaredContentType);
    const result = await this.repo.updatePhoto(
      target.id,
      actor.dahiraId!,
      validated.bytes,
      validated.mimeType,
      now,
    );

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.photo_updated',
      summary: `Mise à jour de la photo du membre ${target.memberNumber}`,
      targetType: 'member',
      targetId: target.id,
      metadata: {
        memberId: target.id,
        memberNumber: target.memberNumber,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
      },
    });

    return result;
  }

  async deletePhoto(
    actor: AuthenticatedContext,
    memberId: string,
  ): Promise<MemberPhotoDeleteResult> {
    assertHasPermission(actor.permissions, 'members:manage');

    if (!UUID_REGEX.test(memberId)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de membre invalide.');
    }

    const target = await this.repo.findTarget(memberId, actor.dahiraId!);
    if (!target) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    assertCanUpdateMember(actor.accountType, target.accountType);

    const result = await this.repo.deletePhoto(target.id, actor.dahiraId!);

    await this.activityLog.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.photo_deleted',
      summary: `Suppression de la photo du membre ${target.memberNumber}`,
      targetType: 'member',
      targetId: target.id,
      metadata: {
        memberId: target.id,
        memberNumber: target.memberNumber,
      },
    });

    return result;
  }

  async getPhoto(
    actor: AuthenticatedContext,
    memberId: string,
  ): Promise<StoredMemberPhoto> {
    // RM-04 / RM-05: Check permission STRICTLY BEFORE UUID parsing & DB query
    assertCanReadMember(actor.memberId, memberId, actor.permissions);

    if (!UUID_REGEX.test(memberId)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de membre invalide.');
    }

    const photo = await this.repo.getPhoto(memberId, actor.dahiraId!);
    if (!photo) {
      throw new DomainError(404, 'NOT_FOUND', 'Photo de membre introuvable.');
    }
    return photo;
  }
}
