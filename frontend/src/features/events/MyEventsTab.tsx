import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, MapPin } from 'lucide-react';
import {
  ATTENDANCE_LABELS,
  EVENTS_QUERY_KEY,
  EVENT_TYPE_BADGE_CLASSES,
  EVENT_TYPE_LABELS,
  eventsApi,
  formatEventDateTime,
  getEventApiErrorMessage,
  type EventPeriodFilter,
  type EventRsvpStatus,
} from './eventsApi';

const PERIOD_TABS: Array<{ value: EventPeriodFilter; label: string }> = [
  { value: 'upcoming', label: 'À venir' },
  { value: 'past', label: 'Passés' },
  { value: 'all', label: 'Tous' },
];

const RSVP_OPTIONS: Array<{ value: EventRsvpStatus; label: string }> = [
  { value: 'going', label: 'Participe' },
  { value: 'maybe', label: 'Peut-être' },
  { value: 'not_going', label: 'Absent' },
];

export function MyEventsTab() {
  const qc = useQueryClient();
  const [period, setPeriod] = useState<EventPeriodFilter>('upcoming');
  const [rsvpError, setRsvpError] = useState<string | null>(null);

  const myEventsQuery = useQuery({
    queryKey: [...EVENTS_QUERY_KEY, 'me', period],
    queryFn: ({ signal }) => eventsApi.getMe({ period }, signal),
  });

  const rsvpMutation = useMutation({
    mutationFn: ({ eventId, status }: { eventId: string; status: EventRsvpStatus }) =>
      eventsApi.upsertRsvp(eventId, status),
    onSuccess: () => {
      setRsvpError(null);
      void qc.invalidateQueries({ queryKey: [...EVENTS_QUERY_KEY, 'me'] });
    },
    onError: (err) => {
      setRsvpError(getEventApiErrorMessage(err, 'Impossible d’enregistrer votre intention RSVP.'));
    },
  });

  const events = myEventsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {PERIOD_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setPeriod(tab.value)}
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

      {myEventsQuery.error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {getEventApiErrorMessage(myEventsQuery.error, 'Impossible de charger vos événements.')}
        </div>
      )}

      {rsvpError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {rsvpError}
        </div>
      )}

      {myEventsQuery.isLoading ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6 text-sm text-[#707A6A]">
          Chargement des événements de votre dahira…
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
          Aucun événement disponible pour cette période.
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <article
              key={ev.id}
              className="bg-white border border-[#E5E2D9] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[#181D16]">{ev.title}</h3>
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${EVENT_TYPE_BADGE_CLASSES[ev.type]}`}
                    >
                      {EVENT_TYPE_LABELS[ev.type]}
                    </span>
                    {ev.status === 'cancelled' && (
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 text-red-800 border border-red-200">
                        Annulé
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#404A3B]">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5 text-[#14532D]" />
                      {formatEventDateTime(ev.startsAt)}
                    </span>
                    {ev.location && (
                      <span className="inline-flex items-center gap-1 text-[#707A6A]">
                        <MapPin className="w-3.5 h-3.5" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold text-[#707A6A] uppercase">
                    Présence officielle
                  </p>
                  <span
                    className={`inline-flex mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      ev.myAttendanceStatus === 'present'
                        ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                        : ev.myAttendanceStatus === 'absent'
                          ? 'bg-red-50 text-red-800 border-red-200'
                          : ev.myAttendanceStatus === 'excused'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {ev.myAttendanceStatus ? ATTENDANCE_LABELS[ev.myAttendanceStatus] : 'Non pointé'}
                  </span>
                </div>
              </div>

              {ev.status === 'cancelled' && ev.cancellationReason && (
                <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  Motif d’annulation : {ev.cancellationReason}
                </p>
              )}

              <div className="pt-2 border-t border-[#E5E2D9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#404A3B]">
                  Mon intention de participation (RSVP)
                </span>
                {ev.status === 'scheduled' ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {RSVP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={rsvpMutation.isPending}
                        onClick={() => rsvpMutation.mutate({ eventId: ev.id, status: opt.value })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          ev.myRsvpStatus === opt.value
                            ? 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-[#707A6A]">Événement annulé : RSVP fermé</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
