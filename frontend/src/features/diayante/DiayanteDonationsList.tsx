import { CheckCircle2 } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../lib/format';
import type { DiayanteDonationDto, DiayanteStatus } from './diayanteApi';

interface DiayanteDonationsListProps {
  donations: DiayanteDonationDto[];
  loading: boolean;
  statusFilter: '' | DiayanteStatus;
  onStatusFilterChange: (next: '' | DiayanteStatus) => void;
  onConfirmClick: (donation: DiayanteDonationDto) => void;
}

const STATUS_TABS: Array<{ value: '' | DiayanteStatus; label: string }> = [
  { value: '', label: 'Tous' },
  { value: 'pending', label: 'En attente' },
  { value: 'confirmed', label: 'Confirmés' },
  { value: 'cancelled', label: 'Annulés' },
];

function DonationStatusBadge({ status }: { status: DiayanteStatus }) {
  const cfg: Record<DiayanteStatus, { label: string; style: string }> = {
    pending: { label: 'En attente', style: 'bg-amber-50 text-[#B45309] border-amber-200' },
    confirmed: { label: 'Confirmé', style: 'bg-emerald-50 text-[#15803D] border-emerald-200' },
    cancelled: { label: 'Annulé', style: 'bg-slate-100 text-slate-600 border-slate-300' },
  };
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg[status].style}`}>
      {cfg[status].label}
    </span>
  );
}

export function DiayanteDonationsList({
  donations,
  loading,
  statusFilter,
  onStatusFilterChange,
  onConfirmClick,
}: DiayanteDonationsListProps) {
  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5E2D9] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#181D16]">
            Promesses & dons Diayante
          </h2>
          <p className="text-xs text-[#707A6A]">{donations.length} don(s) affiché(s)</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => onStatusFilterChange(tab.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                statusFilter === tab.value
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-sm text-[#707A6A]">Chargement des dons Diayante…</div>
      ) : donations.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#707A6A]">
          Aucun don Diayante pour ce filtre.
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Membre</th>
                  <th className="py-3 px-4">Campagne / Cause</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2D9]">
                {donations.map((don) => (
                  <tr
                    key={don.id}
                    className={don.status === 'cancelled' ? 'bg-slate-50/70 opacity-75' : 'hover:bg-[#FAF8F3]/60'}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#404A3B]">
                      {formatDateFr(don.confirmedAt ?? don.declaredAt)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#181D16]">{don.memberFullName}</p>
                      <p className="font-mono text-xs text-[#707A6A]">{don.memberNumber}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#181D16]">
                        {don.campaignName ?? don.causeLabel}
                      </p>
                      {don.receiptReference && (
                        <p className="font-mono text-xs text-[#707A6A]">{don.receiptReference}</p>
                      )}
                      {don.cancellationReason && (
                        <p className="text-xs text-[#B45309]">Motif : {don.cancellationReason}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <DonationStatusBadge status={don.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-[#14532D]">
                      {formatFcfa(don.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {don.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => onConfirmClick(don)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A227]" />
                          <span>Confirmer</span>
                        </button>
                      ) : (
                        <span className="text-xs text-[#707A6A]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#E5E2D9]">
            {donations.map((don) => (
              <div
                key={don.id}
                className={`p-4 space-y-2 ${don.status === 'cancelled' ? 'bg-slate-50/70 opacity-80' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <DonationStatusBadge status={don.status} />
                  <span className="text-xs text-[#707A6A]">
                    {formatDateFr(don.confirmedAt ?? don.declaredAt)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#181D16]">{don.memberFullName}</p>
                    <p className="text-xs text-[#404A3B]">{don.campaignName ?? don.causeLabel}</p>
                    {don.receiptReference && (
                      <p className="font-mono text-xs text-[#707A6A]">{don.receiptReference}</p>
                    )}
                  </div>
                  <span className="font-bold text-sm text-[#14532D] whitespace-nowrap">
                    {formatFcfa(don.amount)}
                  </span>
                </div>
                {don.cancellationReason && (
                  <p className="text-xs text-[#B45309]">Motif : {don.cancellationReason}</p>
                )}
                {don.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onConfirmClick(don)}
                    className="w-full py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirmer
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
