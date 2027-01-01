import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { formatDateFr, formatFcfa } from '../../lib/format';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteCampaignManagerDto,
} from './diayanteApi';

interface DiayanteCampaignsSectionProps {
  campaigns: DiayanteCampaignManagerDto[];
  loading: boolean;
  onCampaignClosed?: (campaign: DiayanteCampaignManagerDto) => void;
}

export function DiayanteCampaignsSection({
  campaigns,
  loading,
  onCampaignClosed,
}: DiayanteCampaignsSectionProps) {
  const qc = useQueryClient();
  const [closeTarget, setCloseTarget] = useState<DiayanteCampaignManagerDto | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);

  const closeMutation = useMutation({
    mutationFn: (campaignId: string) => diayanteApi.closeCampaign(campaignId),
    onSuccess: (closed) => {
      void qc.invalidateQueries({ queryKey: DIAYANTE_QUERY_KEY });
      setCloseTarget(null);
      setCloseError(null);
      onCampaignClosed?.(closed);
    },
    onError: (err) => {
      setCloseError(getDiayanteApiErrorMessage(err, 'Clôture de la campagne impossible.'));
    },
  });

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-[#181D16]">Campagnes Diayante</h2>
        <span className="text-xs text-[#707A6A]">{campaigns.length} campagne(s)</span>
      </div>

      {closeError && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {closeError}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-sm text-[#707A6A]">Chargement des campagnes…</div>
      ) : campaigns.length === 0 ? (
        <div className="p-6 text-sm text-[#707A6A]">
          Aucune campagne Diayante créée. Les dons peuvent aussi être enregistrés sur cause libre.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
          {campaigns.map((camp) => (
            <div
              key={camp.id}
              className="rounded-xl border border-[#E5E2D9] bg-[#FAF8F3]/70 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[#181D16]">{camp.name}</p>
                  {camp.description && (
                    <p className="text-xs text-[#404A3B] mt-0.5 line-clamp-2">{camp.description}</p>
                  )}
                </div>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${
                    camp.status === 'open'
                      ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {camp.status === 'open' ? 'Ouverte' : 'Clôturée'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#404A3B]">
                <span>
                  Confirmés :{' '}
                  <strong className="text-[#15803D]">{formatFcfa(camp.confirmedTotal)}</strong> (
                  {camp.confirmedCount})
                </span>
                <span>
                  En attente :{' '}
                  <strong className="text-[#B45309]">{formatFcfa(camp.pendingTotal)}</strong> (
                  {camp.pendingCount})
                </span>
                {camp.targetAmount !== null && (
                  <span>Objectif : {formatFcfa(camp.targetAmount)}</span>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#707A6A]">
                  {camp.closedAt
                    ? `Clôturée le ${formatDateFr(camp.closedAt)}`
                    : `Créée le ${formatDateFr(camp.createdAt)}`}
                </span>
                {camp.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCloseError(null);
                      setCloseTarget(camp);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white text-[#B91C1C] text-xs font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Clôturer</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {closeTarget && (
        <ConfirmDialog
          title="Clôturer la campagne Diayante"
          description={`Voulez-vous clôturer la campagne « ${closeTarget.name} » ? Aucun nouveau don ni aucune confirmation ne pourra plus y être rattaché.`}
          confirmLabel="Confirmer la clôture"
          danger
          busy={closeMutation.isPending}
          onCancel={() => setCloseTarget(null)}
          onConfirm={() => closeMutation.mutate(closeTarget.id)}
        />
      )}
    </div>
  );
}
