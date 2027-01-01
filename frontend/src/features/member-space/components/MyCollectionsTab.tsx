import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, FolderKanban } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../../lib/format';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type ParticipantPaymentStatus,
} from '../../collections/collectionsApi';

function MyCollectionStatusBadge({ status }: { status: ParticipantPaymentStatus }) {
  if (status === 'paid') {
    return (
      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
        Payé
      </span>
    );
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        Partiel
      </span>
    );
  }
  return (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
      Non payé
    </span>
  );
}

export function MyCollectionsTab() {
  const query = useQuery({
    queryKey: [...COLLECTIONS_QUERY_KEY, 'me'],
    queryFn: ({ signal }) => collectionsApi.getMe(signal),
  });

  if (query.isLoading) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
        Chargement de vos collectes…
      </div>
    );
  }

  if (query.error) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
        {getCollectionApiErrorMessage(query.error, 'Impossible de charger vos collectes.')}
      </div>
    );
  }

  const collections = query.data ?? [];

  if (collections.length === 0) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center space-y-2">
        <FolderKanban className="w-8 h-8 text-[#14532D]/40 mx-auto" />
        <p className="text-sm text-[#707A6A]">
          Vous n’êtes concerné par aucune collecte pour le moment.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {collections.map((col) => (
        <article
          key={col.id}
          className="bg-white border border-[#E5E2D9] rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-[#181D16]">{col.name}</h3>
                <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF8F3] border border-[#E5E2D9] text-[#404A3B]">
                  {col.status === 'open' ? 'Ouverte' : 'Clôturée'}
                </span>
                {col.isMandatory && (
                  <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#C9A227]/15 text-[#584400]">
                    Obligatoire
                  </span>
                )}
              </div>
              {col.description && (
                <p className="text-xs text-[#707A6A] mt-1">{col.description}</p>
              )}
              {col.dueDate && (
                <p className="text-xs text-[#707A6A] mt-0.5">
                  Échéance : {formatDateFr(col.dueDate)}
                </p>
              )}
              {col.event && (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <Link
                    to="/events"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] hover:underline"
                  >
                    <CalendarDays className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
                    <span>Événement : {col.event.title}</span>
                  </Link>
                  {col.event.status === 'cancelled' && (
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                      Événement annulé
                    </span>
                  )}
                </div>
              )}
            </div>
            <MyCollectionStatusBadge status={col.myStatus} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF8F3] p-3.5 rounded-xl border border-[#E5E2D9] text-sm">
            <div>
              <p className="text-xs text-[#707A6A]">Montant attendu</p>
              <p className="font-semibold text-[#181D16]">
                {col.amountPerMember !== null ? formatFcfa(col.amountPerMember) : 'Contribution libre'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#707A6A]">Déjà versé</p>
              <p className="font-semibold text-[#15803D]">{formatFcfa(col.myPaidAmount)}</p>
            </div>
            <div>
              <p className="text-xs text-[#707A6A]">Reste à régler</p>
              <p className="font-semibold text-[#181D16]">{formatFcfa(col.myRemainingAmount)}</p>
            </div>
          </div>

          {col.payments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#707A6A]">
                Mes versements ({col.payments.length})
              </p>
              <ul className="divide-y divide-[#ECE9E0] border border-[#E5E2D9] rounded-xl overflow-hidden text-sm">
                {col.payments.map((p) => (
                  <li
                    key={p.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white"
                  >
                    <div>
                      <span className="font-mono text-xs text-[#181D16]">{p.receiptReference}</span>
                      <span className="mx-2 text-[#D1CEC5]">·</span>
                      <span className="text-xs text-[#707A6A]">{formatDateFr(p.paidAt)}</span>
                      {p.status === 'cancelled' && p.cancellationReason && (
                        <p className="text-xs text-red-700 mt-0.5">
                          Annulé : {p.cancellationReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          p.status === 'cancelled' ? 'line-through text-[#707A6A]' : 'text-[#14532D]'
                        }`}
                      >
                        {formatFcfa(p.amount)}
                      </span>
                      {p.status === 'cancelled' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                          Annulé
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
