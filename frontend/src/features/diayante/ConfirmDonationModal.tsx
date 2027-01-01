import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, X } from 'lucide-react';
import { formatDateFr, formatFcfa, getTodayDateInput } from '../../lib/format';
import { CASH_QUERY_KEY } from '../cash/hooks/useCash';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteCashMutationResponse,
  type DiayanteDonationDto,
} from './diayanteApi';

interface ConfirmDonationModalProps {
  donation: DiayanteDonationDto;
  onClose: () => void;
  onSuccess?: (result: DiayanteCashMutationResponse) => void;
}

export function ConfirmDonationModal({
  donation,
  onClose,
  onSuccess,
}: ConfirmDonationModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const [receiptReference, setReceiptReference] = useState('');
  const [receivedAt, setReceivedAt] = useState(getTodayDateInput());
  const [localError, setLocalError] = useState<string | null>(null);

  const confirmMutation = useMutation({
    mutationFn: (payload: { receiptReference: string; receivedAt?: string }) =>
      diayanteApi.confirmDonation(donation.id, payload),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: DIAYANTE_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: CASH_QUERY_KEY });
      onSuccess?.(res);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedReceipt = receiptReference.trim();
    if (!trimmedReceipt) {
      setLocalError('La référence de reçu est obligatoire pour confirmer l’encaissement.');
      return;
    }

    confirmMutation.mutate({
      receiptReference: trimmedReceipt,
      receivedAt: receivedAt || undefined,
    });
  }

  const displayError =
    localError ??
    (confirmMutation.error
      ? getDiayanteApiErrorMessage(confirmMutation.error, 'Confirmation impossible.')
      : null);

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
            <CheckCircle2 className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Confirmer la promesse Diayante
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
              <span className="font-semibold text-[#181D16]">{donation.memberFullName}</span>
              <span className="font-mono text-xs text-[#707A6A]">{donation.memberNumber}</span>
            </div>
            <p className="text-xs text-[#404A3B]">
              Cause : {donation.campaignName ?? donation.causeLabel} · Déclaré le{' '}
              {formatDateFr(donation.declaredAt)}
            </p>
            <p className="text-base font-bold text-[#14532D]">{formatFcfa(donation.amount)}</p>
          </div>

          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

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
              placeholder="ex. REC-DIA-001"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-date`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Date de réception
            </label>
            <input
              id={`${baseId}-date`}
              type="date"
              value={receivedAt}
              onChange={(e) => setReceivedAt(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={confirmMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={confirmMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {confirmMutation.isPending ? 'Confirmation…' : 'Confirmer l’encaissement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
