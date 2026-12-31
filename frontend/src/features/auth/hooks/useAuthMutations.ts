import { useMutation } from '@tanstack/react-query';
import { authApi } from '../../../api/auth.api';
import { superAdminApi } from '../../../api/superAdmin.api';

export function useLoginDahira() {
  return useMutation({
    mutationFn: (payload: { phone: string; password: string }) => authApi.loginDahira(payload),
  });
}

export function useRegisterDahira() {
  return useMutation({
    mutationFn: (payload: {
      name: string;
      city: string;
      fullName: string;
      phone: string;
      password: string;
    }) => authApi.registerDahira(payload),
  });
}

export function useChangePassword(mode: 'dahira' | 'super_admin' = 'dahira') {
  return useMutation({
    mutationFn: (payload: { currentPassword: string; newPassword: string }) =>
      mode === 'super_admin'
        ? superAdminApi.changePassword(payload)
        : authApi.changePassword(payload),
  });
}
