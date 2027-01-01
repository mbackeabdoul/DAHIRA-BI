import {
  assertAccountCanAccessDahiraRoute,
  DomainError,
} from '../../domain/access-control.js';
import { validateNewPassword } from '../../domain/password.js';
import { computeEffectivePermissions } from '../../domain/permissions.js';
import { isValidPhone, normalizePhone } from '../../domain/phone.js';
import {
  evaluateLoginRateLimit,
  evaluateRegistrationRateLimit,
  LOGIN_BLOCK_MS,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  REGISTRATION_WINDOW_MS,
} from '../../domain/rate-limit.js';
import type { AppConfig } from '../../infrastructure/config.js';
import {
  generateOpaqueSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../../infrastructure/security.js';
import type { AuthenticatedContext, AuthRepository } from './auth.repository.js';

export type { AuthenticatedContext };

export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly config: AppConfig,
  ) {}

  async registerDahira(input: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password: string;
    ipKey: string;
    now?: Date;
  }) {
    const now = input.now ?? new Date();
    const windowStart = new Date(now.getTime() - REGISTRATION_WINDOW_MS);
    const recentTimestamps = await this.repo.findRecentRegistrationTimestamps(input.ipKey, windowStart);

    const rateDecision = evaluateRegistrationRateLimit(recentTimestamps, now);
    if (rateDecision.blocked) {
      throw new DomainError(
        429,
        'RATE_LIMITED',
        'Trop d’inscriptions depuis cette adresse IP. Réessayez plus tard.',
        rateDecision.retryAfterSeconds,
      );
    }

    const name = input.name.trim();
    const city = input.city.trim();
    const fullName = input.fullName.trim();
    if (!name || !city || !fullName) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Tous les champs obligatoires doivent être renseignés.');
    }

    if (!isValidPhone(input.phone)) {
      throw new DomainError(400, 'VALIDATION_ERROR', 'Numéro de téléphone invalide.');
    }
    const phone = normalizePhone(input.phone);

    const passwordCheck = validateNewPassword(input.password);
    if (!passwordCheck.valid) {
      throw new DomainError(400, 'VALIDATION_ERROR', passwordCheck.reason ?? 'Mot de passe invalide.');
    }

    if (await this.repo.existsAccountByPhone(phone)) {
      throw new DomainError(409, 'PHONE_ALREADY_EXISTS', 'Ce numéro de téléphone est déjà associé à un compte.');
    }

    const passwordHash = await hashPassword(input.password);
    const sessionToken = generateOpaqueSessionToken();
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(now.getTime() + this.config.sessionTtlMs);

    const created = await this.repo.createDahiraWithDieuwrigne({
      name,
      city,
      fullName,
      phone,
      passwordHash,
      ipKey: input.ipKey,
      tokenHash,
      expiresAt,
      now,
    });

    return { sessionToken, ...created };
  }

  async assertNotLoginBlocked(phone: string, now: Date): Promise<void> {
    const blockedUntil = await this.repo.findLoginBlockUntil(phone);
    const decision = evaluateLoginRateLimit(blockedUntil, now);
    if (decision.blocked) {
      throw new DomainError(
        429,
        'RATE_LIMITED',
        'Trop de tentatives de connexion. Réessayez plus tard.',
        decision.retryAfterSeconds,
      );
    }
  }

  async recordLoginFailure(phone: string, now: Date): Promise<void> {
    const windowStart = new Date(now.getTime() - LOGIN_WINDOW_MS);
    const blockUntil = new Date(now.getTime() + LOGIN_BLOCK_MS);
    await this.repo.recordLoginFailure(phone, now, windowStart, LOGIN_MAX_FAILURES, blockUntil);
  }

  async clearLoginFailures(phone: string): Promise<void> {
    await this.repo.clearLoginFailures(phone);
  }

  async loginDahira(input: { phone: string; password: string; now?: Date }) {
    const now = input.now ?? new Date();
    const phone = normalizePhone(input.phone ?? '');

    if (phone) {
      await this.assertNotLoginBlocked(phone, now);
    }

    const account = phone ? await this.repo.findAccountForLogin(phone) : null;
    const isDahiraAccount =
      account !== null &&
      account.accountType !== 'super_admin' &&
      account.isActive &&
      account.memberStatus === 'active' &&
      account.dahira !== null;

    const passwordValid = isDahiraAccount
      ? await verifyPassword(account.passwordHash, input.password ?? '')
      : false;

    if (!isDahiraAccount || !passwordValid) {
      if (phone) {
        await this.recordLoginFailure(phone, now);
      }
      throw new DomainError(401, 'UNAUTHORIZED', 'Téléphone ou mot de passe incorrect.');
    }

    await this.clearLoginFailures(phone);

    if (account.dahira!.status === 'suspended') {
      throw new DomainError(
        403,
        'DAHIRA_SUSPENDED',
        'Cette dahira est suspendue. Contactez l’administrateur de la plateforme.',
      );
    }

    const sessionToken = generateOpaqueSessionToken();
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(now.getTime() + this.config.sessionTtlMs);
    await this.repo.createSession(account.id, tokenHash, expiresAt);

    const permissions = computeEffectivePermissions(account.accountType, account.rolePermissionLists);

    return {
      sessionToken,
      account: {
        id: account.id,
        accountType: account.accountType,
        fullName: account.fullName,
        phone: account.phone,
        mustChangePassword: account.mustChangePassword,
      },
      dahira: account.dahira!,
      permissions,
    };
  }

  async resolveSession(rawToken: string | undefined, now: Date = new Date()): Promise<AuthenticatedContext | null> {
    if (!rawToken) return null;
    const session = await this.repo.findSessionByTokenHash(hashSessionToken(rawToken));
    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      return null;
    }

    const acc = session.account;
    if (!acc.isActive) return null;
    if (acc.accountType !== 'super_admin' && acc.memberStatus === 'disabled') {
      return null;
    }

    return {
      sessionId: session.sessionId,
      accountId: acc.id,
      accountType: acc.accountType,
      fullName: acc.fullName,
      phone: acc.phone,
      isActive: acc.isActive,
      mustChangePassword: acc.mustChangePassword,
      dahiraId: acc.dahiraId,
      dahiraName: acc.dahiraName,
      dahiraCity: acc.dahiraCity,
      dahiraStatus: acc.dahiraStatus,
      dahiraHasLogo: acc.dahiraLogoUpdatedAt !== null && acc.dahiraLogoUpdatedAt !== undefined,
      dahiraLogoUpdatedAt: acc.dahiraLogoUpdatedAt ? acc.dahiraLogoUpdatedAt.toISOString() : null,
      memberId: acc.memberId,
      permissions: computeEffectivePermissions(acc.accountType, acc.rolePermissionLists),
    };
  }

  async logoutSession(sessionId: string): Promise<void> {
    await this.repo.revokeSession(sessionId, new Date());
  }

  async changePassword(
    actor: AuthenticatedContext,
    input: { currentPassword: string; newPassword: string },
  ): Promise<void> {
    if (actor.accountType !== 'super_admin') {
      assertAccountCanAccessDahiraRoute(
        {
          accountType: actor.accountType,
          isActive: actor.isActive,
          mustChangePassword: actor.mustChangePassword,
          dahiraStatus: actor.dahiraStatus,
        },
        { allowWhenPasswordChangeRequired: true },
      );
    }

    const passwordHash = await this.repo.findPasswordHashByAccountId(actor.accountId);
    if (!passwordHash) {
      throw new DomainError(401, 'UNAUTHORIZED', 'Session invalide.');
    }

    const validCurrent = await verifyPassword(passwordHash, input.currentPassword ?? '');
    if (!validCurrent) {
      throw new DomainError(401, 'UNAUTHORIZED', 'Mot de passe actuel incorrect.');
    }

    const pwdCheck = validateNewPassword(input.newPassword);
    if (!pwdCheck.valid) {
      throw new DomainError(400, 'VALIDATION_ERROR', pwdCheck.reason ?? 'Nouveau mot de passe invalide.');
    }

    if (input.newPassword === input.currentPassword) {
      throw new DomainError(
        400,
        'VALIDATION_ERROR',
        'Le nouveau mot de passe doit être différent du mot de passe actuel.',
      );
    }

    await this.repo.updatePassword(actor.accountId, await hashPassword(input.newPassword));
  }
}
