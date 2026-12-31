import { useId, useState, type FormEvent } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { SassOverviewMemberDto } from '../../../api/types';
import { formatYearMonth } from '../../../lib/format';

interface SassExemptionModalProps {
  member: SassOverviewMemberDto;
  initialMonth: string;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: { memberId: string; months: string[]; reason?: string }) => void;
}

function addMonthsToYm(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const year = Number.parseInt(yStr, 10);
  const monthIdx = Number.parseInt(mStr, 10) - 1;
  const total = year * 12 + monthIdx + delta;
  const targetYear = Math.floor(total / 12);
  const targetMonth = ((total % 12) + 12) % 12;
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}`;
}

export function SassExemptionModal({
  member,
  initialMonth,
  submitting,
  error,
  onClose,
  onSubmit,
}: SassExemptionModalProps) {
  const baseId = useId();
  const startMonthId = `${baseId}-start-month`;
  const durationId = `${baseId}-duration`;
  const reasonId = `${baseId}-reason`;

  const [startMonth, setStartMonth] = useState(initialMonth);
  const [durationMonths, setDurationMonths] = useState('1');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const count = Math.min(24, Math.max(1, Number.parseInt(durationMonths, 10) || 1));
  const previewMonths =
    /^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth)
      ? Array.from({ length: count }, (_, idx) => addMonthsToYm(startMonth, idx))
      : [];

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (previewMonths.length === 0) {
      setLocalError('Veuillez sélectionner un mois de début valide.');
      return;
    }

    onSubmit({
      memberId: member.memberId,
      months: previewMonths,
      reason: reason.trim() || undefined,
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
            <ShieldCheck className="w-5 h-5 text-[#C9A227]" />
            <div>
              <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
                Exonérer du Sass mensuel
              </h2>
              <p className="text-xs text-white/80">
                {member.fullName} ({member.memberNumber})
              </p>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={startMonthId}
                className="block text-sm font-semibold text-[#181D16] mb-1"
              >
                Mois de début
              </label>
              <input
                id={startMonthId}
                type="month"
                required
                value={startMonth}
                onChange={(e) => setStartMonth(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label
                htmlFor={durationId}
                className="block text-sm font-semibold text-[#181D16] mb-1"
              >
                Nombre de mois
              </label>
              <input
                id={durationId}
                type="number"
                min={1}
                max={24}
                step={1}
                required
                value={durationMonths}
                onChange={(e) => setDurationMonths(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
              />
            </div>
          </div>

          {previewMonths.length > 0 && (
            <div className="p-3 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-xs text-[#404A3B]">
              <span className="font-semibold text-[#181D16]">Mois concernés : </span>
              {previewMonths.slice(0, 6).map(formatYearMonth).join(', ')}
              {previewMonths.length > 6 ? ` (+${previewMonths.length - 6} autres)` : ''}
            </div>
          )}

          <div>
            <label htmlFor={reasonId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Motif (facultatif)
            </label>
            <textarea
              id={reasonId}
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="ex. Situation sociale ou décision du Dieuwrigne"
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
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enregistrement…' : 'Confirmer l’exonération'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
