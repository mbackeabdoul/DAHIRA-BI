import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Coins, Lock, X } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../lib/format';
import { CloseCollectionModal } from './CloseCollectionModal';
import { CollectionParticipantsSection } from './CollectionParticipantsSection';
import { CollectionPaymentModal } from './CollectionPaymentModal';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type ParticipantPaymentStatus,
} from './collectionsApi';

interface CollectionDetailModalProps {
  collectionId: string;
  onClose: () => void;
}

export function CollectionDetailModal({ collectionId, onClose }: CollectionDetailModalProps) {
  const baseId = useId();
  const [participantStatus, setParticipantStatus] = useState<'' | ParticipantPaymentStatus>('');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: [...COLLECTIONS_QUERY_KEY, 'detail', collectionId],
    queryFn: ({ signal }) => collectionsApi.getDetail(collectionId, undefined, signal),
  });

  const detail = detailQuery.data;
  const col = detail?.collection;
  const isOpen = col?.status === 'open';
  const allParticipants = detail?.participants ?? [];
  const visibleParticipants = participantStatus
    ? allParticipants.filter((p) => p.status === participantStatus)
    : allParticipants;
  const eligibleActiveMembers = allParticipants
    .filter((p) => p.memberStatus === 'active')
    .map((p) => ({
      memberId: p.memberId,
      fullName: p.fullName,
      memberNumber: p.memberNumber,
      remainingAmount: p.remainingAmount,
    }));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={`${baseId}-title`} className="font-display text-lg font-bold truncate">
                {col?.name ?? 'Détail de la collecte'}
              </h2>
              {col && (
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    col.status === 'open'
                      ? 'bg-[#C9A227] text-[#181D16]'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {col.status === 'open' ? 'Ouverte' : 'Clôturée'}
                </span>
              )}
            </div>
            {col?.description && (
              <p className="text-xs text-white/80 mt-0.5 line-clamp-2">{col.description}</p>
            )}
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

        <div className="p-6 space-y-5 overflow-y-auto">
          {feedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
              {feedback}
            </div>
          )}

          {detailQuery.isLoading ? (
            <p className="text-sm text-[#707A6A]">Chargement du détail de la collecte…</p>
          ) : detailQuery.error ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {getCollectionApiErrorMessage(detailQuery.error, 'Impossible de charger cette collecte.')}
            </div>
          ) : detail && col ? (
            <>
              <div className="p-4 rounded-2xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="font-bold text-[#14532D] text-lg">
                      {formatFcfa(col.totalCollected)}
                    </span>
                    <span className="text-[#404A3B]">
                      {' '}
                      / {formatFcfa(col.effectiveTargetAmount)}
                    </span>
                  </div>
                  <span className="font-bold text-[#14532D]">{col.progressPercent} %</span>
                </div>

                <div className="w-full h-2.5 bg-[#E5E2D9] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#14532D] rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, col.progressPercent))}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#404A3B]">
                  <span>Reste : <strong>{formatFcfa(col.remainingAmount)}</strong></span>
                  <span>Payés : <strong>{detail.summary.paidCount}</strong></span>
                  <span>Partiels : <strong>{detail.summary.partialCount}</strong></span>
                  <span>Non payés actifs : <strong>{detail.summary.unpaidActiveCount}</strong></span>
                  {detail.summary.disabledParticipantsCount > 0 && (
                    <span>
                      Comptes désactivés : <strong>{detail.summary.disabledParticipantsCount}</strong>
                    </span>
                  )}
                  {col.dueDate && <span>Échéance : {formatDateFr(col.dueDate)}</span>}
                  {col.closedAt && <span>Clôturée le {formatDateFr(col.closedAt)}</span>}
                </div>
              </div>

              {isOpen ? (
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentModalOpen(true)}
                    disabled={eligibleActiveMembers.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-50 cursor-pointer"
                  >
                    <Coins className="w-4 h-4 text-[#C9A227]" />
                    <span>Enregistrer un paiement</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCloseModalOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#B91C1C] bg-white text-[#B91C1C] text-sm font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Clôturer la collecte</span>
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Collecte clôturée définitivement : aucun nouveau paiement n’est autorisé.
                  </span>
                </div>
              )}

              <CollectionParticipantsSection
                participants={visibleParticipants}
                payments={detail.payments}
                statusFilter={participantStatus}
                onStatusFilterChange={setParticipantStatus}
              />
            </>
          ) : null}
        </div>
      </div>

      {paymentModalOpen && col && (
        <CollectionPaymentModal
          collectionId={col.id}
          collectionName={col.name}
          defaultAmount={col.amountPerMember}
          eligibleMembers={eligibleActiveMembers}
          onClose={() => setPaymentModalOpen(false)}
          onSuccess={(res) => {
            setFeedback(
              `Paiement de ${formatFcfa(res.payment.amount)} enregistré (${res.payment.receiptReference}).`,
            );
          }}
        />
      )}

      {closeModalOpen && col && (
        <CloseCollectionModal
          collection={col}
          onClose={() => setCloseModalOpen(false)}
          onClosed={() => {
            setFeedback('Collecte clôturée définitivement.');
          }}
        />
      )}
    </div>
  );
}
