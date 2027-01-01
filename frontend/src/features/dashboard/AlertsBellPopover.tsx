import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Bell, MessageCircle, X } from 'lucide-react';
import { DASHBOARD_QUERY_KEY, dashboardApi } from './dashboardApi';
import { buildWhatsAppShareUrl } from './whatsapp';

interface AlertsBellPopoverProps {
  enabled?: boolean;
}

export function AlertsBellPopover({ enabled = true }: AlertsBellPopoverProps) {
  const [open, setOpen] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: ({ signal }) => dashboardApi.get(signal),
    enabled,
  });

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!enabled) return null;

  const alerts = dashboardQuery.data?.alerts ?? [];
  const alertsCount = dashboardQuery.data?.alertsCount ?? 0;
  const dahiraName = dashboardQuery.data?.dahira.name ?? 'Dahira-Bi';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Alertes"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/20 md:border-[#E5E2D9] bg-white/10 md:bg-[#FAF8F3] text-white md:text-[#14532D] hover:bg-white/20 md:hover:bg-emerald-50 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {alertsCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C9A227] text-[#181D16] text-[10px] font-bold flex items-center justify-center">
            {alertsCount > 99 ? '99+' : alertsCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Alertes de la dahira"
          className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white text-[#181D16] border border-[#E5E2D9] rounded-2xl shadow-xl z-50 overflow-hidden"
        >
          <div className="bg-[#14532D] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C9A227]" />
              <span className="font-display text-sm font-bold">
                Alertes ({alertsCount})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer les alertes"
              className="p-1 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E5E2D9]">
            {dashboardQuery.isLoading ? (
              <p className="p-4 text-xs text-[#707A6A]">Chargement des alertes…</p>
            ) : alerts.length === 0 ? (
              <p className="p-4 text-xs text-[#707A6A] text-center">
                Aucune alerte urgente actuellement.
              </p>
            ) : (
              alerts.map((alert) => (
                <div key={alert.id} className="p-3.5 space-y-2 hover:bg-[#FAF8F3]">
                  <p className="text-xs font-semibold text-[#181D16]">{alert.title}</p>
                  <p className="text-xs text-[#404A3B]">{alert.message}</p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <Link
                      to={alert.actionPath}
                      onClick={() => setOpen(false)}
                      className="text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      Ouvrir →
                    </Link>
                    <a
                      href={buildWhatsAppShareUrl(alert, dahiraName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#C9A227]" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 bg-[#FAF8F3] border-t border-[#E5E2D9] flex justify-end">
            <Link
              to="/dashboard"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#14532D] hover:underline"
            >
              Voir le tableau de bord →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
