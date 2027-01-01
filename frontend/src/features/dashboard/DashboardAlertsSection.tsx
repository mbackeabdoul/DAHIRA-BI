import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CalendarClock, ExternalLink, MessageCircle } from 'lucide-react';
import { formatDateFr } from '../../lib/format';
import { formatEventDateTime } from '../events/eventsApi';
import type { DashboardAlert } from './dashboardApi';
import { buildWhatsAppShareUrl } from './whatsapp';

interface DashboardAlertsSectionProps {
  alerts: DashboardAlert[];
  dahiraName: string;
}

export function DashboardAlertsSection({ alerts, dahiraName }: DashboardAlertsSectionProps) {
  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#C9A227]" />
          <h2 className="font-display text-base font-bold text-[#181D16]">
            Alertes & rappels prioritaires
          </h2>
        </div>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAF8F3] border border-[#E5E2D9] text-[#404A3B]">
          {alerts.length} alerte(s)
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="p-6 text-center text-sm text-[#707A6A]">
          Aucune alerte urgente pour les 7 prochains jours.
        </div>
      ) : (
        <ul className="divide-y divide-[#E5E2D9]">
          {alerts.map((alert) => {
            const isWarning = alert.severity === 'warning';
            const waUrl = buildWhatsAppShareUrl(alert, dahiraName);
            return (
              <li
                key={alert.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8F3]/60"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 p-2 rounded-xl shrink-0 ${
                      isWarning
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-[#14532D] border border-emerald-200'
                    }`}
                  >
                    {isWarning ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <CalendarClock className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181D16]">{alert.title}</p>
                    <p className="text-xs text-[#404A3B] mt-0.5">{alert.message}</p>
                    {alert.startsAt && (
                      <p className="text-[11px] text-[#707A6A] mt-1">
                        Début : {formatEventDateTime(alert.startsAt)}
                      </p>
                    )}
                    {alert.dueDate && (
                      <p className="text-[11px] text-[#707A6A] mt-1">
                        Échéance : {formatDateFr(alert.dueDate)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                  <Link
                    to={alert.actionPath}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5E2D9] bg-white text-xs font-semibold text-[#14532D] hover:bg-[#FAF8F3]"
                  >
                    <span>Consulter</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21]"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#C9A227]" />
                    <span>Rappel WhatsApp</span>
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
