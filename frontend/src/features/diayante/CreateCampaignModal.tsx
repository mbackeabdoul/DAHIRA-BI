import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake, X } from 'lucide-react';
import {
  DIAYANTE_QUERY_KEY,
  diayanteApi,
  getDiayanteApiErrorMessage,
  type DiayanteCampaignManagerDto,
} from './diayanteApi';

interface CreateCampaignModalProps {
  onClose: () => void;
  onCreated?: (campaign: DiayanteCampaignManagerDto) => void;
}

export function CreateCampaignModal({ onClose, onCreated }: CreateCampaignModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof diayanteApi.createCampaign>[0]) =>
      diayanteApi.createCampaign(payload),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: DIAYANTE_QUERY_KEY });
      onCreated?.(created);
      onClose();
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Le nom de la campagne est obligatoire.');
      return;
    }

    const parsedTarget = targetAmount.trim() ? Number(targetAmount) : undefined;
    if (parsedTarget !== undefined && (!Number.isSafeInteger(parsedTarget) || parsedTarget < 1)) {
      setLocalError('L’objectif indicatif doit être un entier positif en FCFA.');
      return;
    }

    createMutation.mutate({
      name: trimmedName,
      description: description.trim() || undefined,
      targetAmount: parsedTarget,
    });
  }

  const displayError =
    localError ??
    (createMutation.error
      ? getDiayanteApiErrorMessage(createMutation.error, 'Création de la campagne impossible.')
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
            <HeartHandshake className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Nouvelle campagne Diayante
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
            <label htmlFor={`${baseId}-name`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Nom de la campagne
            </label>
            <input
              id={`${baseId}-name`}
              type="text"
              required
              maxLength={160}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ex. Ziar Touba 2026"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-desc`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Description / cause (facultative)
            </label>
            <textarea
              id={`${baseId}-desc`}
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Précisions sur l’objectif de solidarité"
              className="w-full p-3 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={`${baseId}-target`} className="block text-sm font-semibold text-[#181D16] mb-1">
              Objectif indicatif en FCFA (facultatif)
            </label>
            <input
              id={`${baseId}-target`}
              type="number"
              min={1}
              step={1}
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="ex. 100000"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={createMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {createMutation.isPending ? 'Création…' : 'Créer la campagne'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
