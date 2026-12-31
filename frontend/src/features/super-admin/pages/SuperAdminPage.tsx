import { useState } from 'react';
import { ApiError } from '../../../api/httpClient';
import type { SuperAdminDahiraItem, SuperAdminProfile } from '../../../api/types';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { DahiraCard } from '../components/DahiraCard';
import { useSuperAdminDahiras, useUpdateDahiraStatus } from '../hooks/useSuperAdmin';

export function SuperAdminDahirasPage() {
  const dahirasQuery = useSuperAdminDahiras();
  const updateStatus = useUpdateDahiraStatus();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    dahira: SuperAdminDahiraItem;
    nextStatus: 'active' | 'suspended';
  } | null>(null);

  async function handleConfirmStatus() {
    if (!confirmTarget) return;
    setActionError(null);
    try {
      await updateStatus.mutateAsync({
        dahiraId: confirmTarget.dahira.dahiraId,
        status: confirmTarget.nextStatus,
      });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Changement de statut impossible.');
    } finally {
      setConfirmTarget(null);
    }
  }

  const dahiras = dahirasQuery.data ?? [];
  const displayError =
    actionError ??
    (dahirasQuery.error instanceof ApiError ? dahirasQuery.error.message : null);

  return (
    <div className="space-y-4">
      {displayError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {displayError}
        </div>
      )}

      {dahirasQuery.isLoading ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
          Chargement des dahiras…
        </div>
      ) : dahiras.length === 0 ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
          Aucune dahira disponible.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dahiras.map((d) => (
            <DahiraCard
              key={d.dahiraId}
              dahira={d}
              onRequestStatusChange={(dahira, nextStatus) =>
                setConfirmTarget({ dahira, nextStatus })
              }
            />
          ))}
        </div>
      )}

      {confirmTarget && (
        <ConfirmDialog
          title={
            confirmTarget.nextStatus === 'suspended'
              ? 'Suspendre cette dahira'
              : 'Réactiver cette dahira'
          }
          description={
            confirmTarget.nextStatus === 'suspended'
              ? `Suspendre « ${confirmTarget.dahira.name} » ? Tous ses comptes seront bloqués jusqu’à réactivation.`
              : `Réactiver « ${confirmTarget.dahira.name} » ? Ses comptes retrouveront l’accès.`
          }
          confirmLabel={confirmTarget.nextStatus === 'suspended' ? 'Suspendre' : 'Réactiver'}
          danger={confirmTarget.nextStatus === 'suspended'}
          busy={updateStatus.isPending}
          onCancel={() => setConfirmTarget(null)}
          onConfirm={() => void handleConfirmStatus()}
        />
      )}
    </div>
  );
}

export function SuperAdminProfilePage({ profile }: { profile: SuperAdminProfile }) {
  return (
    <div className="max-w-lg bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-4">
      <h2 className="font-display text-lg font-bold text-[#181D16]">Mon profil super admin</h2>
      <dl className="space-y-3 text-sm bg-[#FAF8F3] p-4 rounded-xl border border-[#E5E2D9]">
        <div className="flex justify-between">
          <dt className="text-[#707A6A]">Nom</dt>
          <dd className="font-semibold text-[#181D16]">{profile.fullName}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[#707A6A]">Téléphone (identifiant)</dt>
          <dd className="font-medium text-[#181D16]">{profile.phone}</dd>
        </div>
      </dl>
    </div>
  );
}
