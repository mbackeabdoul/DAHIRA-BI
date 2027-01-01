export interface MemberDto {
  id: string;
  fullName: string;
  phone: string;
  memberNumber: string;
  joinedAt: Date;
  status: 'active' | 'disabled';
  accountType: 'dieuwrigne' | 'member';
  hasPhoto?: boolean;
  photoUpdatedAt?: string | null;
  roles: Array<{ id: string; name: string; isSystem: boolean }>;
}

export interface MemberTargetRecord {
  id: string;
  accountId: string;
  phone: string;
  accountType: 'dieuwrigne' | 'member';
}

export interface CreateMemberBatchRowInput {
  rowNumber: number;
  fullName: string;
  phone: string;
  passwordHash: string;
  joinedAt: Date;
}

export interface CreateMembersBatchResult {
  created: Array<{ rowNumber: number; member: MemberDto }>;
  skippedPhones: string[];
}

export interface MembersRepository {
  findManyByDahira(
    dahiraId: string,
    filters: { search?: string; normalizedSearch?: string; status?: 'active' | 'disabled' },
  ): Promise<MemberDto[]>;
  findByAccountAndDahira(accountId: string, dahiraId: string): Promise<MemberDto | null>;
  findByIdAndDahira(memberId: string, dahiraId: string): Promise<MemberDto | null>;
  findTargetByIdAndDahira(memberId: string, dahiraId: string): Promise<MemberTargetRecord | null>;
  existsAccountByPhone(phone: string): Promise<boolean>;
  findExistingPhones(phones: readonly string[]): Promise<Set<string>>;
  createMember(input: {
    dahiraId: string;
    fullName: string;
    phone: string;
    passwordHash: string;
    joinedAt: Date;
  }): Promise<MemberDto>;
  createMembersBatch(input: {
    dahiraId: string;
    rows: CreateMemberBatchRowInput[];
  }): Promise<CreateMembersBatchResult>;
  updateMember(input: {
    memberId: string;
    accountId: string;
    fullName?: string;
    phone?: string;
    joinedAt?: Date;
  }): Promise<MemberDto>;
  updateMemberStatus(input: {
    memberId: string;
    accountId: string;
    status: 'active' | 'disabled';
  }): Promise<MemberDto>;
  resetMemberPasswordAndRevokeSessions(accountId: string, passwordHash: string): Promise<void>;
}
