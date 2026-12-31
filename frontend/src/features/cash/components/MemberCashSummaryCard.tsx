import { useId, useState } from 'react';
import { Landmark, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { formatFcfa, formatYearMonth, getCurrentYearMonth } from '../../../lib/format';
import { useCashSummary } from '../hooks/useCash';

export function MemberCashSummaryCard() {
  const monthId = useId();
  const [month, setMonth] = useState(getCurrentYearMonth);
  const { data, isLoading, error } = useCashSummary(month);

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Landmark className="w-5 h-5 text-[#14532D]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#181D16]">
              Synthèse de la caisse
            </h2>
            <p className="text-xs text-[#707A6A]">
              Transparence financière — {formatYearMonth(month)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor={monthId} className="text-xs font-semibold text-[#404A3B] whitespace-nowrap">
            Mois de synthèse
          </label>
          <input
            id={monthId}
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) setMonth(e.target.value);
            }}
            className="h-10 px-3 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-sm font-medium text-[#181D16] focus:outline-none focus:border-[#14532D]"
          />
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-[#707A6A]">Chargement de la synthèse de caisse…</p>
      ) : error || !data ? (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error instanceof ApiError
            ? error.message
            : 'Impossible de charger la synthèse de la caisse.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#14532D] text-white">
            <p className="text-xs text-white/80 font-medium">Solde actuel</p>
            <p className="font-display text-2xl font-bold mt-1">{formatFcfa(data.balance)}</p>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
            <p className="text-xs text-[#707A6A] font-medium">Entrées du mois</p>
            <p className="font-display text-2xl font-bold text-[#15803D] mt-1">
              {formatFcfa(data.monthlyTotalIn)}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
            <p className="text-xs text-[#707A6A] font-medium">Dépenses du mois</p>
            <p className="font-display text-2xl font-bold text-[#B91C1C] mt-1">
              {formatFcfa(data.monthlyTotalOut)}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-xs text-[#404A3B]">
        <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0" />
        <span>Totaux globaux uniquement — aucune écriture nominative</span>
      </div>
    </div>
  );
}
