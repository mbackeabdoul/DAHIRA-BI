import { assertCanReadMemberCard, DomainError } from '../../domain/access-control.js';
import { buildMemberCard, type MemberCardDto } from '../../domain/member-card.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { MembersRepository } from './members.repository.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class MemberCardService {
  constructor(private readonly membersRepo: MembersRepository) {}

  async getOwnCard(actor: AuthenticatedContext): Promise<MemberCardDto> {
    if (!actor.dahiraId || !actor.dahiraName || !actor.dahiraCity || !actor.memberId) {
      throw new DomainError(403, 'FORBIDDEN', 'Compte membre de dahira requis.');
    }

    const member = await this.membersRepo.findByAccountAndDahira(
      actor.accountId,
      actor.dahiraId,
    );
    if (!member) {
      throw new DomainError(404, 'NOT_FOUND', 'Fiche membre introuvable.');
    }

    return buildMemberCard({
      memberId: member.id,
      dahiraName: actor.dahiraName,
      dahiraCity: actor.dahiraCity,
      fullName: member.fullName,
      memberNumber: member.memberNumber,
      joinedAt: member.joinedAt,
      status: member.status,
      hasPhoto: member.hasPhoto ?? false,
      photoUpdatedAt: member.photoUpdatedAt ?? null,
      dahiraHasLogo: actor.dahiraHasLogo ?? false,
      dahiraLogoUpdatedAt: actor.dahiraLogoUpdatedAt ?? null,
    });
  }

  async getMemberCard(
    actor: AuthenticatedContext,
    memberId: string,
  ): Promise<MemberCardDto> {
    // Permission checked strictly BEFORE UUID parsing and DB lookup (RM-04 / RM-05)
    assertCanReadMemberCard(actor.memberId, memberId, actor.permissions);

    if (!actor.dahiraId || !actor.dahiraName || !actor.dahiraCity) {
      throw new DomainError(403, 'FORBIDDEN', 'Contexte de dahira requis.');
    }

    if (!UUID_REGEX.test(memberId)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Identifiant de membre invalide.');
    }

    const member = await this.membersRepo.findByIdAndDahira(memberId, actor.dahiraId);
    if (!member) {
      throw new DomainError(404, 'NOT_FOUND', 'Membre introuvable.');
    }

    return buildMemberCard({
      memberId: member.id,
      dahiraName: actor.dahiraName,
      dahiraCity: actor.dahiraCity,
      fullName: member.fullName,
      memberNumber: member.memberNumber,
      joinedAt: member.joinedAt,
      status: member.status,
      hasPhoto: member.hasPhoto ?? false,
      photoUpdatedAt: member.photoUpdatedAt ?? null,
      dahiraHasLogo: actor.dahiraHasLogo ?? false,
      dahiraLogoUpdatedAt: actor.dahiraLogoUpdatedAt ?? null,
    });
  }
}
