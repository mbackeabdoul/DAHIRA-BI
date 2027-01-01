import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserCheck, Users } from 'lucide-react';
import { ApiError } from '../../api/httpClient';
import { membersApi } from '../../api/members.api';
import {
  ATTENDANCE_LABELS,
  EVENTS_QUERY_KEY,
  RSVP_LABELS,
  eventsApi,
  getEventApiErrorMessage,
  type EventAttendanceStatus,
  type EventAttendanceSummary,
  type EventParticipantDto,
  type EventStatus,
} from './eventsApi';

interface EventAttendanceSectionProps {
  eventId: string;
  eventStatus: EventStatus;
  summary: EventAttendanceSummary;
  participants: EventParticipantDto[];
}

const ATTENDANCE_OPTIONS: Array<{ value: EventAttendanceStatus; label: string; activeCls: string }> = [
  { value: 'present', label: 'Présent', activeCls: 'bg-[#14532D] text-white border-[#14532D]' },
  { value: 'absent', label: 'Absent', activeCls: 'bg-[#B91C1C] text-white border-[#B91C1C]' },
  { value: 'excused', label: 'Excusé', activeCls: 'bg-amber-600 text-white border-amber-600' },
];

export function EventAttendanceSection({
  eventId,
  eventStatus,
  summary,
  participants,
}: EventAttendanceSectionProps) {
  const qc = useQueryClient();
  const isScheduled = eventStatus === 'scheduled';
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ['members', 'active-for-events'],
    queryFn: ({ signal }) => membersApi.list({ status: 'active' }, signal),
    enabled: pickerOpen && isScheduled,
    retry: false,
  });

  const syncMutation = useMutation({
    mutationFn: (payload: { mode: 'all_active' } | { mode: 'selected'; memberIds: string[] }) =>
      eventsApi.syncParticipants(eventId, payload),
    onSuccess: (res) => {
      setErrorMsg(null);
      setFeedback(`Liste des participants mise à jour (${res.participants.length} participant(s)).`);
      setPickerOpen(false);
      setSelectedIds([]);
      void qc.invalidateQueries({ queryKey: EVENTS_QUERY_KEY });
    },
    onError: (err) => {
      setFeedback(null);
      setErrorMsg(getEventApiErrorMessage(err, 'Impossible de mettre à jour les participants.'));
    },
  });

  const attendanceMutation = useMutation({
    mutationFn: (entry: { memberId: string; status: EventAttendanceStatus }) =>
      eventsApi.markAttendance(eventId, [entry]),
    onSuccess: () => {
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: EVENTS_QUERY_KEY });
    },
    onError: (err) => {
      setErrorMsg(getEventApiErrorMessage(err, 'Impossible d’enregistrer cette présence.'));
    },
  });

  const isMembersForbidden =
    membersQuery.error instanceof ApiError && membersQuery.error.status === 403;

  function toggleMember(memberId: string) {
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
          <p className="text-[11px] text-[#707A6A] uppercase font-semibold">Présents</p>
          <p className="font-display text-lg font-bold text-[#14532D] mt-0.5">
            {summary.presentCount} / {summary.totalParticipants}
          </p>
          <p className="text-[11px] text-[#707A6A]">Taux : {summary.attendanceRatePercent} %</p>
        </div>
        <div className="p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
          <p className="text-[11px] text-[#707A6A] uppercase font-semibold">Absents</p>
          <p className="font-display text-lg font-bold text-[#B91C1C] mt-0.5">
            {summary.absentCount}
          </p>
          <p className="text-[11px] text-[#707A6A]">Excusés : {summary.excusedCount}</p>
        </div>
        <div className="p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
          <p className="text-[11px] text-[#707A6A] uppercase font-semibold">Non pointés</p>
          <p className="font-display text-lg font-bold text-[#181D16] mt-0.5">
            {summary.unmarkedCount}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
          <p className="text-[11px] text-[#707A6A] uppercase font-semibold">Intentions RSVP</p>
          <p className="text-xs text-[#404A3B] mt-1">
            Oui : <strong>{summary.rsvpGoingCount}</strong> · Peut-être :{' '}
            <strong>{summary.rsvpMaybeCount}</strong> · Non :{' '}
            <strong>{summary.rsvpNotGoingCount}</strong>
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-xs">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
          {errorMsg}
        </div>
      )}

      {isScheduled && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => syncMutation.mutate({ mode: 'all_active' })}
            disabled={syncMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#C9A227]" />
            <span>Ajouter tous les membres actifs</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E2D9] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#FAF8F3] cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Sélectionner des membres</span>
          </button>
        </div>
      )}

      {pickerOpen && isScheduled && (
        <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-3">
          {membersQuery.isLoading ? (
            <p className="text-xs text-[#707A6A]">Chargement des membres actifs…</p>
          ) : isMembersForbidden ? (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
              La sélection nominative requiert la permission de gestion des membres. Vous pouvez
              utiliser « Tous les membres actifs » ci-dessus.
            </p>
          ) : membersQuery.error ? (
            <p className="text-xs text-red-800">
              {getEventApiErrorMessage(membersQuery.error, 'Impossible de charger les membres.')}
            </p>
          ) : (
            <>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {(membersQuery.data ?? []).map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 text-xs text-[#181D16] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(m.id)}
                      onChange={() => toggleMember(m.id)}
                      className="accent-[#14532D]"
                    />
                    <span className="font-medium">{m.fullName}</span>
                    <span className="text-[#707A6A]">({m.memberNumber})</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={selectedIds.length === 0 || syncMutation.isPending}
                  onClick={() => syncMutation.mutate({ mode: 'selected', memberIds: selectedIds })}
                  className="px-3.5 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Ajouter la sélection ({selectedIds.length})
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {participants.length === 0 ? (
        <p className="text-sm text-[#707A6A] text-center py-6">
          Aucun participant inscrit pour le moment.
        </p>
      ) : (
        <div className="divide-y divide-[#E5E2D9] border border-[#E5E2D9] rounded-2xl overflow-hidden">
          {participants.map((p) => {
            const canMark = isScheduled && p.memberStatus === 'active';
            return (
              <div
                key={p.memberId}
                className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#181D16]">{p.fullName}</p>
                    <span className="text-xs text-[#707A6A]">{p.memberNumber}</span>
                    {p.memberStatus === 'disabled' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                        Compte désactivé
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#707A6A] mt-0.5">
                    Intention RSVP :{' '}
                    <strong className="text-[#404A3B]">
                      {p.rsvpStatus ? RSVP_LABELS[p.rsvpStatus] : 'Sans réponse'}
                    </strong>
                  </p>
                </div>

                {canMark ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {ATTENDANCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={attendanceMutation.isPending}
                        onClick={() =>
                          attendanceMutation.mutate({ memberId: p.memberId, status: opt.value })
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          p.attendanceStatus === opt.value
                            ? opt.activeCls
                            : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-[#404A3B]">
                    Présence officielle :{' '}
                    {p.attendanceStatus ? ATTENDANCE_LABELS[p.attendanceStatus] : 'Non pointé'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
