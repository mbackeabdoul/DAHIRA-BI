import type { AccountRoleType, PermissionId } from '../../domain/permissions.js';

export interface AuthenticatedContext {
  sessionId: string;
  accountId: string;
  accountType: AccountRoleType;
  fullName: string;
  phone: string;
  isActive: boolean;
  mustChangePassword: boolean;
  dahiraId: string | null;
  dahiraName: string | null;
  dahiraCity: string | null;
  dahiraStatus: 'active' | 'suspended' | null;
  dahiraHasLogo?: boolean;
  dahiraLogoUpdatedAt?: string | null;
  memberId: string | null;
  permissions: PermissionId[];
}

export interface RegisterDahiraRecordInput {
  name: string;
  city: string;
  fullName: string;
  phone: string;
  passwordHash: string;
  ipKey: string;
  tokenHash: string;
  expiresAt: Date;
  now: Date;
}

export interface RegisteredDahiraRecord {
  dahira: {
    id: string;
    name: string;
    city: string;
    status: 'active' | 'suspended';
    createdAt: Date;
  };
  account: {
    id: string;
    accountType: AccountRoleType;
    fullName: string;
    phone: string;
    mustChangePassword: boolean;
  };
  member: {
    id: string;
    memberNumber: string;
    joinedAt: Date;
    status: 'active' | 'disabled';
  };
}

export interface LoginAccountRecord {
  id: string;
  accountType: AccountRoleType;
  fullName: string;
  phone: string;
  passwordHash: string;
  mustChangePassword: boolean;
  isActive: boolean;
  dahira: {
    id: string;
    name: string;
    city: string;
    status: 'active' | 'suspended';
  } | null;
  memberStatus: 'active' | 'disabled' | null;
  rolePermissionLists: PermissionId[][];
}

export interface SessionRecord {
  sessionId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  account: {
    id: string;
    accountType: AccountRoleType;
    fullName: string;
    phone: string;
    isActive: boolean;
    mustChangePassword: boolean;
    dahiraId: string | null;
    dahiraName: string | null;
    dahiraCity: string | null;
    dahiraStatus: 'active' | 'suspended' | null;
    dahiraLogoUpdatedAt?: Date | null;
    memberId: string | null;
    memberStatus: 'active' | 'disabled' | null;
    rolePermissionLists: PermissionId[][];
  };
}

export interface AuthRepository {
  findRecentRegistrationTimestamps(ipKey: string, since: Date): Promise<Date[]>;
  existsAccountByPhone(phone: string): Promise<boolean>;
  createDahiraWithDieuwrigne(input: RegisterDahiraRecordInput): Promise<RegisteredDahiraRecord>;
  findLoginBlockUntil(phone: string): Promise<Date | null>;
  recordLoginFailure(phone: string, now: Date, windowStart: Date, maxFailures: number, blockUntil: Date): Promise<void>;
  clearLoginFailures(phone: string): Promise<void>;
  findAccountForLogin(phone: string): Promise<LoginAccountRecord | null>;
  createSession(accountId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  revokeSession(sessionId: string, revokedAt: Date): Promise<void>;
  findPasswordHashByAccountId(accountId: string): Promise<string | null>;
  updatePassword(accountId: string, newPasswordHash: string): Promise<void>;
}
