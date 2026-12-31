import { useId, useState, type FormEvent } from 'react';
import { Coins, Info, X } from 'lucide-react';
import type { SassOverviewMemberDto } from '../../../api/types';
import { formatFcfa, getTodayDateInput } from '../../../lib/format';

interface SassPaymentModalProps {
  activeMembers: SassOverviewMemberDto[];
  initialMemberId?: string;
  defaultAmount?: number;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: {
    memberId: string;
    amount: number;
    receiptReference: string;
    paidAt?: string;
  }) => void;
}

export function SassPaymentModal({
  activeMembers,
  initialMemberId,
  defaultAmount,
  submitting,
  error,
  onClose,
  onSubmit,
}: SassPaymentModalProps) {
  const baseId = useId();
  const memberIdField = `${baseId}-member`;
  const amountField = `${baseId}-amount`;
  const receiptField = `${baseId}-receipt`;
  const dateField = `${baseId}-paid-at`;

  const resolvedInitialMember =
    initialMemberId && activeMembers.some((m) => m.memberId === initialMemberId)
      ? initialMemberId
      : (activeMembers[0]?.memberId ?? '');

  const [memberId, setMemberId] = useState(resolvedInitialMember);
  const [amount, setAmount] = useState(
    defaultAmount && defaultAmount > 0 ? String(defaultAmount) : '',
  );
  const [receiptReference, setReceiptReference] = useState('');
  const [paidAt, setPaidAt] = useState(getTodayDateInput());
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedMember = activeMembers.find((m) => m.memberId === memberId) ?? null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!memberId) {
      setLocalError('Veuillez sélectionner un membre actif.');
      return;
    }

    const parsedAmount = Number(amount);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      setLocalError('Le montant doit être un entier strictement positif en FCFA.');
      return;
    }

    const trimmedReceipt = receiptReference.trim();
    if (!trimmedReceipt) {
      setLocalError('La référence de reçu est obligatoire.');
      return;
    }

    onSubmit({
      memberId,
      amount: parsedAmount,
      receiptReference: trimmedReceipt,
      paidAt: paidAt || undefined,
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
            <Coins className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Enregistrer un paiement Sass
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

          <div>
            <label
              htmlFor={memberIdField}
              className="block text-sm font-semibold text-[#181D16] mb-1"
            >
              Membre actif
            </label>
            <select
              id={memberIdField}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              {activeMembers.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.fullName} ({m.memberNumber})
                </option>
              ))}
            </select>
            {selectedMember && (
              <p className="text-xs text-[#404A3B] mt-1">
                Reste dû sur le mois affiché :{' '}
                <strong>{formatFcfa(selectedMember.remainingAmount)}</strong>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={amountField}
                className="block text-sm font-semibold text-[#181D16] mb-1"
              >
                Montant (FCFA)
              </label>
              <input
                id={amountField}
                type="number"
                min={1}
                step={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="ex. 2000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label
                htmlFor={dateField}
                className="block text-sm font-semibold text-[#181D16] mb-1"
              >
                Date du paiement
              </label>
              <input
                id={dateField}
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={receiptField}
              className="block text-sm font-semibold text-[#181D16] mb-1"
            >
              Référence de reçu unique
            </label>
            <input
              id={receiptField}
              type="text"
              required
              maxLength={100}
              value={receiptReference}
              onChange={(e) => setReceiptReference(e.target.value)}
              placeholder="ex. REC-2026-001"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-xs text-[#404A3B]">
            <Info className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
            <p>
              Imputation automatique côté serveur : les échéances en retard les plus anciennes sont
              couvertes en premier, puis le mois courant, puis les mois suivants par anticipation.
              Une écriture d’entrée est automatiquement créée en caisse.
            </p>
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
              disabled={submitting || activeMembers.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Validation…' : 'Valider le paiement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
