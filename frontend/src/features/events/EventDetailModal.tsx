import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, CalendarDays, FolderKanban, MapPin, Pencil, X } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../lib/format';
import { CancelEventModal } from './CancelEventModal';
import { EventAttendanceSection } from './EventAttendanceSection';
import { EventFormModal } from './EventFormModal';
import {
  ATTENDANCE_LABELS,
  EVENTS_QUERY_KEY,
  EVENT_TYPE_BADGE_CLASSES,
  EVENT_TYPE_LABELS,
  RSVP_LABELS,
  eventsApi,
  formatEventDateTime,
  getEventApiErrorMessage,
  hasFinanceCollectionAmounts,
} from './eventsApi';

interface EventDetailModalProps {
  eventId: string;
  canManageEvents: boolean;
  onClose: () => void;
}

export function EventDetailModal({ eventId, canManageEvents, onClose }: EventDetailModalProps) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<'details' | 'attendance'>('details');
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: [...EVENTS_QUERY_KEY, 'detail', eventId],
    queryFn: ({ signal }) => eventsApi.getDetail(eventId, signal),
  });

  const ev = detailQuery.data;
  const isScheduled = ev?.status === 'scheduled';
  const showAttendanceTab = canManageEvents && Boolean(ev?.attendanceSummary);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`${baseId}-title`} className="font-display text-lg font-bold truncate">
                {ev?.title ?? 'Détail de l’événement'}
              </h2>
              {ev && (
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    ev.status === 'scheduled'
                      ? 'bg-[#C9A227] text-[#181D16]'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {ev.status === 'scheduled' ? 'Planifié' : 'Annulé'}
                </span>
              )}
            </div>
            {ev && (
              <p className="text-xs text-white/80 mt-0.5">
                {EVENT_TYPE_LABELS[ev.type]} · {formatEventDateTime(ev.startsAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {feedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
              {feedback}
            </div>
          )}

          {detailQuery.isLoading ? (
            <p className="text-sm text-[#707A6A]">Chargement du détail…</p>
          ) : detailQuery.error || !ev ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {getEventApiErrorMessage(detailQuery.error, 'Impossible de charger cet événement.')}
            </div>
          ) : (
            <>
              {ev.status === 'cancelled' && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs space-y-1">
                  <p className="font-semibold">Événement annulé</p>
                  {ev.cancellationReason && <p>Motif : {ev.cancellationReason}</p>}
                  {ev.cancelledAt && <p>Annulé le {formatEventDateTime(ev.cancelledAt)}</p>}
                </div>
              )}

              {canManageEvents && isScheduled && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E2D9] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#FAF8F3] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Modifier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#B91C1C] bg-white text-[#B91C1C] text-xs font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Annuler l’événement</span>
                  </button>
                </div>
              )}

              {showAttendanceTab && (
                <div className="flex items-center gap-2 border-b border-[#E5E2D9] pb-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      activeTab === 'details'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#404A3B] hover:bg-[#FAF8F3]'
                    }`}
                  >
                    Informations
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('attendance')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      activeTab === 'attendance'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#404A3B] hover:bg-[#FAF8F3]'
                    }`}
                  >
                    Participants & présences ({ev.attendanceSummary?.totalParticipants ?? 0})
                  </button>
                </div>
              )}

              {activeTab === 'details' || !showAttendanceTab ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-2 text-sm text-[#404A3B]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${EVENT_TYPE_BADGE_CLASSES[ev.type]}`}
                      >
                        {EVENT_TYPE_LABELS[ev.type]}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs">
                        <CalendarDays className="w-3.5 h-3.5 text-[#14532D]" />
                        {formatEventDateTime(ev.startsAt)}
                        {ev.endsAt ? ` → ${formatEventDateTime(ev.endsAt)}` : ''}
                      </span>
                    </div>
                    {ev.location && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-[#404A3B]">
                        <MapPin className="w-3.5 h-3.5 text-[#14532D]" />
                        <span>{ev.location}</span>
                      </p>
                    )}
                    {ev.description && <p className="text-sm text-[#181D16] pt-1">{ev.description}</p>}
                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E5E2D9] text-xs">
                      <span>
                        Mon intention RSVP :{' '}
                        <strong>{ev.myRsvpStatus ? RSVP_LABELS[ev.myRsvpStatus] : 'Non renseignée'}</strong>
                      </span>
                      <span>
                        Ma présence officielle :{' '}
                        <strong>
                          {ev.myAttendanceStatus
                            ? ATTENDANCE_LABELS[ev.myAttendanceStatus]
                            : 'Non pointée'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="w-4 h-4 text-[#C9A227]" />
                      <h3 className="font-display text-sm font-bold text-[#181D16]">
                        Collectes liées ({ev.linkedCollections.length})
                      </h3>
                    </div>

                    {ev.linkedCollections.length === 0 ? (
                      <p className="text-xs text-[#707A6A]">Aucune collecte rattachée.</p>
                    ) : (
                      <div className="space-y-2">
                        {ev.linkedCollections.map((col) => (
                          <div
                            key={col.id}
                            className="p-3.5 rounded-xl border border-[#E5E2D9] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#181D16]">{col.name}</p>
                              <p className="text-xs text-[#707A6A]">
                                {col.status === 'open' ? 'Ouverte' : 'Clôturée'}
                                {col.isMandatory ? ' · Obligatoire' : ' · Facultative'}
                                {col.dueDate ? ` · Échéance ${formatDateFr(col.dueDate)}` : ''}
                              </p>
                            </div>
                            {hasFinanceCollectionAmounts(col) && (
                              <div className="text-left sm:text-right text-xs">
                                <p className="font-bold text-[#14532D]">
                                  {formatFcfa(col.totalCollected)} /{' '}
                                  {formatFcfa(col.effectiveTargetAmount)}
                                </p>
                                <p className="text-[#707A6A]">{col.progressPercent} % collecté</p>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                ev.attendanceSummary && (
                  <EventAttendanceSection
                    eventId={ev.id}
                    eventStatus={ev.status}
                    summary={ev.attendanceSummary}
                    participants={ev.participants ?? []}
                  />
                )
              )}
            </>
          )}
        </div>
      </div>

      {editOpen && ev && (
        <EventFormModal
          mode="edit"
          initialEvent={ev}
          onClose={() => setEditOpen(false)}
          onSaved={() => setFeedback('Événement mis à jour avec succès.')}
        />
      )}

      {cancelOpen && ev && (
        <CancelEventModal
          eventId={ev.id}
          eventTitle={ev.title}
          onClose={() => setCancelOpen(false)}
          onCancelled={() => setFeedback('Événement annulé. Les collectes et la caisse restent intactes.')}
        />
      )}
    </div>
  );
}
