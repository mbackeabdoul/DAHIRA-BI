import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HandCoins, X } from 'lucide-react';
import { getTodayDateInput } from '../../lib/format';
import {
  FINANCE_ACTIVE_MEMBERS_QUERY_KEY,
  fetchActiveFinanceMembers,
} from '../cash/financeMembersApi';
import { CASH_QUERY_KEY } from '../cash/hooks/useCash';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteCampaignPublicDto,
  type DiayanteCashMutationResponse,
} from './diayanteApi';

interface DirectDonationModalProps {
  openCampaigns: DiayanteCampaignPublicDto[];
  onClose: () => void;
  onSuccess?: (result: DiayanteCashMutationResponse) => void;
}

export function DirectDonationModal({
  openCampaigns,
  onClose,
  onSuccess,
}: DirectDonationModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const membersQuery = useQuery({
    queryKey: FINANCE_ACTIVE_MEMBERS_QUERY_KEY,
    queryFn: ({ signal }) => fetchActiveFinanceMembers(signal),
  });

  const activeMembers = membersQuery.data ?? [];
  const [memberId, setMemberId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [causeLabel, setCauseLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [receiptReference, setReceiptReference] = useState('');
  const [receivedAt, setReceivedAt] = useState(getTodayDateInput());
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveMemberId = memberId || activeMembers[0]?.id || '';

  const directMutation = useMutation({
    mutationFn: (payload: Parameters<typeof diayanteApi.createDirectDonation>[0]) =>
      diayanteApi.createDirectDonation(payload),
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

    if (!effectiveMemberId) {
      setLocalError('Veuillez sélectionner un membre actif.');
      return;
    }

    const trimmedCause = causeLabel.trim();
    if (!campaignId && !trimmedCause) {
      setLocalError('Choisissez une campagne ouverte ou indiquez une cause libre.');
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

    directMutation.mutate({
      memberId: effectiveMemberId,
      campaignId: campaignId || undefined,
      causeLabel: trimmedCause || undefined,
      amount: parsedAmount,
      receiptReference: trimmedReceipt,
      receivedAt: receivedAt || undefined,
    });
  }

  const membersLoadError = membersQuery.error
    ? getDiayanteApiErrorMessage(
        membersQuery.error,
        'Impossible de charger la liste des membres actifs.',
      )
    : null;

  const displayError =
    localError ??
    (directMutation.error
      ? getDiayanteApiErrorMessage(directMutation.error, 'Enregistrement du don impossible.')
      : null) ??
    membersLoadError;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-md max-h-[90vh] flex flex-col bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <HandCoins className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Enregistrer un don Diayante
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
            <label htmlFor={`${baseId}-member`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Membre actif
            </label>
            <select
              id={`${baseId}-member`}
              value={effectiveMemberId}
              onChange={(e) => setMemberId(e.target.value)}
              disabled={membersQuery.isLoading}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.memberNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${baseId}-campaign`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Campagne ouverte (facultative)
            </label>
            <select
              id={`${baseId}-campaign`}
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              <option value="">Cause libre (hors campagne)</option>
              {openCampaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {!campaignId && (
            <div>
              <label htmlFor={`${baseId}-cause`} className="block text-sm font-semibold text-[#181D16] mb-1">
                Cause libre
              </label>
              <input
                id={`${baseId}-cause`}
                type="text"
                maxLength={200}
                value={causeLabel}
                onChange={(e) => setCauseLabel(e.target.value)}
                placeholder="ex. Entraide, Soutien social"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          )}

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
              placeholder="ex. REC-DIA-001"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={directMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={directMutation.isPending || activeMembers.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {directMutation.isPending ? 'Enregistrement…' : 'Enregistrer le don'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
