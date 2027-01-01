import { useState } from 'react';
import { FileSpreadsheet, Plus, Search } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import type { MemberItem } from '../../../api/types';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { TemporaryPasswordModal } from '../../../components/TemporaryPasswordModal';
import { useAssignRole, useRemoveRole, useRolesList } from '../../roles/hooks/useRoles';
import { MemberCardModal } from '../components/MemberCardModal';
import { MemberDetailPanel } from '../components/MemberDetailPanel';
import { MemberFormModal } from '../components/MemberFormModal';
import { MembersCsvImportModal } from '../components/MembersCsvImportModal';
import { MembersList } from '../components/MembersList';
import {
  useCreateMember,
  useMembersList,
  useResetMemberPassword,
  useUpdateMember,
  useUpdateMemberStatus,
} from '../hooks/useMembers';

export function MembersPage({ isDieuwrigne }: { isDieuwrigne: boolean }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formState, setFormState] = useState<
    | { mode: 'create' }
    | { mode: 'edit'; member: MemberItem }
    | null
  >(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'status'; member: MemberItem; targetStatus: 'active' | 'disabled' }
    | { type: 'reset'; member: MemberItem }
    | { type: 'remove_role'; member: MemberItem; roleId: string; roleName: string }
    | null
  >(null);
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{
    memberName: string;
    temporaryPassword: string;
  } | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [cardMember, setCardMember] = useState<MemberItem | null>(null);

  const membersQuery = useMembersList({
    search: search.trim() || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
  });
  const rolesQuery = useRolesList(isDieuwrigne);
  const createMember = useCreateMember();
  const updateMember = useUpdateMember();
  const updateStatus = useUpdateMemberStatus();
  const resetPassword = useResetMemberPassword();
  const assignRole = useAssignRole();
  const removeRole = useRemoveRole();

  const members = membersQuery.data ?? [];
  const selectedMember =
    members.find((m) => m.id === selectedId) ?? members[0] ?? null;

  async function handleFormSubmit(values: { fullName: string; phone: string; joinedAt?: string }) {
    setActionError(null);
    try {
      if (formState?.mode === 'create') {
        const res = await createMember.mutateAsync(values);
        setFormState(null);
        setSelectedId(res.member.id);
        setTempPasswordInfo({
          memberName: res.member.fullName,
          temporaryPassword: res.temporaryPassword,
        });
      } else if (formState?.mode === 'edit') {
        await updateMember.mutateAsync({ memberId: formState.member.id, payload: values });
        setFormState(null);
      }
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  }

  async function handleConfirm() {
    if (!confirmAction) return;
    setActionError(null);
    try {
      if (confirmAction.type === 'status') {
        await updateStatus.mutateAsync({
          memberId: confirmAction.member.id,
          status: confirmAction.targetStatus,
        });
      } else if (confirmAction.type === 'reset') {
        const res = await resetPassword.mutateAsync(confirmAction.member.id);
        setTempPasswordInfo({
          memberName: confirmAction.member.fullName,
          temporaryPassword: res.temporaryPassword,
        });
      } else if (confirmAction.type === 'remove_role') {
        await removeRole.mutateAsync({
          roleId: confirmAction.roleId,
          memberId: confirmAction.member.id,
        });
      }
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Action impossible.');
    } finally {
      setConfirmAction(null);
    }
  }

  const displayError =
    actionError ??
    (membersQuery.error instanceof ApiError ? membersQuery.error.message : null);

  return (
    <div className="space-y-6 print:space-y-0">
      <div className={cardMember ? 'space-y-6 print:hidden' : 'space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#707A6A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, téléphone ou numéro…"
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E5E2D9] bg-white text-sm focus:outline-none focus:border-[#14532D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'active', 'disabled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
              }`}
            >
              {st === 'all' ? 'Tous' : st === 'active' ? 'Actifs' : 'Désactivés'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setCsvImportOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-sm font-semibold hover:bg-[#14532D]/5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Importer CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setFormState({ mode: 'create' });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un membre</span>
          </button>
        </div>
      </div>

      {displayError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {displayError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <MembersList
          members={members}
          loading={membersQuery.isLoading}
          selectedId={selectedMember?.id ?? null}
          onSelect={setSelectedId}
          onOpenCard={setCardMember}
        />

        <MemberDetailPanel
          member={selectedMember}
          roles={rolesQuery.data ?? []}
          isDieuwrigne={isDieuwrigne}
          onOpenCard={setCardMember}
          onEdit={(member) => {
            setActionError(null);
            setFormState({ mode: 'edit', member });
          }}
          onRequestResetPassword={(member) => setConfirmAction({ type: 'reset', member })}
          onRequestStatusChange={(member, targetStatus) =>
            setConfirmAction({ type: 'status', member, targetStatus })
          }
          onAssignRole={(memberId, roleId) => {
            setActionError(null);
            assignRole.mutate(
              { roleId, memberId },
              {
                onError: (err) =>
                  setActionError(err instanceof ApiError ? err.message : 'Attribution impossible.'),
              },
            );
          }}
          onRequestRemoveRole={(member, roleId, roleName) =>
            setConfirmAction({ type: 'remove_role', member, roleId, roleName })
          }
        />
      </div>
      </div>

      {formState && (
        <MemberFormModal
          mode={formState.mode}
          initialValues={
            formState.mode === 'edit'
              ? {
                  fullName: formState.member.fullName,
                  phone: formState.member.phone,
                  joinedAt: formState.member.joinedAt.slice(0, 10),
                }
              : { fullName: '', phone: '', joinedAt: new Date().toISOString().slice(0, 10) }
          }
          submitting={createMember.isPending || updateMember.isPending}
          error={actionError}
          onClose={() => setFormState(null)}
          onSubmit={(vals) => void handleFormSubmit(vals)}
        />
      )}

      {confirmAction && (
        <ConfirmDialog
          title={
            confirmAction.type === 'reset'
              ? 'Réinitialiser le mot de passe'
              : confirmAction.type === 'remove_role'
                ? 'Retirer un rôle'
                : confirmAction.targetStatus === 'disabled'
                  ? 'Désactiver ce membre'
                  : 'Réactiver ce membre'
          }
          description={
            confirmAction.type === 'reset'
              ? `Réinitialiser le mot de passe de ${confirmAction.member.fullName} ? Toutes ses anciennes sessions seront fermées.`
              : confirmAction.type === 'remove_role'
                ? `Retirer le rôle « ${confirmAction.roleName} » à ${confirmAction.member.fullName} ? Le retrait prend effet immédiatement.`
                : confirmAction.targetStatus === 'disabled'
                  ? `Désactiver ${confirmAction.member.fullName} ? Sa fiche est conservée mais il ne pourra plus se connecter.`
                  : `Réactiver ${confirmAction.member.fullName} ? Il pourra de nouveau se connecter.`
          }
          confirmLabel={
            confirmAction.type === 'reset'
              ? 'Réinitialiser'
              : confirmAction.type === 'remove_role'
                ? 'Retirer le rôle'
                : confirmAction.targetStatus === 'disabled'
                  ? 'Désactiver'
                  : 'Réactiver'
          }
          danger={
            confirmAction.type === 'remove_role' ||
            (confirmAction.type === 'status' && confirmAction.targetStatus === 'disabled')
          }
          busy={updateStatus.isPending || resetPassword.isPending || removeRole.isPending}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => void handleConfirm()}
        />
      )}

      {tempPasswordInfo && (
        <TemporaryPasswordModal
          memberName={tempPasswordInfo.memberName}
          temporaryPassword={tempPasswordInfo.temporaryPassword}
          onConfirmSaved={() => {
            setTempPasswordInfo(null);
            createMember.reset();
            resetPassword.reset();
          }}
        />
      )}

      {csvImportOpen && <MembersCsvImportModal onClose={() => setCsvImportOpen(false)} />}

      {cardMember && (
        <MemberCardModal
          memberId={cardMember.id}
          memberName={cardMember.fullName}
          onClose={() => setCardMember(null)}
        />
      )}
    </div>
  );
}
