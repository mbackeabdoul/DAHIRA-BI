import { useId, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Lock,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import {
  EXPENSE_CATEGORY_LABELS,
  type CashEntryDto,
  type CashEntryType,
  type ExpenseCategory,
} from '../../../api/types';
import { formatDateFr, formatFcfa } from '../../../lib/format';
import { CashCancelModal } from '../components/CashCancelModal';
import { CashExpenseModal } from '../components/CashExpenseModal';
import { CashManualInModal } from '../components/CashManualInModal';
import {
  useCancelCashEntry,
  useCashEntries,
  useCreateExpense,
  useCreateManualIn,
} from '../hooks/useCash';

const ENTRY_TYPE_LABELS: Record<CashEntryType, string> = {
  sass_monthly: 'Sass mensuel',
  collection: 'Collecte',
  diayante: 'Diayante',
  manual_in: 'Entrée manuelle',
  expense: 'Dépense',
  reversal: 'Contre-écriture',
};

function EntryTypeBadge({ entry }: { entry: CashEntryDto }) {
  const styles: Record<CashEntryType, string> = {
    sass_monthly: 'bg-emerald-50 text-[#15803D] border-emerald-200',
    collection: 'bg-green-50 text-[#14532D] border-green-200',
    diayante: 'bg-amber-50 text-[#9A7B16] border-[#C9A227]/40',
    manual_in: 'bg-teal-50 text-teal-800 border-teal-200',
    expense: 'bg-red-50 text-[#B91C1C] border-red-200',
    reversal: 'bg-amber-50 text-[#B45309] border-amber-200',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[entry.entryType]}`}
    >
      {ENTRY_TYPE_LABELS[entry.entryType]}
    </span>
  );
}

export function CashPage() {
  const baseId = useId();
  const typeFilterId = `${baseId}-type`;
  const fromFilterId = `${baseId}-from`;
  const toFilterId = `${baseId}-to`;

  const [typeFilter, setTypeFilter] = useState<'' | CashEntryType>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // On-demand modals only
  const [manualInOpen, setManualInOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CashEntryDto | null>(null);

  const entriesQuery = useCashEntries({
    type: typeFilter || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
  });
  const createManualIn = useCreateManualIn();
  const createExpense = useCreateExpense();
  const cancelEntry = useCancelCashEntry();

  const data = entriesQuery.data;
  const entries = data?.entries ?? [];
  const balance = data?.balance ?? 0;

  async function handleCreateManualIn(values: {
    amount: number;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }) {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await createManualIn.mutateAsync(values);
      setManualInOpen(false);
      setActionSuccess(
        `Entrée manuelle de ${formatFcfa(res.entry.amount)} enregistrée (${res.entry.receiptReference}).`,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  }

  async function handleCreateExpense(values: {
    amount: number;
    category: ExpenseCategory;
    label: string;
    receiptReference: string;
    occurredAt?: string;
  }) {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await createExpense.mutateAsync(values);
      setExpenseOpen(false);
      setActionSuccess(
        `Dépense de ${formatFcfa(res.entry.amount)} enregistrée (${res.entry.receiptReference}).`,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  }

  async function handleCancelConfirm(reason: string) {
    if (!cancelTarget) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await cancelEntry.mutateAsync({ entryId: cancelTarget.id, reason });
      setCancelTarget(null);
      setActionSuccess(
        res.cancelledSassPaymentId
          ? `Écriture annulée (${res.reversalEntry.receiptReference}). Le paiement Sass lié a été annulé et les échéances recalculées.`
          : res.cancelledCollectionPaymentId
            ? `Écriture annulée (${res.reversalEntry.receiptReference}). Le paiement de collecte lié a été annulé et la progression recalculée.`
            : res.cancelledDiayanteDonationId
              ? `Écriture annulée (${res.reversalEntry.receiptReference}). Le don Diayante lié a été annulé et les totaux recalculés.`
              : `Écriture annulée par contre-écriture (${res.reversalEntry.receiptReference}).`,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Annulation impossible.');
    }
  }

  const pageError =
    !manualInOpen && !expenseOpen && !cancelTarget
      ? (actionError ?? (entriesQuery.error instanceof ApiError ? entriesQuery.error.message : null))
      : null;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E5E2D9] text-xs text-[#404A3B]">
          <Lock className="w-4 h-4 text-[#14532D] shrink-0" />
          <span>
            Journal immuable : aucune écriture ne peut être modifiée ni supprimée (annulation par
            contre-écriture uniquement).
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setManualInOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Entrée manuelle</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setExpenseOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#B91C1C] bg-white text-[#B91C1C] text-sm font-semibold hover:bg-red-50 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
            <span>Enregistrer une dépense</span>
          </button>
        </div>
      </div>

      {pageError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {pageError}
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {actionSuccess}
        </div>
      )}

      {/* Balance + Aggregate Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-[#14532D] text-white rounded-2xl p-5 islamic-pattern">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-white/80 uppercase tracking-wide">
              Solde actuel
            </p>
            <Landmark className="w-4 h-4 text-[#C9A227]" />
          </div>
          <p className="font-display text-2xl font-bold mt-1.5">{formatFcfa(balance)}</p>
          <p className="text-xs text-white/75 mt-1">Calculé côté serveur</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
            Sass mensuel
          </p>
          <p className="font-display text-2xl font-bold text-[#15803D] mt-1.5">
            {formatFcfa(data?.totals.sassMonthlyIn ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Entrées actives filtrées</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">Collectes</p>
          <p className="font-display text-2xl font-bold text-[#14532D] mt-1.5">
            {formatFcfa(data?.totals.collectionIn ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Versements de collectes actifs</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">Diayante</p>
          <p className="font-display text-2xl font-bold text-[#9A7B16] mt-1.5">
            {formatFcfa(data?.totals.diayanteIn ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Dons Diayante confirmés actifs</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
            Entrées manuelles
          </p>
          <p className="font-display text-2xl font-bold text-[#14532D] mt-1.5">
            {formatFcfa(data?.totals.manualIn ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Entrées manuelles actives</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">Dépenses</p>
          <p className="font-display text-2xl font-bold text-[#B91C1C] mt-1.5">
            {formatFcfa(data?.totals.expensesOut ?? 0)}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Sorties actives filtrées</p>
        </div>
      </div>

      {/* Filters bar */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor={typeFilterId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Type d’écriture
          </label>
          <select
            id={typeFilterId}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as '' | CashEntryType)}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-sm focus:outline-none focus:border-[#14532D]"
          >
            <option value="">Tous les types</option>
            <option value="sass_monthly">Sass mensuel</option>
            <option value="collection">Collecte</option>
            <option value="diayante">Diayante</option>
            <option value="manual_in">Entrée manuelle</option>
            <option value="expense">Dépense</option>
            <option value="reversal">Contre-écriture</option>
          </select>
        </div>

        <div>
          <label htmlFor={fromFilterId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Du
          </label>
          <input
            id={fromFilterId}
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-sm focus:outline-none focus:border-[#14532D]"
          />
        </div>

        <div>
          <label htmlFor={toFilterId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Au
          </label>
          <input
            id={toFilterId}
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-sm focus:outline-none focus:border-[#14532D]"
          />
        </div>

        {(typeFilter || fromDate || toDate) && (
          <div>
            <button
              type="button"
              onClick={() => {
                setTypeFilter('');
                setFromDate('');
                setToDate('');
              }}
              className="w-full h-10 px-3 rounded-xl border border-[#E5E2D9] text-xs font-semibold text-[#404A3B] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </div>

      {/* Immutable Ledger: Desktop Table + Mobile Cards */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#181D16]">
            Journal immuable de la caisse
          </h2>
          <span className="text-xs text-[#707A6A]">{entries.length} écriture(s)</span>
        </div>

        {entriesQuery.isLoading ? (
          <div className="p-6 text-sm text-[#707A6A]">Chargement du journal de caisse…</div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#707A6A]">
            Aucune écriture de caisse enregistrée pour ces critères.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Libellé & reçu</th>
                    <th className="py-3 px-4">Auteur</th>
                    <th className="py-3 px-4 text-right">Montant</th>
                    <th className="py-3 px-4 text-right">Statut / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {entries.map((entry) => {
                    const canCancel = !entry.isCancelled && entry.entryType !== 'reversal';
                    return (
                      <tr
                        key={entry.id}
                        className={entry.isCancelled ? 'bg-slate-50/70 opacity-75' : 'hover:bg-[#FAF8F3]/60'}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap text-[#404A3B]">
                          {formatDateFr(entry.occurredAt)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-1">
                            <EntryTypeBadge entry={entry} />
                            {entry.category && (
                              <p className="text-[11px] text-[#707A6A]">
                                {EXPENSE_CATEGORY_LABELS[entry.category]}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p
                            className={`font-medium text-[#181D16] ${
                              entry.isCancelled ? 'line-through' : ''
                            }`}
                          >
                            {entry.label}
                          </p>
                          <p className="font-mono text-xs text-[#707A6A]">
                            {entry.receiptReference}
                          </p>
                          {entry.cancellationReason && (
                            <p className="text-xs text-[#B45309] mt-0.5">
                              Motif : {entry.cancellationReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#404A3B] whitespace-nowrap">
                          {entry.createdBy.fullName}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold">
                          <span
                            className={`inline-flex items-center gap-1 ${
                              entry.direction === 'in' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {entry.direction === 'in' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                            {entry.direction === 'in' ? '+' : '-'}
                            {formatFcfa(entry.amount)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {canCancel ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setCancelTarget(entry);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-[#B91C1C] text-xs font-semibold hover:bg-red-100 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Annuler</span>
                            </button>
                          ) : entry.isCancelled ? (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              Annulée
                            </span>
                          ) : (
                            <span className="text-xs text-[#707A6A]">Contre-écriture</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#E5E2D9]">
              {entries.map((entry) => {
                const canCancel = !entry.isCancelled && entry.entryType !== 'reversal';
                return (
                  <div
                    key={entry.id}
                    className={`p-4 space-y-2.5 ${entry.isCancelled ? 'bg-slate-50/70 opacity-80' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <EntryTypeBadge entry={entry} />
                      <span className="text-xs text-[#707A6A]">
                        {formatDateFr(entry.occurredAt)}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`font-semibold text-sm text-[#181D16] ${
                            entry.isCancelled ? 'line-through' : ''
                          }`}
                        >
                          {entry.label}
                        </p>
                        <p className="font-mono text-xs text-[#707A6A] mt-0.5">
                          {entry.receiptReference}
                        </p>
                      </div>
                      <span
                        className={`font-bold text-sm whitespace-nowrap ${
                          entry.direction === 'in' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {entry.direction === 'in' ? '+' : '-'}
                        {formatFcfa(entry.amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#707A6A]">
                      <span>
                        Par {entry.createdBy.fullName}
                        {entry.category ? ` · ${EXPENSE_CATEGORY_LABELS[entry.category]}` : ''}
                      </span>
                      {entry.isCancelled && (
                        <span className="font-semibold text-slate-600">Annulée</span>
                      )}
                    </div>

                    {entry.cancellationReason && (
                      <p className="text-xs text-[#B45309]">Motif : {entry.cancellationReason}</p>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setCancelTarget(entry);
                        }}
                        className="w-full py-2 rounded-xl border border-red-200 bg-red-50 text-[#B91C1C] text-xs font-semibold hover:bg-red-100 cursor-pointer"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* On-demand Modals */}
      {manualInOpen && (
        <CashManualInModal
          submitting={createManualIn.isPending}
          error={actionError}
          onClose={() => {
            setManualInOpen(false);
            setActionError(null);
          }}
          onSubmit={(vals) => void handleCreateManualIn(vals)}
        />
      )}

      {expenseOpen && (
        <CashExpenseModal
          availableBalance={balance}
          submitting={createExpense.isPending}
          error={actionError}
          onClose={() => {
            setExpenseOpen(false);
            setActionError(null);
          }}
          onSubmit={(vals) => void handleCreateExpense(vals)}
        />
      )}

      {cancelTarget && (
        <CashCancelModal
          entry={cancelTarget}
          submitting={cancelEntry.isPending}
          error={actionError}
          onClose={() => {
            setCancelTarget(null);
            setActionError(null);
          }}
          onConfirm={(reason) => void handleCancelConfirm(reason)}
        />
      )}
    </div>
  );
}
