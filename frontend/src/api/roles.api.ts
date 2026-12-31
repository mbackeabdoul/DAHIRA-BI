import { httpClient } from './httpClient';
import type { FixedPermission, RoleItem } from './types';

export const rolesApi = {
  async list(signal?: AbortSignal): Promise<RoleItem[]> {
    const { data } = await httpClient.get<{ roles: RoleItem[] }>('/roles', { signal });
    return data.roles;
  },

  async listFixedPermissions(signal?: AbortSignal): Promise<FixedPermission[]> {
    const { data } = await httpClient.get<{ permissions: FixedPermission[] }>(
      '/roles/permissions',
      { signal },
    );
    return data.permissions;
  },

  async create(payload: { name: string; permissions: string[] }): Promise<RoleItem> {
    const { data } = await httpClient.post<{ role: RoleItem }>('/roles', payload);
    return data.role;
  },

  async assignToMember(roleId: string, memberId: string): Promise<void> {
    await httpClient.put(`/roles/${roleId}/members/${memberId}`);
  },

  async removeFromMember(roleId: string, memberId: string): Promise<void> {
    await httpClient.delete(`/roles/${roleId}/members/${memberId}`);
  },
};
