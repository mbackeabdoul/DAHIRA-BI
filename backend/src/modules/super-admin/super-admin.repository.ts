export interface SuperAdminDahiraRow {
  dahiraId: string;
  name: string;
  city: string;
  status: 'active' | 'suspended';
  createdAt: Date;
  dieuwrigneName: string;
  dieuwrignePhone: string;
  activeMemberCount: number;
  disabledMemberCount: number;
}

export interface SuperAdminAccountRecord {
  id: string;
  accountType: string;
  fullName: string;
  phone: string;
  passwordHash: string;
  mustChangePassword: boolean;
  isActive: boolean;
}

export interface SuperAdminRepository {
  findAccountByPhone(phone: string): Promise<SuperAdminAccountRecord | null>;
  createSession(accountId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  listDahirasSummary(): Promise<SuperAdminDahiraRow[]>;
  updateDahiraStatusWithEvent(
    dahiraId: string,
    newStatus: 'active' | 'suspended',
    actorAccountId: string,
  ): Promise<{
    dahiraId: string;
    name: string;
    city: string;
    status: 'active' | 'suspended';
    createdAt: Date;
  } | null>;
}
