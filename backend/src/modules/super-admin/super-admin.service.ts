import { DomainError } from '../../domain/access-control.js';
import { normalizePhone } from '../../domain/phone.js';
import type { AppConfig } from '../../infrastructure/config.js';
import {
  generateOpaqueSessionToken,
  hashSessionToken,
  verifyPassword,
} from '../../infrastructure/security.js';
import type { AuthenticatedContext } from '../auth/auth.repository.js';
import type { AuthService } from '../auth/auth.service.js';
import type { SuperAdminDahiraRow, SuperAdminRepository } from './super-admin.repository.js';

export type { SuperAdminDahiraRow };

export class SuperAdminService {
  constructor(
    private readonly repo: SuperAdminRepository,
    private readonly authService: AuthService,
    private readonly config: AppConfig,
  ) {}

  async login(input: { phone: string; password: string; now?: Date }) {
    const now = input.now ?? new Date();
    const phone = normalizePhone(input.phone ?? '');

    if (phone) {
      await this.authService.assertNotLoginBlocked(phone, now);
    }

    const account = phone ? await this.repo.findAccountByPhone(phone) : null;
    const validAccount =
      account !== null && account.accountType === 'super_admin' && account.isActive;

    const passwordValid = validAccount
      ? await verifyPassword(account.passwordHash, input.password ?? '')
      : false;

    if (!validAccount || !passwordValid) {
      if (phone) {
        await this.authService.recordLoginFailure(phone, now);
      }
      throw new DomainError(401, 'UNAUTHORIZED', 'Téléphone ou mot de passe incorrect.');
    }

    await this.authService.clearLoginFailures(phone);

    const sessionToken = generateOpaqueSessionToken();
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(now.getTime() + this.config.sessionTtlMs);
    await this.repo.createSession(account.id, tokenHash, expiresAt);

    return {
      sessionToken,
      account: {
        accountId: account.id,
        fullName: account.fullName,
        phone: account.phone,
        mustChangePassword: account.mustChangePassword,
      },
    };
  }

  async listDahiras(): Promise<SuperAdminDahiraRow[]> {
    return this.repo.listDahirasSummary();
  }

  async updateDahiraStatus(
    actor: AuthenticatedContext,
    dahiraId: string,
    newStatus: 'active' | 'suspended',
  ) {
    const updated = await this.repo.updateDahiraStatusWithEvent(
      dahiraId,
      newStatus,
      actor.accountId,
    );
    if (!updated) {
      throw new DomainError(404, 'NOT_FOUND', 'Dahira introuvable.');
    }
    return updated;
  }
}
