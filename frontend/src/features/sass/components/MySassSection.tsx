import { Calendar, Coins, Receipt, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import {
  formatDateFr,
  formatFcfa,
  formatYearMonth,
  formatYearMonthShort,
} from '../../../lib/format';
import { useMySass } from '../hooks/useSass';
import { SassStatusBadge } from './SassStatusBadge';

export function MySassSection() {
  const { data, isLoading, error } = useMySass();

  if (isLoading) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6 text-sm text-[#707A6A]">
        Chargement de votre situation Sass mensuel…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm">
        {error instanceof ApiError
          ? error.message
          : 'Impossible de charger votre suivi Sass mensuel.'}
      </div>
    );
  }

  const recentMonths = data.months.slice(-12);

  return (
    <div className="space-y-6">
      {/* Personal status header card */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-[#14532D]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#181D16]">
                Mon Sass mensuel
              </h2>
              <p className="text-xs text-[#707A6A]">
                Mois de référence : {formatYearMonth(data.currentMonth)}
              </p>
            </div>
          </div>
          <SassStatusBadge status={data.sassStatus} memberStatus={data.member.status} />
        </div>

        {!data.config ? (
          <p className="text-sm text-[#404A3B] bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-4">
            Le Sass mensuel n’a pas encore été configuré par votre dahira.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-3.5">
              <p className="text-xs text-[#707A6A]">Cotisation du mois</p>
              <p className="font-display text-lg font-bold text-[#14532D] mt-0.5">
                {formatFcfa(data.config.currentMonthAmount)}
              </p>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-3.5">
              <p className="text-xs text-[#707A6A]">Échéance mensuelle</p>
              <p className="font-display text-lg font-bold text-[#181D16] mt-0.5">
                Le {data.config.dueDay} du mois
              </p>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-3.5">
              <p className="text-xs text-[#707A6A]">Mois échus impayés</p>
              <p
                className={`font-display text-lg font-bold mt-0.5 ${
                  data.unpaidDueMonthsCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {data.unpaidDueMonthsCount}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Monthly timeline */}
      {recentMonths.length > 0 && (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#14532D]" />
            <h3 className="font-display text-base font-bold text-[#181D16]">
              Frise des derniers mois
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {recentMonths.map((item) => (
              <div
                key={item.month}
                className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[#181D16]">
                    {formatYearMonthShort(item.month)}
                  </span>
                </div>
                <SassStatusBadge status={item.status} />
                {item.status === 'exempt' ? (
                  <p className="text-xs text-[#404A3B] truncate" title={item.exemptionReason ?? ''}>
                    {item.exemptionReason || 'Exonéré'}
                  </p>
                ) : (
                  <p className="text-xs text-[#404A3B]">
                    {formatFcfa(item.paidAmount)} / {formatFcfa(item.expectedAmount)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment history */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-[#14532D]" />
          <h3 className="font-display text-base font-bold text-[#181D16]">
            Historique de mes paiements
          </h3>
        </div>

        {data.payments.length === 0 ? (
          <p className="text-sm text-[#707A6A]">Aucun paiement enregistré pour le moment.</p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Référence reçu</th>
                    <th className="py-2.5 pr-4">Mois couverts</th>
                    <th className="py-2.5 pr-4 text-right">Montant</th>
                    <th className="py-2.5">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {data.payments.map((p) => (
                    <tr key={p.id} className={p.status === 'cancelled' ? 'opacity-75' : ''}>
                      <td className="py-3 pr-4 whitespace-nowrap text-[#404A3B]">
                        {formatDateFr(p.paidAt)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#181D16]">
                        {p.receiptReference}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#404A3B]">
                        {p.allocations
                          .map(
                            (a) => `${formatYearMonthShort(a.month)} (${formatFcfa(a.allocatedAmount)})`,
                          )
                          .join(', ')}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold whitespace-nowrap text-[#181D16]">
                        {formatFcfa(p.amount)}
                      </td>
                      <td className="py-3">
                        {p.status === 'cancelled' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-[#B91C1C] border border-red-200">
                              Annulé
                            </span>
                            {p.cancellationReason && (
                              <p className="text-xs text-[#707A6A]">
                                Motif : {p.cancellationReason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
                            Validé
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden space-y-3">
              {data.payments.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#181D16]">
                      {p.receiptReference}
                    </span>
                    {p.status === 'cancelled' ? (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-[#B91C1C] border border-red-200">
                        Annulé
                      </span>
                    ) : (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
                        Validé
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#707A6A]">{formatDateFr(p.paidAt)}</span>
                    <span className="font-bold text-[#14532D]">{formatFcfa(p.amount)}</span>
                  </div>
                  {p.allocations.length > 0 && (
                    <p className="text-xs text-[#404A3B]">
                      Mois :{' '}
                      {p.allocations.map((a) => formatYearMonthShort(a.month)).join(', ')}
                    </p>
                  )}
                  {p.status === 'cancelled' && p.cancellationReason && (
                    <p className="text-xs text-[#B91C1C]">Motif : {p.cancellationReason}</p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Exemptions history */}
      {data.exemptions.length > 0 && (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#14532D]" />
            <h3 className="font-display text-base font-bold text-[#181D16]">Mes exonérations</h3>
          </div>
          <ul className="divide-y divide-[#E5E2D9] text-sm">
            {data.exemptions.map((ex) => (
              <li key={ex.id} className="py-2.5 flex flex-col sm:flex-row sm:justify-between gap-1">
                <span className="font-semibold text-[#181D16]">{formatYearMonth(ex.month)}</span>
                <span className="text-xs text-[#404A3B]">
                  {ex.reason || 'Exonération accordée'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
