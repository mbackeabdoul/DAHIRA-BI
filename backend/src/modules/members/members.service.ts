import {
  assertCanDisableMember,
  assertCanReadMember,
  assertCanResetMemberPassword,
  assertCanUpdateMember,
  assertHasPermission,
  DomainError,
} from '../../domain/access-control.js';
import { generateTemporaryPassword } from '../../domain/password.js';
import { isValidPhone, normalizePhone } from '../../domain/phone.js';
import { hashPassword } from '../../infrastructure/security.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { ActivityLogRecorder } from '../activity-logs/activity-log.recorder.js';
import type { MemberDto, MembersRepository } from './members.repository.js';

export type { MemberDto };

export class MembersService {
  constructor(
    private readonly repo: MembersRepository,
    private readonly activityLog?: ActivityLogRecorder,
  ) {}

  async listMembers(
    actor: AuthenticatedContext,
    filters: { search?: string; status?: 'active' | 'disabled' } = {},
  ): Promise<MemberDto[]> {
    assertHasPermission(actor.permissions, 'members:manage');
    const search = filters.search?.trim() || undefined;
    return this.repo.findManyByDahira(actor.dahiraId!, {
      search,
      normalizedSearch: search ? normalizePhone(search) : undefined,
      status: filters.status,
    });
  }

  async getMe(actor: AuthenticatedContext): Promise<MemberDto> {
    const member = await this.repo.findByAccountAndDahira(actor.accountId, actor.dahiraId!);
    if (!member) {
      throw new DomainError(404, 'NOT_FOUND', 'Fiche membre introuvable.');
    }
    return member;
  }

  async getById(actor: AuthenticatedContext, memberId: string): Promise<MemberDto> {
    assertCanReadMember(actor.memberId, memberId, actor.permissions);
    const member = await this.repo.findByIdAndDahira(memberId, actor.dahiraId!);
    if (!member) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }
    return member;
  }

  async createMember(
    actor: AuthenticatedContext,
    input: { fullName: string; phone: string; joinedAt?: Date },
  ): Promise<{ member: MemberDto; temporaryPassword: string }> {
    assertHasPermission(actor.permissions, 'members:manage');

    const fullName = input.fullName.trim();
    if (!fullName) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Le nom complet est obligatoire.');
    }
    if (!isValidPhone(input.phone)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Numéro de téléphone invalide.');
    }
    const phone = normalizePhone(input.phone);

    if (await this.repo.existsAccountByPhone(phone)) {
      throw new DomainError(409, 'PHONE_ALREADY_EXISTS', 'Ce numéro de téléphone est déjà associé à un compte.');
    }

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    const member = await this.repo.createMember({
      dahiraId: actor.dahiraId!,
      fullName,
      phone,
      passwordHash,
      joinedAt: input.joinedAt ?? new Date(),
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.created',
      summary: `Création du membre ${member.fullName} (${member.memberNumber})`,
      targetType: 'member',
      targetId: member.id,
      metadata: { memberId: member.id, memberNumber: member.memberNumber },
    });

    return { member, temporaryPassword };
  }

  async updateMember(
    actor: AuthenticatedContext,
    memberId: string,
    input: { fullName?: string; phone?: string; joinedAt?: Date },
  ): Promise<MemberDto> {
    assertHasPermission(actor.permissions, 'members:manage');

    const target = await this.repo.findTargetByIdAndDahira(memberId, actor.dahiraId!);
    if (!target) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }
    assertCanUpdateMember(actor.accountType, target.accountType);

    let fullName: string | undefined;
    if (input.fullName !== undefined) {
      fullName = input.fullName.trim();
      if (!fullName) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Le nom complet ne peut pas être vide.');
      }
    }

    let phone: string | undefined;
    if (input.phone !== undefined) {
      if (!isValidPhone(input.phone)) {
        throw new DomainError(400, 'VALIDATION_ERROR', 'Numéro de téléphone invalide.');
      }
      const normalized = normalizePhone(input.phone);
      if (normalized !== target.phone) {
        if (await this.repo.existsAccountByPhone(normalized)) {
          throw new DomainError(409, 'PHONE_ALREADY_EXISTS', 'Ce numéro de téléphone est déjà associé à un compte.');
        }
        phone = normalized;
      }
    }

    const updated = await this.repo.updateMember({
      memberId: target.id,
      accountId: target.accountId,
      fullName,
      phone,
      joinedAt: input.joinedAt,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.updated',
      summary: `Modification du membre ${updated.fullName} (${updated.memberNumber})`,
      targetType: 'member',
      targetId: updated.id,
      metadata: { memberId: updated.id, memberNumber: updated.memberNumber },
    });

    return updated;
  }

  async updateMemberStatus(
    actor: AuthenticatedContext,
    memberId: string,
    status: 'active' | 'disabled',
  ): Promise<MemberDto> {
    assertHasPermission(actor.permissions, 'members:manage');

    const target = await this.repo.findTargetByIdAndDahira(memberId, actor.dahiraId!);
    if (!target) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    assertCanDisableMember(target.accountType, status);

    const updated = await this.repo.updateMemberStatus({
      memberId: target.id,
      accountId: target.accountId,
      status,
    });

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.status_changed',
      summary: `Changement de statut du membre ${updated.fullName} : ${status}`,
      targetType: 'member',
      targetId: updated.id,
      metadata: { memberId: updated.id, memberNumber: updated.memberNumber, status },
    });

    return updated;
  }

  async resetMemberPassword(
    actor: AuthenticatedContext,
    memberId: string,
  ): Promise<{ temporaryPassword: string }> {
    assertCanResetMemberPassword(actor.accountType);

    const target = await this.repo.findTargetByIdAndDahira(memberId, actor.dahiraId!);
    if (!target) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    if (target.accountType === 'dieuwrigne') {
      throw new DomainError(
        403,
        'FORBIDDEN',
        'Seul le super administrateur peut réinitialiser le mot de passe du Dieuwrigne.',
      );
    }

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    await this.repo.resetMemberPasswordAndRevokeSessions(target.accountId, passwordHash);

    await this.activityLog?.record({
      dahiraId: actor.dahiraId!,
      actorAccountId: actor.accountId,
      category: 'members',
      action: 'member.password_reset',
      summary: `Réinitialisation du mot de passe d’un membre`,
      targetType: 'member',
      targetId: target.id,
      metadata: { memberId: target.id },
    });

    return { temporaryPassword };
  }
}
