import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Heart, Plus } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../../lib/format';
import { DeclareDiayanteModal } from '../../diayante/DeclareDiayanteModal';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteStatus,
} from '../../diayante/diayanteApi';

function DiayanteStatusBadge({ status }: { status: DiayanteStatus }) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
        Confirmé
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        En attente
      </span>
    );
  }
  return (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-[#B91C1C] border border-red-200">
      Annulé
    </span>
  );
}

export function MyDiayanteTab() {
  const [declareOpen, setDeclareOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [...DIAYANTE_QUERY_KEY, 'me'],
    queryFn: ({ signal }) => diayanteApi.getMe(signal),
  });

  if (query.isLoading) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
        Chargement de vos dons Diayante…
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
        {getDiayanteApiErrorMessage(query.error, 'Impossible de charger vos Diayante.')}
      </div>
    );
  }

  const summary = query.data?.summary ?? {
    confirmedTotal: 0,
    confirmedCount: 0,
    pendingTotal: 0,
    pendingCount: 0,
  };
  const donations = query.data?.donations ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E2D9] rounded-2xl p-5">
        <div className="grid grid-cols-2 gap-4 flex-1">
          <div>
            <p className="text-xs text-[#707A6A]">Total confirmé ({summary.confirmedCount})</p>
            <p className="font-display text-lg font-bold text-[#14532D]">
              {formatFcfa(summary.confirmedTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#707A6A]">Promesses en attente ({summary.pendingCount})</p>
            <p className="font-display text-lg font-bold text-amber-800">
              {formatFcfa(summary.pendingTotal)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSuccessMsg(null);
            setDeclareOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Faire un Diayante</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {successMsg}
        </div>
      )}

      {donations.length === 0 ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center space-y-2">
          <Heart className="w-8 h-8 text-[#C9A227]/70 mx-auto" />
          <p className="text-sm text-[#707A6A]">
            Vous n’avez encore enregistré aucun Diayante.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
          <ul className="divide-y divide-[#ECE9E0]">
            {donations.map((don) => (
              <li
                key={don.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-sm text-[#181D16]">
                      {don.campaignName ?? don.causeLabel}
                    </p>
                    <DiayanteStatusBadge status={don.status} />
                  </div>
                  <p className="text-xs text-[#707A6A] mt-1">
                    Déclaré le {formatDateFr(don.declaredAt)}
                    {don.receiptReference ? ` · Reçu ${don.receiptReference}` : ''}
                  </p>
                  {don.status === 'cancelled' && don.cancellationReason && (
                    <p className="text-xs text-red-700 mt-0.5">
                      Motif : {don.cancellationReason}
                    </p>
                  )}
                </div>
                <p
                  className={`font-display font-bold text-base shrink-0 ${
                    don.status === 'cancelled'
                      ? 'line-through text-[#707A6A]'
                      : don.status === 'confirmed'
                        ? 'text-[#14532D]'
                        : 'text-amber-800'
                  }`}
                >
                  {formatFcfa(don.amount)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {declareOpen && (
        <DeclareDiayanteModal
          onClose={() => setDeclareOpen(false)}
          onDeclared={() =>
            setSuccessMsg(
              'Votre promesse de Diayante a été enregistrée. Elle sera confirmée dès réception par le trésorier.',
            )
          }
        />
      )}
    </div>
  );
}
