import { CalendarDays, Eye, FolderKanban, MapPin } from 'lucide-react';
import {
  EVENT_TYPES,
  EVENT_TYPE_BADGE_CLASSES,
  EVENT_TYPE_LABELS,
  formatEventDateTime,
  type EventListItemDto,
  type EventPeriodFilter,
  type EventStatus,
  type EventType,
} from './eventsApi';

interface EventsListViewProps {
  events: EventListItemDto[];
  isLoading: boolean;
  period: EventPeriodFilter;
  status: '' | EventStatus;
  type: '' | EventType;
  onPeriodChange: (next: EventPeriodFilter) => void;
  onStatusChange: (next: '' | EventStatus) => void;
  onTypeChange: (next: '' | EventType) => void;
  onSelectEvent: (eventId: string) => void;
}

const PERIOD_TABS: Array<{ value: EventPeriodFilter; label: string }> = [
  { value: 'upcoming', label: 'À venir' },
  { value: 'past', label: 'Passés' },
  { value: 'all', label: 'Tous' },
];

function EventStatusBadge({ status }: { status: EventStatus }) {
  return status === 'scheduled' ? (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
      Planifié
    </span>
  ) : (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-800 border border-red-200">
      Annulé
    </span>
  );
}

export function EventsListView({
  events,
  isLoading,
  period,
  status,
  type,
  onPeriodChange,
  onStatusChange,
  onTypeChange,
  onSelectEvent,
}: EventsListViewProps) {
  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => onPeriodChange(tab.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                period === tab.value
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Statut d’événement"
            value={status}
            onChange={(e) => onStatusChange(e.target.value as '' | EventStatus)}
            className="h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-medium text-[#181D16] focus:outline-none focus:border-[#14532D]"
          >
            <option value="">Tous les statuts</option>
            <option value="scheduled">Planifiés</option>
            <option value="cancelled">Annulés</option>
          </select>

          <select
            aria-label="Type d’événement"
            value={type}
            onChange={(e) => onTypeChange(e.target.value as '' | EventType)}
            className="h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-xs font-medium text-[#181D16] focus:outline-none focus:border-[#14532D]"
          >
            <option value="">Tous les types</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#181D16]">
            Agenda de la dahira
          </h2>
          <span className="text-xs text-[#707A6A]">{events.length} événement(s)</span>
        </div>

        {isLoading ? (
          <div className="p-6 text-sm text-[#707A6A]">Chargement des événements…</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#707A6A]">
            Aucun événement trouvé pour ces critères.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                    <th className="py-3 px-4">Événement</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Date & lieu</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[#FAF8F3]/60">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#181D16]">{ev.title}</p>
                        <div className="flex flex-wrap items-center gap-3 mt-0.5 text-xs text-[#707A6A]">
                          {ev.linkedCollectionsCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <FolderKanban className="w-3.5 h-3.5 text-[#C9A227]" />
                              {ev.linkedCollectionsCount} collecte(s)
                            </span>
                          )}
                          {ev.attendanceSummary && (
                            <span>
                              Présences : {ev.attendanceSummary.presentCount}/
                              {ev.attendanceSummary.totalParticipants} (
                              {ev.attendanceSummary.attendanceRatePercent} %)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${EVENT_TYPE_BADGE_CLASSES[ev.type]}`}
                        >
                          {EVENT_TYPE_LABELS[ev.type]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#404A3B]">
                        <p className="font-medium text-[#181D16]">
                          {formatEventDateTime(ev.startsAt)}
                        </p>
                        {ev.location && (
                          <p className="text-[#707A6A] inline-flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" />
                            <span>{ev.location}</span>
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <EventStatusBadge status={ev.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectEvent(ev.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2D9] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Détails</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#E5E2D9]">
              {events.map((ev) => (
                <div key={ev.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#181D16]">{ev.title}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${EVENT_TYPE_BADGE_CLASSES[ev.type]}`}
                        >
                          {EVENT_TYPE_LABELS[ev.type]}
                        </span>
                        <EventStatusBadge status={ev.status} />
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-[#404A3B] space-y-1">
                    <p className="inline-flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#14532D]" />
                      <span>{formatEventDateTime(ev.startsAt)}</span>
                    </p>
                    {ev.location && (
                      <p className="text-[#707A6A] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{ev.location}</span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectEvent(ev.id)}
                    className="w-full py-2 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-[#14532D] text-xs font-semibold cursor-pointer"
                  >
                    Détails
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
