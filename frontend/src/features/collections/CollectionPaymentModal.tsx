import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Coins, X } from 'lucide-react';
import { formatFcfa, getTodayDateInput } from '../../lib/format';
import { CASH_QUERY_KEY } from '../cash/hooks/useCash';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type RecordCollectionPaymentResponse,
} from './collectionsApi';

export interface EligibleCollectionMember {
  memberId: string;
  fullName: string;
  memberNumber: string;
  remainingAmount?: number;
}

interface CollectionPaymentModalProps {
  collectionId: string;
  collectionName: string;
  defaultAmount?: number | null;
  eligibleMembers: EligibleCollectionMember[];
  initialMemberId?: string;
  onClose: () => void;
  onSuccess?: (result: RecordCollectionPaymentResponse) => void;
}

export function CollectionPaymentModal({
  collectionId,
  collectionName,
  defaultAmount,
  eligibleMembers,
  initialMemberId,
  onClose,
  onSuccess,
}: CollectionPaymentModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const resolvedInitialMember =
    initialMemberId && eligibleMembers.some((m) => m.memberId === initialMemberId)
      ? initialMemberId
      : (eligibleMembers[0]?.memberId ?? '');

  const [memberId, setMemberId] = useState(resolvedInitialMember);
  const [amount, setAmount] = useState(
    defaultAmount && defaultAmount > 0 ? String(defaultAmount) : '',
  );
  const [receiptReference, setReceiptReference] = useState('');
  const [paidAt, setPaidAt] = useState(getTodayDateInput());
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedMember = eligibleMembers.find((m) => m.memberId === memberId) ?? null;

  const paymentMutation = useMutation({
    mutationFn: (payload: {
      memberId: string;
      amount: number;
      receiptReference: string;
      paidAt?: string;
    }) => collectionsApi.recordPayment(collectionId, payload),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: CASH_QUERY_KEY });
      onSuccess?.(res);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (!memberId) {
      setLocalError('Veuillez sélectionner un membre actif dans le périmètre.');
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

    paymentMutation.mutate({
      memberId,
      amount: parsedAmount,
      receiptReference: trimmedReceipt,
      paidAt: paidAt || undefined,
    });
  }

  const displayError =
    localError ??
    (paymentMutation.error
      ? getCollectionApiErrorMessage(paymentMutation.error, 'Enregistrement du paiement impossible.')
      : null);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <Coins className="w-5 h-5 text-[#C9A227] shrink-0" />
            <div className="min-w-0">
              <h2 id={`${baseId}-title`} className="font-display text-lg font-bold leading-tight">
                Enregistrer un paiement
              </h2>
              <p className="text-xs text-white/80 truncate">{collectionName}</p>
            </div>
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
            <label htmlFor={`${baseId}-member`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Membre actif
            </label>
            <select
              id={`${baseId}-member`}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              {eligibleMembers.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.fullName} ({m.memberNumber})
                </option>
              ))}
            </select>
            {selectedMember &&
              selectedMember.remainingAmount !== undefined &&
              selectedMember.remainingAmount > 0 && (
                <p className="text-xs text-[#404A3B] mt-1">
                  Reste attendu : <strong>{formatFcfa(selectedMember.remainingAmount)}</strong>
                </p>
              )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${baseId}-amount`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Montant (FCFA)
              </label>
              <input
                id={`${baseId}-amount`}
                type="number"
                min={1}
                step={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="ex. 5000"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-date`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Date du paiement
              </label>
              <input
                id={`${baseId}-date`}
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${baseId}-receipt`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Référence de reçu unique
            </label>
            <input
              id={`${baseId}-receipt`}
              type="text"
              required
              maxLength={100}
              value={receiptReference}
              onChange={(e) => setReceiptReference(e.target.value)}
              placeholder="ex. REC-COL-001"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={paymentMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={paymentMutation.isPending || eligibleMembers.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {paymentMutation.isPending ? 'Validation…' : 'Valider le paiement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
