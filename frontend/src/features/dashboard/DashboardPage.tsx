import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { DashboardAlertsSection } from './DashboardAlertsSection';
import {
  DASHBOARD_QUERY_KEY,
  dashboardApi,
  getDashboardApiErrorMessage,
} from './dashboardApi';
import { DashboardStatCards } from './DashboardStatCards';

export function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: ({ signal }) => dashboardApi.get(signal),
  });

  if (dashboardQuery.isLoading) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6 text-sm text-[#707A6A]">
        Chargement du tableau de bord…
      </div>
    );
  }

  if (dashboardQuery.error || !dashboardQuery.data) {
    return (
      <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm">
        {getDashboardApiErrorMessage(
          dashboardQuery.error,
          'Impossible de charger le tableau de bord.',
        )}
      </div>
    );
  }

  const data = dashboardQuery.data;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#C9A227] uppercase tracking-wider">
            Vue synthétique
          </p>
          <h2 className="font-display text-xl font-bold text-[#181D16] mt-0.5">
            {data.dahira.name}
          </h2>
          <p className="text-xs text-[#707A6A] mt-0.5">{data.dahira.city}</p>
        </div>

        <button
          type="button"
          onClick={() => void dashboardQuery.refetch()}
          disabled={dashboardQuery.isFetching}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-xs font-semibold text-[#14532D] hover:bg-emerald-50 disabled:opacity-60 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${dashboardQuery.isFetching ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      <DashboardStatCards
        members={data.members}
        finances={data.finances}
        events={data.events}
      />

      <DashboardAlertsSection alerts={data.alerts} dahiraName={data.dahira.name} />
    </div>
  );
}
