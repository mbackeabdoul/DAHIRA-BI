import { useId, useState, type FormEvent } from 'react';
import { ArrowUpRight, Wallet, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
} from '../../../api/types';
import { formatFcfa, getTodayDateInput } from '../../../lib/format';

interface CashExpenseModalProps {
  availableBalance: number;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: {
    amount: number;
    category: ExpenseCategory;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }) => void;
}

export function CashExpenseModal({
  availableBalance,
  submitting,
  error,
  onClose,
  onSubmit,
}: CashExpenseModalProps) {
  const baseId = useId();
  const amountId = `${baseId}-amount`;
  const categoryId = `${baseId}-category`;
  const labelId = `${baseId}-label`;
  const receiptId = `${baseId}-receipt`;
  const dateId = `${baseId}-date`;

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('utilities');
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
      setLocalError('Le libellé de la dépense est obligatoire.');
      return;
    }

    const trimmedReceipt = receiptReference.trim();
    if (!trimmedReceipt) {
      setLocalError('La référence de reçu / pièce est obligatoire.');
      return;
    }

    onSubmit({
      amount: parsedAmount,
      category,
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
            <ArrowUpRight className="w-5 h-5 text-[#C9A227]" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Enregistrer une dépense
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
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-sm">
            <span className="inline-flex items-center gap-2 text-[#404A3B]">
              <Wallet className="w-4 h-4 text-[#14532D]" />
              <span>Solde disponible</span>
            </span>
            <strong className="font-display text-[#14532D]">
              {formatFcfa(availableBalance)}
            </strong>
          </div>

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
                placeholder="ex. 10000"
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
            <label
              htmlFor={categoryId}
              className="block text-sm font-semibold text-[#181D16] mb-1"
            >
              Catégorie de dépense
            </label>
            <select
              id={categoryId}
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              required
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-sm focus:outline-none focus:border-[#14532D]"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={labelId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Libellé / motif
            </label>
            <input
              id={labelId}
              type="text"
              required
              maxLength={255}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="ex. Facture Senelec du local"
              className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5] text-sm focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={receiptId} className="block text-sm font-semibold text-[#181D16] mb-1">
              Référence de reçu / pièce unique
            </label>
            <input
              id={receiptId}
              type="text"
              required
              maxLength={100}
              value={receiptReference}
              onChange={(e) => setReceiptReference(e.target.value)}
              placeholder="ex. DEP-2026-001"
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
              className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer la dépense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
