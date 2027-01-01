import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, HandCoins, HeartHandshake, Plus } from 'lucide-react';
import { formatFcfa } from '../../lib/format';
import { ConfirmDonationModal } from './ConfirmDonationModal';
import { CreateCampaignModal } from './CreateCampaignModal';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteDonationDto,
  type DiayanteStatus,
} from './diayanteApi';
import { DiayanteCampaignsSection } from './DiayanteCampaignsSection';
import { DiayanteDonationsList } from './DiayanteDonationsList';
import { DirectDonationModal } from './DirectDonationModal';

export function DiayantePage() {
  const [statusFilter, setStatusFilter] = useState<'' | DiayanteStatus>('');
  const [createCampaignOpen, setCreateCampaignOpen] = useState(false);
  const [directModalOpen, setDirectModalOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<DiayanteDonationDto | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const campaignsQuery = useQuery({
    queryKey: [...DIAYANTE_QUERY_KEY, 'campaigns'],
    queryFn: ({ signal }) => diayanteApi.listCampaigns(undefined, signal),
  });

  const donationsQuery = useQuery({
    queryKey: [...DIAYANTE_QUERY_KEY, 'donations', statusFilter],
    queryFn: ({ signal }) =>
      diayanteApi.listDonations(statusFilter ? { status: statusFilter } : undefined, signal),
  });

  const campaigns = campaignsQuery.data ?? [];
  const openCampaigns = campaigns.filter((c) => c.status === 'open');
  const summary = donationsQuery.data?.summary;
  const donations = donationsQuery.data?.donations ?? [];
  const queryError = campaignsQuery.error ?? donationsQuery.error;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={() => {
            setSuccessMsg(null);
            setCreateCampaignOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-sm font-semibold hover:bg-[#FAF8F3] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle campagne</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSuccessMsg(null);
            setDirectModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
        >
          <HandCoins className="w-4 h-4 text-[#C9A227]" />
          <span>Enregistrer un don</span>
        </button>
      </div>

      {queryError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {getDiayanteApiErrorMessage(queryError, 'Impossible de charger les données Diayante.')}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#14532D] text-white rounded-2xl p-5 islamic-pattern">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-white/80 uppercase tracking-wide">
              Diayante confirmés
            </p>
            <HeartHandshake className="w-4 h-4 text-[#C9A227]" />
          </div>
          <p className="font-display text-2xl font-bold mt-1.5">
            {formatFcfa(summary?.confirmedTotal ?? 0)}
          </p>
          <p className="text-xs text-white/75 mt-1">
            {summary?.confirmedCount ?? 0} don(s) encaissé(s) en caisse
          </p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
              Promesses en attente
            </p>
            <Clock className="w-4 h-4 text-[#C9A227]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#B45309] mt-1.5">
            {formatFcfa(summary?.pendingTotal ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">
            {summary?.pendingCount ?? 0} promesse(s) à confirmer
          </p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
            Campagnes ouvertes
          </p>
          <p className="font-display text-2xl font-bold text-[#14532D] mt-1.5">
            {openCampaigns.length}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">
            {summary?.cancelledCount ?? 0} don(s) annulé(s)
          </p>
        </div>
      </div>

      <DiayanteCampaignsSection
        campaigns={campaigns}
        loading={campaignsQuery.isLoading}
        onCampaignClosed={(c) => setSuccessMsg(`Campagne « ${c.name} » clôturée.`)}
      />

      <DiayanteDonationsList
        donations={donations}
        loading={donationsQuery.isLoading}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        onConfirmClick={(don) => {
          setSuccessMsg(null);
          setConfirmTarget(don);
        }}
      />

      {createCampaignOpen && (
        <CreateCampaignModal
          onClose={() => setCreateCampaignOpen(false)}
          onCreated={(c) => setSuccessMsg(`Campagne Diayante « ${c.name} » créée.`)}
        />
      )}

      {directModalOpen && (
        <DirectDonationModal
          openCampaigns={openCampaigns}
          onClose={() => setDirectModalOpen(false)}
          onSuccess={(res) =>
            setSuccessMsg(
              `Don Diayante de ${formatFcfa(res.donation.amount)} enregistré (${res.donation.receiptReference}).`,
            )
          }
        />
      )}

      {confirmTarget && (
        <ConfirmDonationModal
          donation={confirmTarget}
          onClose={() => setConfirmTarget(null)}
          onSuccess={(res) =>
            setSuccessMsg(
              `Promesse de ${formatFcfa(res.donation.amount)} confirmée (${res.donation.receiptReference}) et ajoutée en caisse.`,
            )
          }
        />
      )}
    </div>
  );
}
