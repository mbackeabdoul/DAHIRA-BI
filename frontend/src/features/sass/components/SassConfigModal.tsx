import { useId, useState, type FormEvent } from 'react';
import { Info, Settings2, X } from 'lucide-react';
import type { SassConfigDto } from '../../../api/types';
import { formatFcfa, formatYearMonth } from '../../../lib/format';

interface SassConfigModalProps {
  config: SassConfigDto | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: {
    monthlyAmount: number;
    dueDay: number;
    lateThresholdMonths: number;
  }) => void;
}

export function SassConfigModal({
  config,
  submitting,
  error,
  onClose,
  onSubmit,
}: SassConfigModalProps) {
  const baseId = useId();
  const amountId = `${baseId}-amount`;
  const dueDayId = `${baseId}-due-day`;
  const thresholdId = `${baseId}-threshold`;

  const [monthlyAmount, setMonthlyAmount] = useState(
    config ? String(config.monthlyAmount) : '2000',
  );
  const [dueDay, setDueDay] = useState(config ? String(config.dueDay) : '10');
  const [lateThresholdMonths, setLateThresholdMonths] = useState(
    config ? String(config.lateThresholdMonths) : '2',
  );
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const parsedAmount = Number(monthlyAmount);
    const parsedDueDay = Number(dueDay);
    const parsedThreshold = Number(lateThresholdMonths);

    if (!Number.isSafeInteger(parsedAmount) || parsedAmount < 1) {
      setLocalError('Le montant mensuel doit être un entier strictement positif en FCFA.');
      return;
    }
    if (!Number.isSafeInteger(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 28) {
      setLocalError('Le jour limite de paiement doit être compris entre 1 et 28.');
      return;
    }
    if (!Number.isSafeInteger(parsedThreshold) || parsedThreshold < 1 || parsedThreshold > 12) {
      setLocalError('Le seuil de retard doit être compris entre 1 et 12 mois.');
      return;
    }

    onSubmit({
      monthlyAmount: parsedAmount,
      dueDay: parsedDueDay,
      lateThresholdMonths: parsedThreshold,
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
            <Settings2 className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Configurer le Sass mensuel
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
          {config && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-xs text-[#404A3B]">
              <Info className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  Tarif actif du mois courant :{' '}
                  <strong className="text-[#181D16]">
                    {formatFcfa(config.currentMonthAmount)}
                  </strong>
                  .
                </p>
                <p>
                  Toute modification du montant s’applique uniquement à partir du mois suivant et ne
                  modifie jamais rétroactivement les mois passés ou déjà réglés.
                </p>
                {config.nextEffectiveFromMonth && (
                  <p className="text-[#14532D] font-medium">
                    Nouveau tarif planifié : {formatFcfa(config.nextMonthAmount)} dès{' '}
                    {formatYearMonth(config.nextEffectiveFromMonth)}.
                  </p>
                )}
              </div>
            </div>
          )}

          {displayError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {displayError}
            </div>
          )}

          <div>
            <label htmlFor={amountId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Montant mensuel (FCFA)
            </label>
            <input
              id={amountId}
              type="number"
              min={1}
              step={1}
              required
              value={monthlyAmount}
              onChange={(e) => setMonthlyAmount(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={dueDayId} className="block text-sm font-semibold text-[#181D16] mb-1">
                Jour limite (1 à 28)
              </label>
              <input
                id={dueDayId}
                type="number"
                min={1}
                max={28}
                step={1}
                required
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label
                htmlFor={thresholdId}
                className="block text-sm font-semibold text-[#181D16] mb-1"
              >
                Seuil de retard (mois)
              </label>
              <input
                id={thresholdId}
                type="number"
                min={1}
                max={12}
                step={1}
                required
                value={lateThresholdMonths}
                onChange={(e) => setLateThresholdMonths(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          <p className="text-xs text-[#707A6A]">
            Le statut « En retard de cotisation » relève uniquement du suivi financier et ne désactive
            jamais automatiquement un compte membre.
          </p>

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
              {submitting ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
