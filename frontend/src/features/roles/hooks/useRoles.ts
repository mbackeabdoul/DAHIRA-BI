import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rolesApi } from '../../../api/roles.api';
import { MEMBERS_QUERY_KEY } from '../../members/hooks/useMembers';

export const ROLES_QUERY_KEY = ['roles'] as const;

export function useRolesList(enabled = true) {
  return useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: ({ signal }) => rolesApi.list(signal),
    enabled,
  });
}

export function useFixedPermissions() {
  return useQuery({
    queryKey: [...ROLES_QUERY_KEY, 'permissions'],
    queryFn: ({ signal }) => rolesApi.listFixedPermissions(signal),
  });
}

export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; permissions: string[] }) => rolesApi.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ROLES_QUERY_KEY }),
  });
}

export function useAssignRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { roleId: string; memberId: string }) =>
      rolesApi.assignToMember(args.roleId, args.memberId),
    onSuccess: () => qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY }),
  });
}

export function useRemoveRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { roleId: string; memberId: string }) =>
      rolesApi.removeFromMember(args.roleId, args.memberId),
    onSuccess: () => qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY }),
  });
}
