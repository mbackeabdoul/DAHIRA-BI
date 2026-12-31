import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { superAdminApi } from '../../../api/superAdmin.api';

export const SUPER_ADMIN_DAHIRAS_KEY = ['super-admin', 'dahiras'] as const;

export function useSuperAdminLogin() {
  return useMutation({
    mutationFn: (payload: { phone: string; password: string }) => superAdminApi.login(payload),
  });
}

export function useSuperAdminDahiras() {
  return useQuery({
    queryKey: SUPER_ADMIN_DAHIRAS_KEY,
    queryFn: ({ signal }) => superAdminApi.listDahiras(signal),
  });
}

export function useUpdateDahiraStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { dahiraId: string; status: 'active' | 'suspended' }) =>
      superAdminApi.updateDahiraStatus(args.dahiraId, args.status),
    onSuccess: () => qc.invalidateQueries({ queryKey: SUPER_ADMIN_DAHIRAS_KEY }),
  });
}
