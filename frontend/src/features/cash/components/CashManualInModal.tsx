import { useId, useState, type FormEvent } from 'react';
import { ArrowDownLeft, X } from 'lucide-react';
import { getTodayDateInput } from '../../../lib/format';

interface CashManualInModalProps {
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: {
    amount: number;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }) => void;
}

export function CashManualInModal({
  submitting,
  error,
  onClose,
  onSubmit,
}: CashManualInModalProps) {
  const baseId = useId();
  const amountId = `${baseId}-amount`;
  const labelId = `${baseId}-label`;
  const receiptId = `${baseId}-receipt`;
  const dateId = `${baseId}-date`;

  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const [receiptReference, setReceiptReference] = useState('');
  const [occurredAt, setOccurredAt] = useState(getTodayDateInput());
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const parsedAmount = Number(amount);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      setLocalError('Le montant doit être un entier strictement positif en FCFA.');
      return;
    }

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setLocalError('Le libellé est obligatoire.');
      return;
    }

    const trimmedReceipt = receiptReference.trim();
    if (!trimmedReceipt) {
      setLocalError('La référence de reçu est obligatoire.');
      return;
    }

    onSubmit({
      amount: parsedAmount,
      label: trimmedLabel,
      receiptReference: trimmedReceipt,
      occurredAt: occurredAt || undefined,
    });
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
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ArrowDownLeft className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Enregistrer une entrée manuelle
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
          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={amountId} className="block text-sm font-semibold text-[#181D16] mb-1">
                Montant (FCFA)
              </label>
              <input
                id={amountId}
                type="number"
                min={1}
                step={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="ex. 15000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label htmlFor={dateId} className="block text-sm font-semibold text-[#181D16] mb-1">
                Date d’opération
              </label>
              <input
                id={dateId}
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor={labelId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Libellé
            </label>
            <input
              id={labelId}
              type="text"
              required
              maxLength={255}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="ex. Don libre de soutien à la dahira"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={receiptId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Référence de reçu unique
            </label>
            <input
              id={receiptId}
              type="text"
              required
              maxLength={100}
              value={receiptReference}
              onChange={(e) => setReceiptReference(e.target.value)}
              placeholder="ex. ENT-2026-001"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer l’entrée'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
