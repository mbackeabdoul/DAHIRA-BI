import { useState } from 'react';
import { ApiError } from '../../../api/httpClient';
import type { MemberItem, RoleItem } from '../../../api/types';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { useMembersList } from '../../members/hooks/useMembers';
import { CreateRoleForm } from '../components/CreateRoleForm';
import { RolesList } from '../components/RolesList';
import {
  useAssignRole,
  useCreateRole,
  useFixedPermissions,
  useRemoveRole,
  useRolesList,
} from '../hooks/useRoles';

export function RolesPage() {
  const rolesQuery = useRolesList();
  const membersQuery = useMembersList({});
  const permsQuery = useFixedPermissions();
  const createRole = useCreateRole();
  const assignRole = useAssignRole();
  const removeRole = useRemoveRole();

  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState<{
    role: RoleItem;
    member: MemberItem;
  } | null>(null);

  async function handleConfirmRemoval() {
    if (!confirmRemoval) return;
    setActionError(null);
    try {
      await removeRole.mutateAsync({
        roleId: confirmRemoval.role.id,
        memberId: confirmRemoval.member.id,
      });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Retrait du rôle impossible.');
    } finally {
      setConfirmRemoval(null);
    }
  }

  return (
    <div className="space-y-4">
      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <RolesList
          roles={rolesQuery.data ?? []}
          members={membersQuery.data ?? []}
          loading={rolesQuery.isLoading || membersQuery.isLoading}
          busy={assignRole.isPending || removeRole.isPending}
          onAssignMember={(roleId, memberId) => {
            setActionError(null);
            assignRole.mutate(
              { roleId, memberId },
              {
                onError: (err) =>
                  setActionError(
                    err instanceof ApiError ? err.message : 'Attribution du rôle impossible.',
                  ),
              },
            );
          }}
          onRequestRemoveMember={(role, member) => setConfirmRemoval({ role, member })}
        />
        <CreateRoleForm
          permissions={permsQuery.data ?? []}
          submitting={createRole.isPending}
          onCreate={async (payload) => {
            await createRole.mutateAsync(payload);
          }}
        />
      </div>

      {confirmRemoval && (
        <ConfirmDialog
          title="Retirer un rôle"
          description={`Retirer le rôle « ${confirmRemoval.role.name} » à ${confirmRemoval.member.fullName} ? Le retrait prend effet immédiatement.`}
          confirmLabel="Retirer le rôle"
          danger
          busy={removeRole.isPending}
          onCancel={() => setConfirmRemoval(null)}
          onConfirm={() => void handleConfirmRemoval()}
        />
      )}
    </div>
  );
}
