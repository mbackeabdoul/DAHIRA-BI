import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, X } from 'lucide-react';
import { COLLECTIONS_QUERY_KEY } from '../collections/collectionsApi';
import { DASHBOARD_QUERY_KEY } from '../dashboard/dashboardApi';
import {
  EVENTS_QUERY_KEY,
  eventsApi,
  getEventApiErrorMessage,
  type EventDetailDto,
} from './eventsApi';

interface CancelEventModalProps {
  eventId: string;
  eventTitle: string;
  onClose: () => void;
  onCancelled?: (event: EventDetailDto) => void;
}

export function CancelEventModal({
  eventId,
  eventTitle,
  onClose,
  onCancelled,
}: CancelEventModalProps) {
  const baseId = useId();
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const cancelMutation = useMutation({
    mutationFn: (trimmedReason: string) => eventsApi.cancel(eventId, trimmedReason),
    onSuccess: (updated) => {
      void qc.invalidateQueries({ queryKey: EVENTS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
      onCancelled?.(updated);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError('Le motif d’annulation est obligatoire.');
      return;
    }
    cancelMutation.mutate(trimmed);
  }

  const displayError =
    localError ??
    (cancelMutation.error
      ? getEventApiErrorMessage(cancelMutation.error, 'Impossible d’annuler cet événement.')
      : null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#B91C1C] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Annuler l’événement
            </h2>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-sm text-[#181D16]">
            Vous êtes sur le point d’annuler <strong>{eventTitle}</strong>.
          </p>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
            L’événement est conservé dans l’historique (aucune suppression physique). Les collectes
            rattachées et les écritures de caisse restent totalement intactes.
          </div>

          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-reason`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Motif d’annulation
            </label>
            <textarea
              id={`${baseId}-reason`}
              rows={3}
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Précisez la raison de l’annulation…"
              className="w-full p-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#B91C1C]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={cancelMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Retour
            </button>
            <button
              type="submit"
              disabled={cancelMutation.isPending}
              className="px-4 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {cancelMutation.isPending ? 'Annulation…' : 'Confirmer l’annulation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
