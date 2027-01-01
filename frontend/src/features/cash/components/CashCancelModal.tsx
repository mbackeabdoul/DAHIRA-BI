import { useId, useState, type FormEvent } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { CashEntryDto } from '../../../api/types';
import { formatDateFr, formatFcfa } from '../../../lib/format';

interface CashCancelModalProps {
  entry: CashEntryDto;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function CashCancelModal({
  entry,
  submitting,
  error,
  onClose,
  onConfirm,
}: CashCancelModalProps) {
  const baseId = useId();
  const reasonId = `${baseId}-reason`;
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const isLinkedToSass = entry.sassPaymentId !== null || entry.entryType === 'sass_monthly';
  const isLinkedToCollection =
    Boolean(entry.collectionPaymentId) || entry.entryType === 'collection';
  const isLinkedToDiayante =
    Boolean(entry.diayanteDonationId) || entry.entryType === 'diayante';

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError('Le motif d’annulation est obligatoire.');
      return;
    }

    onConfirm(trimmed);
  }

  const displayError = localError ?? error;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#B91C1C] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="w-5 h-5" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Annuler par contre-écriture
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
          <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-sm space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#181D16]">
                {entry.receiptReference}
              </span>
              <span className="text-xs text-[#707A6A]">{formatDateFr(entry.occurredAt)}</span>
            </div>
            <p className="font-semibold text-[#181D16]">{entry.label}</p>
            <p className="text-sm font-bold text-[#14532D]">{formatFcfa(entry.amount)}</p>
          </div>

          {isLinkedToSass && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p>
                <strong>Attention — écriture liée à un paiement Sass :</strong> l’annulation de
                cette écriture annulera automatiquement le paiement Sass associé et déclenchera le
                recalcul immédiat des échéances et du statut mensuel du membre.
              </p>
            </div>
          )}

          {isLinkedToCollection && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p>
                <strong>Attention — écriture liée à un paiement de collecte :</strong> l’annulation
                annulera automatiquement le paiement de collecte associé et recalculera la
                progression de la collecte.
              </p>
            </div>
          )}

          {isLinkedToDiayante && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p>
                <strong>Attention — écriture liée à un Diayante :</strong> l’annulation annulera
                automatiquement le don Diayante associé et recalculera les totaux.
              </p>
            </div>
          )}

          <p className="text-xs text-[#404A3B]">
            L’écriture d’origine reste conservée dans le journal immuable. Une contre-écriture
            unique datée et signée sera ajoutée pour neutraliser son montant.
          </p>

          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={reasonId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Motif d’annulation (obligatoire)
            </label>
            <textarea
              id={reasonId}
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Précisez la raison exacte de l’annulation (ex. Erreur de saisie du montant)"
              className="w-full p-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Annulation…' : 'Confirmer l’annulation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
