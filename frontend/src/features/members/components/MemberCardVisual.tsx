import { ShieldCheck } from 'lucide-react';
import { formatDateFr } from '../../../lib/format';
import type { MemberCardDto } from '../memberCardApi';
import { QrCodeSvg } from './QrCodeSvg';

interface MemberCardVisualProps {
  card: MemberCardDto;
}

function formatCardJoinedDate(value: string): string {
  const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (isoDay) {
    return `${isoDay[3]}/${isoDay[2]}/${isoDay[1]}`;
  }
  return formatDateFr(value);
}

export function MemberCardVisual({ card }: MemberCardVisualProps) {
  return (
    <section
      aria-label={`Carte de membre ${card.memberNumber}`}
      className="member-card-print-area w-full max-w-md mx-auto rounded-2xl overflow-hidden border-2 border-[#C9A227] bg-[#FAF8F3] shadow-md print:shadow-none"
    >
      {/* En-tête officiel Dahira-Bi */}
      <div className="bg-[#14532D] text-white px-5 py-4 border-b-2 border-[#C9A227] islamic-pattern">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#C9A227] font-semibold">
              Carte officielle de membre
            </p>
            <h3 className="font-display text-lg font-bold leading-snug truncate mt-0.5">
              {card.dahiraName}
            </h3>
            <p className="text-xs text-white/85 truncate">{card.dahiraCity}</p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-[#C9A227]/60 text-[11px] font-semibold text-[#FAF8F3]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A227]" />
            <span>Actif</span>
          </span>
        </div>
      </div>

      {/* Corps identité + QR code local sans donnée sensible */}
      <div className="p-5 flex flex-col sm:flex-row items-center sm:items-stretch justify-between gap-5">
        <div className="flex-1 min-w-0 flex flex-col justify-between space-y-3 text-center sm:text-left">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#707A6A] font-semibold">
              Titulaire
            </p>
            <p className="font-display text-xl font-bold text-[#14532D] break-words mt-0.5">
              {card.fullName}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E5E2D9] text-left">
            <div>
              <dt className="text-[11px] text-[#707A6A]">Numéro</dt>
              <dd className="font-mono text-sm font-bold text-[#181D16] mt-0.5">
                {card.memberNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#707A6A]">Adhésion</dt>
              <dd className="text-sm font-semibold text-[#181D16] mt-0.5">
                {formatCardJoinedDate(card.joinedAt)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="shrink-0 flex flex-col items-center justify-center bg-white p-2.5 rounded-xl border border-[#E5E2D9]">
          <QrCodeSvg
            payload={card.qrPayload}
            size={112}
            label={`QR code d’identification ${card.memberNumber}`}
          />
          <span className="mt-1 text-[10px] font-medium text-[#707A6A]">Vérification locale</span>
        </div>
      </div>

      <footer className="bg-[#14532D]/5 px-5 py-2 border-t border-[#E5E2D9] flex items-center justify-between text-[10px] text-[#404A3B]">
        <span className="font-semibold text-[#14532D]">Dahira-Bi</span>
        <span>Identification publique uniquement</span>
      </footer>
    </section>
  );
}
