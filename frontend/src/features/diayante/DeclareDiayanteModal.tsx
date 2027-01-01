import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Info, X } from 'lucide-react';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteDonationDto,
} from './diayanteApi';

interface DeclareDiayanteModalProps {
  onClose: () => void;
  onDeclared?: (donation: DiayanteDonationDto) => void;
}

export function DeclareDiayanteModal({ onClose, onDeclared }: DeclareDiayanteModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const [campaignId, setCampaignId] = useState('');
  const [causeLabel, setCauseLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const campaignsQuery = useQuery({
    queryKey: [...DIAYANTE_QUERY_KEY, 'campaigns', 'open'],
    queryFn: ({ signal }) => diayanteApi.listCampaigns({ status: 'open' }, signal),
  });

  const declareMutation = useMutation({
    mutationFn: (payload: Parameters<typeof diayanteApi.declarePromise>[0]) =>
      diayanteApi.declarePromise(payload),
    onSuccess: (donation) => {
      void qc.invalidateQueries({ queryKey: DIAYANTE_QUERY_KEY });
      onDeclared?.(donation);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedCause = causeLabel.trim();
    if (!campaignId && !trimmedCause) {
      setLocalError('Sélectionnez une campagne ouverte ou précisez une cause libre.');
      return;
    }

    const parsedAmount = Number(amount);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      setLocalError('Le montant doit être un entier strictement positif en FCFA.');
      return;
    }

    declareMutation.mutate({
      campaignId: campaignId || undefined,
      causeLabel: campaignId ? undefined : trimmedCause,
      amount: parsedAmount,
    });
  }

  const displayError =
    localError ??
    (declareMutation.error
      ? getDiayanteApiErrorMessage(declareMutation.error, 'Déclaration impossible.')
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
            <Heart className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Déclarer un Diayante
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
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs">
            <Info className="w-4 h-4 text-[#C9A227] shrink-0 mt-0.5" />
            <p>
              <strong>En attente de confirmation trésorerie :</strong> votre promesse de don
              volontaire n’entrera en caisse qu’après réception et validation par le trésorier.
            </p>
          </div>

          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={`${baseId}-campaign`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Campagne ouverte (facultative)
            </label>
            <select
              id={`${baseId}-campaign`}
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              disabled={campaignsQuery.isLoading}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              <option value="">Cause libre</option>
              {(campaignsQuery.data ?? []).map((c) => (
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
                placeholder="ex. Entraide, Soutien dahira"
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          )}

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
              placeholder="ex. 10000"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={declareMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={declareMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {declareMutation.isPending ? 'Envoi…' : 'Déclarer ma promesse'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
