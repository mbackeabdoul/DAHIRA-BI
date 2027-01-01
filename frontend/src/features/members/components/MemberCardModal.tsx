import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Printer, X } from 'lucide-react';
import {
  getMemberCardErrorMessage,
  MEMBER_CARD_QUERY_KEY,
  memberCardApi,
} from '../memberCardApi';
import { MemberCardVisual } from './MemberCardVisual';

interface MemberCardModalProps {
  memberId: string;
  memberName: string;
  onClose: () => void;
}

export function MemberCardModal({ memberId, memberName, onClose }: MemberCardModalProps) {
  const titleId = useId();

  const cardQuery = useQuery({
    queryKey: [...MEMBER_CARD_QUERY_KEY, memberId],
    queryFn: ({ signal }) => memberCardApi.fetchMemberCard(memberId, signal),
  });

  const errorMessage = cardQuery.error
    ? getMemberCardErrorMessage(cardQuery.error, 'Impossible de charger la carte de membre.')
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:block print:bg-transparent print:p-0 print:m-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="w-full max-w-lg bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-xl print:max-w-none print:border-0 print:shadow-none print:rounded-none print:bg-transparent">
        <div className="print:hidden bg-[#14532D] px-6 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CreditCard className="w-5 h-5 text-[#C9A227] shrink-0" />
            <h2 id={titleId} className="font-display text-lg font-bold truncate">
              Carte de membre — {memberName}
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

        <div className="p-6 space-y-5 print:p-0 print:space-y-0">
          {cardQuery.isLoading ? (
            <p className="text-center text-sm text-[#707A6A] py-8">
              Chargement de la carte de membre…
            </p>
          ) : errorMessage ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {errorMessage}
            </div>
          ) : cardQuery.data ? (
            <>
              <MemberCardVisual card={cardQuery.data} />
              <p className="print:hidden text-xs text-[#707A6A] text-center">
                Le QR code est généré localement et ne contient aucune donnée sensible ou
                financière.
              </p>
            </>
          ) : null}

          <div className="print:hidden flex items-center justify-end gap-3 pt-2 border-t border-[#E5E2D9]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Fermer
            </button>
            {cardQuery.data && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimer la carte</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
