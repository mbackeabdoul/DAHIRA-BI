export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'DAHIRA_SUSPENDED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'NOT_FOUND'
  | 'PHONE_ALREADY_EXISTS'
  | 'ROLE_NAME_ALREADY_EXISTS'
  | 'CANNOT_DISABLE_DIEUWRIGNE'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface MemberItem {
  id: string;
  fullName: string;
  phone: string;
  memberNumber: string;
  joinedAt: string;
  status: 'active' | 'disabled';
  accountType: 'dieuwrigne' | 'member';
  roles: Array<{ id: string; name: string; isSystem: boolean }>;
}

export interface RoleItem {
  id: string;
  code: string | null;
  name: string;
  isSystem: boolean;
  permissions: string[];
}

export interface FixedPermission {
  id: string;
  label: string;
}

export interface AuthMeResponse {
  account: {
    id: string;
    accountType: 'dieuwrigne' | 'member';
    fullName: string;
    phone: string;
    mustChangePassword: boolean;
  };
  dahira: {
    id: string;
    name: string;
    city: string;
    status: 'active' | 'suspended';
  };
  memberId: string | null;
  permissions: string[];
}

export interface SuperAdminProfile {
  accountId: string;
  fullName: string;
  phone: string;
  mustChangePassword: boolean;
}

export interface SuperAdminDahiraItem {
  dahiraId: string;
  name: string;
  city: string;
  status: 'active' | 'suspended';
  createdAt: string;
  dieuwrigneName: string;
  dieuwrignePhone: string;
  activeMemberCount: number;
  disabledMemberCount: number;
}
