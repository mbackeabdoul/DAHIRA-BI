import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, X } from 'lucide-react';
import { DASHBOARD_QUERY_KEY } from '../dashboard/dashboardApi';
import {
  EVENTS_QUERY_KEY,
  EVENT_TYPES,
  EVENT_TYPE_LABELS,
  eventsApi,
  getEventApiErrorMessage,
  type EventDetailDto,
  type EventType,
} from './eventsApi';

interface EventFormModalProps {
  mode: 'create' | 'edit';
  initialEvent?: EventDetailDto;
  onClose: () => void;
  onSaved?: (event: EventDetailDto) => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function EventFormModal({ mode, initialEvent, onClose, onSaved }: EventFormModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [type, setType] = useState<EventType>(initialEvent?.type ?? 'reunion');
  const [startsAt, setStartsAt] = useState(toDatetimeLocalValue(initialEvent?.startsAt));
  const [endsAt, setEndsAt] = useState(toDatetimeLocalValue(initialEvent?.endsAt));
  const [location, setLocation] = useState(initialEvent?.location ?? '');
  const [description, setDescription] = useState(initialEvent?.description ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: {
      title: string;
      type: EventType;
      startsAt: string;
      endsAt: string | null;
      location: string | null;
      description: string | null;
    }) =>
      mode === 'edit' && initialEvent
        ? eventsApi.update(initialEvent.id, payload)
        : eventsApi.create(payload),
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: EVENTS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
      onSaved?.(saved);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setLocalError('Le titre de l’événement est obligatoire.');
      return;
    }
    if (!startsAt) {
      setLocalError('La date et l’heure de début sont obligatoires.');
      return;
    }
    const startIso = new Date(startsAt).toISOString();
    let endIso: string | null = null;
    if (endsAt) {
      const parsedEnd = new Date(endsAt);
      if (parsedEnd.getTime() < new Date(startIso).getTime()) {
        setLocalError('La date de fin doit être postérieure ou égale au début.');
        return;
      }
      endIso = parsedEnd.toISOString();
    }

    mutation.mutate({
      title: trimmedTitle,
      type,
      startsAt: startIso,
      endsAt: endIso,
      location: location.trim() || null,
      description: description.trim() || null,
    });
  }

  const displayError =
    localError ??
    (mutation.error
      ? getEventApiErrorMessage(mutation.error, 'Impossible d’enregistrer l’événement.')
      : null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <CalendarPlus className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              {mode === 'edit' ? 'Modifier l’événement' : 'Nouvel événement'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-ev-title`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Titre
            </label>
            <input
              id={`${baseId}-ev-title`}
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ex. Grand Gamou annuel"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-ev-type`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Type d’événement
            </label>
            <select
              id={`${baseId}-ev-type`}
              value={type}
              onChange={(e) => setType(e.target.value as EventType)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${baseId}-start`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Date et heure de début
              </label>
              <input
                id={`${baseId}-start`}
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-end`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Date et heure de fin (facultative)
              </label>
              <input
                id={`${baseId}-end`}
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-location`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Lieu (facultatif)
            </label>
            <input
              id={`${baseId}-location`}
              type="text"
              maxLength={250}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="ex. Siège de la dahira"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-desc`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Description (facultative)
            </label>
            <textarea
              id={`${baseId}-desc`}
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Programme ou consignes pratiques"
              className="w-full p-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={mutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {mutation.isPending
                ? 'Enregistrement…'
                : mode === 'edit'
                  ? 'Enregistrer'
                  : 'Créer l’événement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
