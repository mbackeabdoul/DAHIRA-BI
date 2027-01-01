import { useQuery } from '@tanstack/react-query';
import { CreditCard, Printer } from 'lucide-react';
import { MemberCardVisual } from '../../members/components/MemberCardVisual';
import {
  getMemberCardErrorMessage,
  MEMBER_CARD_QUERY_KEY,
  memberCardApi,
} from '../../members/memberCardApi';

export function MyCardTab() {
  const cardQuery = useQuery({
    queryKey: [...MEMBER_CARD_QUERY_KEY, 'me'],
    queryFn: ({ signal }) => memberCardApi.fetchMyMemberCard(signal),
  });

  if (cardQuery.isLoading) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center text-sm text-[#707A6A]">
        Chargement de votre carte de membre…
      </div>
    );
  }

  if (cardQuery.error) {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
        {getMemberCardErrorMessage(cardQuery.error, 'Impossible de charger votre carte de membre.')}
      </div>
    );
  }

  if (!cardQuery.data) {
    return (
      <div className="bg-white border border-[#E5E2D9] rounded-2xl p-8 text-center space-y-2">
        <CreditCard className="w-8 h-8 text-[#14532D]/40 mx-auto" />
        <p className="text-sm text-[#707A6A]">Aucune carte de membre disponible.</p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5 print:border-0 print:p-0 print:space-y-0 print:bg-transparent">
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#181D16]">Ma carte de membre</h2>
          <p className="text-xs text-[#707A6A] mt-0.5">
            QR code généré localement, sans numéro de téléphone ni donnée financière.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer shrink-0"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimer ma carte</span>
        </button>
      </div>

      <MemberCardVisual card={cardQuery.data} />
    </div>
  );
}
