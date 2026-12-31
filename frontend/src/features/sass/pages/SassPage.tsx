import { useId, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Plus,
  Settings2,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import type { SassMonthStatus, SassOverviewMemberDto } from '../../../api/types';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { formatFcfa, formatYearMonth, getCurrentYearMonth } from '../../../lib/format';
import { SassConfigModal } from '../components/SassConfigModal';
import { SassExemptionModal } from '../components/SassExemptionModal';
import { SassPaymentModal } from '../components/SassPaymentModal';
import { SassStatusBadge } from '../components/SassStatusBadge';
import {
  useCreateSassExemptions,
  useDeleteSassExemption,
  useRecordSassPayment,
  useSassOverview,
  useUpdateSassConfig,
} from '../hooks/useSass';

const STATUS_FILTERS: Array<{ value: 'all' | SassMonthStatus; label: string }> = [
  { value: 'all', label: 'Tous' },
  { value: 'up_to_date', label: 'À jour' },
  { value: 'partial', label: 'Partiel' },
  { value: 'late', label: 'En retard' },
  { value: 'exempt', label: 'Exonérés' },
  { value: 'pending', label: 'En attente' },
];

export function SassPage() {
  const monthInputId = useId();
  const currentMonth = getCurrentYearMonth();
  const [month, setMonth] = useState(currentMonth);
  const [statusFilter, setStatusFilter] = useState<'all' | SassMonthStatus>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // On-demand modal triggers (never permanently mounted side panels)
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    memberId?: string;
    defaultAmount?: number;
  }>({ open: false });
  const [exemptionTarget, setExemptionTarget] = useState<SassOverviewMemberDto | null>(null);
  const [removeExemptionTarget, setRemoveExemptionTarget] =
    useState<SassOverviewMemberDto | null>(null);

  const overviewQuery = useSassOverview({
    month,
    status: statusFilter === 'all' ? undefined : statusFilter,
  });
  const updateConfig = useUpdateSassConfig();
  const recordPayment = useRecordSassPayment();
  const createExemptions = useCreateSassExemptions();
  const deleteExemption = useDeleteSassExemption();

  const overview = overviewQuery.data;
  const config = overview?.config ?? null;
  const members = overview?.members ?? [];
  const activeMembers = members.filter((m) => m.memberStatus === 'active');

  async function handleSaveConfig(values: {
    monthlyAmount: number;
    dueDay: number;
    lateThresholdMonths: number;
  }) {
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateConfig.mutateAsync(values);
      setConfigModalOpen(false);
      setActionSuccess('Configuration du Sass mensuel enregistrée.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  }

  async function handleRecordPayment(values: {
    memberId: string;
    amount: number;
    receiptReference: string;
    paidAt?: string;
  }) {
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await recordPayment.mutateAsync(values);
      setPaymentModal({ open: false });
      const monthsList = res.allocations.map((a) => formatYearMonth(a.month)).join(', ');
      setActionSuccess(
        `Paiement de ${formatFcfa(res.payment.amount)} enregistré (${res.payment.receiptReference}) — imputé sur : ${monthsList}.`,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Enregistrement du paiement impossible.');
    }
  }

  async function handleCreateExemptions(values: {
    memberId: string;
    months: string[];
    reason?: string;
  }) {
    setActionError(null);
    setActionSuccess(null);
    try {
      await createExemptions.mutateAsync(values);
      setExemptionTarget(null);
      setActionSuccess('Exonération enregistrée.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Exonération impossible.');
    }
  }

  async function handleRemoveExemption() {
    if (!removeExemptionTarget?.exemptionId) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await deleteExemption.mutateAsync(removeExemptionTarget.exemptionId);
      setRemoveExemptionTarget(null);
      setActionSuccess('Exonération levée et calcul normal restauré.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Impossible de lever l’exonération.');
      setRemoveExemptionTarget(null);
    }
  }

  const pageError =
    !configModalOpen && !paymentModal.open && !exemptionTarget
      ? (actionError ?? (overviewQuery.error instanceof ApiError ? overviewQuery.error.message : null))
      : null;

  return (
    <div className="space-y-6">
      {/* Header toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={monthInputId} className="block text-xs font-semibold text-[#404A3B] mb-1">
              Mois suivi
            </label>
            <input
              id={monthInputId}
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value);
              }}
              className="h-11 px-3.5 rounded-xl border border-[#E5E2D9] bg-white text-sm font-medium text-[#181D16] focus:outline-none focus:border-[#14532D]"
            />
          </div>
          {config && (
            <div className="h-11 px-4 rounded-xl bg-white border border-[#E5E2D9] flex items-center gap-2 text-xs text-[#404A3B]">
              <span>Tarif actif :</span>
              <strong className="text-[#14532D] text-sm">
                {formatFcfa(config.currentMonthAmount)}
              </strong>
              <span className="text-[#707A6A]">· Échéance le {config.dueDay}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setConfigModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-sm font-semibold hover:bg-[#14532D]/5 cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            <span>Configurer le Sass</span>
          </button>

          <button
            type="button"
            disabled={!config || activeMembers.length === 0}
            onClick={() => {
              setActionError(null);
              setPaymentModal({
                open: true,
                defaultAmount: config?.currentMonthAmount,
              });
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Enregistrer un paiement</span>
          </button>
        </div>
      </div>

      {/* Config missing banner */}
      {!overviewQuery.isLoading && !config && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Sass mensuel non configuré</p>
              <p className="text-xs text-amber-900 mt-0.5">
                Définissez le montant mensuel, le jour limite et le seuil de retard avant
                d’enregistrer des paiements.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConfigModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] shrink-0 cursor-pointer"
          >
            Configurer maintenant
          </button>
        </div>
      )}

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

      {/* 4 KPI cards */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
              Taux de cotisation
            </p>
            <p className="font-display text-2xl font-bold text-[#14532D] mt-1">
              {overview.summary.collectionRatePercent} %
            </p>
            <p className="text-xs text-[#404A3B] mt-1">
              {formatFcfa(overview.summary.totalCollectedAmount)} /{' '}
              {formatFcfa(overview.summary.totalExpectedAmount)}
            </p>
          </div>

          <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">À jour</p>
            <p className="font-display text-2xl font-bold text-[#15803D] mt-1">
              {overview.summary.upToDateCount}
            </p>
            <p className="text-xs text-[#404A3B] mt-1">
              {overview.summary.upToDateMembersRatePercent} % des {overview.summary.eligibleMembersCount}{' '}
              éligibles
            </p>
          </div>

          <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
              Partiel / En attente
            </p>
            <p className="font-display text-2xl font-bold text-[#B45309] mt-1">
              {overview.summary.partialCount + overview.summary.pendingCount}
            </p>
            <p className="text-xs text-[#404A3B] mt-1">
              {overview.summary.partialCount} partiel(s) · {overview.summary.pendingCount} en attente
            </p>
          </div>

          <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
              En retard de cotisation
            </p>
            <p className="font-display text-2xl font-bold text-[#B91C1C] mt-1">
              {overview.summary.lateCount}
            </p>
            <p className="text-xs text-[#404A3B] mt-1">
              Exonérés : {overview.summary.exemptCount} · Comptes désactivés :{' '}
              {overview.summary.disabledMembersCount}
            </p>
          </div>
        </div>
      )}

      {/* Status filter pills */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par statut">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setStatusFilter(f.value)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              statusFilter === f.value
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Members Sass list: Desktop Table + Mobile Cards */}
      <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#14532D]" />
            <h2 className="font-display text-base font-bold text-[#181D16]">
              Suivi des membres — {formatYearMonth(month)}
            </h2>
          </div>
          <span className="text-xs text-[#707A6A]">{members.length} membre(s)</span>
        </div>

        {overviewQuery.isLoading ? (
          <div className="p-6 text-sm text-[#707A6A]">Chargement du suivi Sass mensuel…</div>
        ) : members.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#707A6A]">
            Aucun membre ne correspond à ce filtre pour {formatYearMonth(month)}.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                    <th className="py-3 px-4">Membre</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 text-right">Attendu</th>
                    <th className="py-3 px-4 text-right">Payé</th>
                    <th className="py-3 px-4 text-right">Reste dû</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {members.map((m) => {
                    const isDisabled = m.memberStatus === 'disabled';
                    const effectiveStatus =
                      m.monthStatus === 'pending' &&
                      month === currentMonth &&
                      m.sassStatus === 'late'
                        ? 'late'
                        : m.monthStatus;

                    return (
                      <tr
                        key={m.memberId}
                        data-testid={`sass-row-${m.memberId}`}
                        className={isDisabled ? 'bg-slate-50/70' : 'hover:bg-[#FAF8F3]/60'}
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#181D16]">{m.fullName}</p>
                          <p className="text-xs text-[#707A6A]">{m.memberNumber}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <SassStatusBadge
                              status={effectiveStatus}
                              memberStatus={m.memberStatus}
                            />
                            {!isDisabled &&
                            m.sassStatus === 'late' &&
                            effectiveStatus !== 'late' &&
                            m.unpaidDueMonthsCount > 0 ? (
                              <p className="text-[11px] text-[#B91C1C]">
                                {m.unpaidDueMonthsCount} mois d’arriérés
                              </p>
                            ) : (
                              !isDisabled &&
                              m.unpaidDueMonthsCount > 0 && (
                                <p className="text-[11px] text-[#707A6A]">
                                  {m.unpaidDueMonthsCount} mois échu(s) impayé(s)
                                </p>
                              )
                            )}
                            {m.exemptionReason && (
                              <p className="text-[11px] text-[#707A6A]">
                                Motif : {m.exemptionReason}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap text-[#404A3B]">
                          {isDisabled ? '—' : formatFcfa(m.expectedAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-medium text-[#15803D]">
                          {formatFcfa(m.paidAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-semibold text-[#181D16]">
                          {isDisabled ? '—' : formatFcfa(m.remainingAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDisabled || !config}
                              title={
                                isDisabled
                                  ? 'Compte désactivé : paiement interdit (RM-13)'
                                  : 'Enregistrer un paiement Sass'
                              }
                              onClick={() => {
                                setActionError(null);
                                setPaymentModal({
                                  open: true,
                                  memberId: m.memberId,
                                  defaultAmount:
                                    m.remainingAmount > 0
                                      ? m.remainingAmount
                                      : config?.currentMonthAmount,
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                            >
                              Encaisser
                            </button>

                            {!isDisabled && m.exemptionId ? (
                              <button
                                type="button"
                                onClick={() => setRemoveExemptionTarget(m)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                              >
                                <ShieldOff className="w-3.5 h-3.5" />
                                <span>Lever</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => {
                                  setActionError(null);
                                  setExemptionTarget(m);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E2D9] bg-white text-[#404A3B] text-xs font-semibold hover:bg-[#FAF8F3] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Exonérer</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#E5E2D9]">
              {members.map((m) => {
                const isDisabled = m.memberStatus === 'disabled';
                const effectiveStatus =
                  m.monthStatus === 'pending' &&
                  month === currentMonth &&
                  m.sassStatus === 'late'
                    ? 'late'
                    : m.monthStatus;

                return (
                  <div
                    key={m.memberId}
                    className={`p-4 space-y-3 ${isDisabled ? 'bg-slate-50/70' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#181D16]">{m.fullName}</p>
                        <p className="text-xs text-[#707A6A]">{m.memberNumber}</p>
                      </div>
                      <div className="text-right space-y-0.5">
                        <SassStatusBadge status={effectiveStatus} memberStatus={m.memberStatus} />
                        {!isDisabled &&
                          m.sassStatus === 'late' &&
                          effectiveStatus !== 'late' &&
                          m.unpaidDueMonthsCount > 0 && (
                            <p className="text-[11px] text-[#B91C1C]">
                              {m.unpaidDueMonthsCount} mois d’arriérés
                            </p>
                          )}
                      </div>
                    </div>

                    {!isDisabled && (
                      <div className="grid grid-cols-3 gap-2 text-xs bg-[#FAF8F3] rounded-xl p-2.5 border border-[#E5E2D9]">
                        <div>
                          <span className="text-[#707A6A] block">Attendu</span>
                          <span className="font-semibold text-[#181D16]">
                            {formatFcfa(m.expectedAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#707A6A] block">Payé</span>
                          <span className="font-semibold text-[#15803D]">
                            {formatFcfa(m.paidAmount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#707A6A] block">Reste dû</span>
                          <span className="font-semibold text-[#181D16]">
                            {formatFcfa(m.remainingAmount)}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isDisabled || !config}
                        onClick={() => {
                          setActionError(null);
                          setPaymentModal({
                            open: true,
                            memberId: m.memberId,
                            defaultAmount:
                              m.remainingAmount > 0
                                ? m.remainingAmount
                                : config?.currentMonthAmount,
                          });
                        }}
                        className="flex-1 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                      >
                        Encaisser
                      </button>

                      {!isDisabled && m.exemptionId ? (
                        <button
                          type="button"
                          onClick={() => setRemoveExemptionTarget(m)}
                          className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          Lever
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => {
                            setActionError(null);
                            setExemptionTarget(m);
                          }}
                          className="px-3.5 py-2 rounded-xl border border-[#E5E2D9] bg-white text-[#404A3B] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Exonérer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* On-demand Modals */}
      {configModalOpen && (
        <SassConfigModal
          config={config}
          submitting={updateConfig.isPending}
          error={actionError}
          onClose={() => {
            setConfigModalOpen(false);
            setActionError(null);
          }}
          onSubmit={(vals) => void handleSaveConfig(vals)}
        />
      )}

      {paymentModal.open && (
        <SassPaymentModal
          activeMembers={activeMembers}
          initialMemberId={paymentModal.memberId}
          defaultAmount={paymentModal.defaultAmount}
          submitting={recordPayment.isPending}
          error={actionError}
          onClose={() => {
            setPaymentModal({ open: false });
            setActionError(null);
          }}
          onSubmit={(vals) => void handleRecordPayment(vals)}
        />
      )}

      {exemptionTarget && (
        <SassExemptionModal
          member={exemptionTarget}
          initialMonth={month}
          submitting={createExemptions.isPending}
          error={actionError}
          onClose={() => {
            setExemptionTarget(null);
            setActionError(null);
          }}
          onSubmit={(vals) => void handleCreateExemptions(vals)}
        />
      )}

      {removeExemptionTarget && (
        <ConfirmDialog
          title="Lever l’exonération"
          description={`Lever l’exonération de ${removeExemptionTarget.fullName} pour ${formatYearMonth(month)} ? Le calcul normal du Sass mensuel sera restauré pour ce mois.`}
          confirmLabel="Lever l’exonération"
          danger
          busy={deleteExemption.isPending}
          onCancel={() => setRemoveExemptionTarget(null)}
          onConfirm={() => void handleRemoveExemption()}
        />
      )}
    </div>
  );
}
