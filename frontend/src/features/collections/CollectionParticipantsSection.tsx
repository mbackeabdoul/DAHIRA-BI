import { formatDateFr, formatFcfa } from '../../lib/format';
import type {
  CollectionParticipantDetailDto,
  CollectionPaymentDto,
  ParticipantPaymentStatus,
} from './collectionsApi';

interface CollectionParticipantsSectionProps {
  participants: CollectionParticipantDetailDto[];
  payments: CollectionPaymentDto[];
  statusFilter: '' | ParticipantPaymentStatus;
  onStatusFilterChange: (next: '' | ParticipantPaymentStatus) => void;
}

function ParticipantBadge({ participant }: { participant: CollectionParticipantDetailDto }) {
  if (participant.memberStatus === 'disabled') {
    return (
      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
        Compte désactivé
      </span>
    );
  }
  const map: Record<ParticipantPaymentStatus, { label: string; style: string }> = {
    paid: { label: 'Payé', style: 'bg-emerald-50 text-[#15803D] border-emerald-200' },
    partial: { label: 'Partiel', style: 'bg-amber-50 text-[#B45309] border-amber-200' },
    unpaid: { label: 'Non payé', style: 'bg-red-50 text-[#B91C1C] border-red-200' },
  };
  const cfg = map[participant.status];
  return (
    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.style}`}>
      {cfg.label}
    </span>
  );
}

const FILTER_OPTIONS: Array<{ value: '' | ParticipantPaymentStatus; label: string }> = [
  { value: '', label: 'Tous' },
  { value: 'paid', label: 'Payés' },
  { value: 'partial', label: 'Partiels' },
  { value: 'unpaid', label: 'Non payés' },
];

export function CollectionParticipantsSection({
  participants,
  payments,
  statusFilter,
  onStatusFilterChange,
}: CollectionParticipantsSectionProps) {
  const activeParticipants = participants.filter((p) => p.memberStatus === 'active');
  const disabledParticipants = participants.filter((p) => p.memberStatus === 'disabled');

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[#181D16]">
            Participants ({activeParticipants.length} actifs
            {disabledParticipants.length > 0 ? `, ${disabledParticipants.length} désactivé(s)` : ''})
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value || 'all'}
                type="button"
                onClick={() => onStatusFilterChange(opt.value)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-[#14532D] text-white border-[#14532D]'
                    : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {participants.length === 0 ? (
          <p className="text-xs text-[#707A6A] p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
            Aucun participant ne correspond à ce filtre.
          </p>
        ) : (
          <>
            <div className="hidden md:block border border-[#E5E2D9] rounded-xl overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] uppercase text-[#707A6A]">
                    <th className="py-2.5 px-3">Membre</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3 text-right">Versé</th>
                    <th className="py-2.5 px-3 text-right">Reste</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {[...activeParticipants, ...disabledParticipants].map((p) => (
                    <tr
                      key={p.memberId}
                      className={p.memberStatus === 'disabled' ? 'bg-slate-50/70' : ''}
                    >
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-[#181D16]">{p.fullName}</span>
                        <span className="ml-2 font-mono text-[#707A6A]">{p.memberNumber}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <ParticipantBadge participant={p} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#15803D]">
                        {formatFcfa(p.paidAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#404A3B]">
                        {p.expectedAmount !== null ? formatFcfa(p.remainingAmount) : 'Libre'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-2">
              {[...activeParticipants, ...disabledParticipants].map((p) => (
                <div
                  key={p.memberId}
                  className={`p-3 rounded-xl border border-[#E5E2D9] space-y-1.5 ${
                    p.memberStatus === 'disabled' ? 'bg-slate-50' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#181D16]">{p.fullName}</span>
                    <ParticipantBadge participant={p} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#404A3B]">
                    <span className="font-mono text-[#707A6A]">{p.memberNumber}</span>
                    <span>
                      Versé : <strong className="text-[#15803D]">{formatFcfa(p.paidAmount)}</strong>
                      {p.expectedAmount !== null && ` · Reste : ${formatFcfa(p.remainingAmount)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-sm font-bold text-[#181D16]">
          Historique des paiements ({payments.length})
        </h3>
        {payments.length === 0 ? (
          <p className="text-xs text-[#707A6A]">Aucun paiement enregistré pour cette collecte.</p>
        ) : (
          <div className="divide-y divide-[#E5E2D9] border border-[#E5E2D9] rounded-xl overflow-hidden">
            {payments.map((pay) => (
              <div
                key={pay.id}
                className={`p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  pay.status === 'cancelled' ? 'bg-slate-50 opacity-75' : 'bg-white'
                }`}
              >
                <div>
                  <p className={`font-semibold text-[#181D16] ${pay.status === 'cancelled' ? 'line-through' : ''}`}>
                    {pay.memberFullName} ({pay.memberNumber})
                  </p>
                  <p className="font-mono text-[#707A6A]">
                    {pay.receiptReference} · {formatDateFr(pay.paidAt)}
                  </p>
                  {pay.cancellationReason && (
                    <p className="text-[#B45309]">Annulé : {pay.cancellationReason}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-bold text-[#15803D]">{formatFcfa(pay.amount)}</p>
                  {pay.status === 'cancelled' && (
                    <span className="text-[11px] font-semibold text-slate-600">Annulé</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
