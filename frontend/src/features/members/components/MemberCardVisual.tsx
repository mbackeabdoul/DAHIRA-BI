import { CalendarDays, Hash, MapPin, ShieldCheck } from 'lucide-react';
import { formatDateFr } from '../../../lib/format';
import type { MemberCardDto } from '../memberCardApi';
import { getDahiraLogoUrl, getMemberPhotoUrl } from '../memberPhotoApi';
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

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberCardVisual({ card }: MemberCardVisualProps) {
  const initials = getInitials(card.fullName);

  return (
    <section
      aria-label={`Carte de membre ${card.memberNumber}`}
      className="member-card-print-area w-full max-w-[460px] mx-auto rounded-2xl overflow-hidden border-2 border-[#C9A227] bg-white shadow-[0_14px_34px_rgba(20,83,45,0.16)] print:shadow-none"
    >
      {/* En-tête officiel Dahira-Bi avec motif géométrique doré discret */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#14532D] via-[#104525] to-[#0A2D18] text-white px-5 py-4">
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="pointer-events-none absolute -right-6 -top-6 w-32 h-32 text-[#C9A227]/15"
          fill="none"
        >
          <polygon
            points="60,6 74,46 114,60 74,74 60,114 46,74 6,60 46,46"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <rect
            x="24"
            y="24"
            width="72"
            height="72"
            transform="rotate(45 60 60)"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="60" cy="60" r="16" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0 w-11 h-11 rounded-xl bg-[#FAF8F3] p-1 ring-2 ring-[#C9A227]/80 shadow-xs flex items-center justify-center overflow-hidden">
              {card.dahiraHasLogo ? (
                <img
                  src={getDahiraLogoUrl(card.dahiraLogoUpdatedAt)}
                  alt={`Logo ${card.dahiraName}`}
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <img
                  src="/logo-dahira-bi.png"
                  alt="Dahira-Bi"
                  className="w-full h-full object-contain"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#E6C766] font-bold">
                Carte officielle de membre
              </p>
              <h3 className="font-display text-base sm:text-lg font-extrabold leading-tight truncate mt-0.5">
                {card.dahiraName}
              </h3>
              <p className="inline-flex items-center gap-1 text-[11px] text-white/80 truncate mt-0.5">
                <MapPin className="w-3 h-3 text-[#C9A227] shrink-0" />
                <span className="truncate">{card.dahiraCity}</span>
              </p>
            </div>
          </div>

          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C9A227]/20 border border-[#C9A227]/70 text-[11px] font-bold text-[#FAF8F3]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E6C766]" />
            <span>Actif</span>
          </span>
        </div>
      </div>

      {/* Filet doré métallisé */}
      <div className="h-1 bg-gradient-to-r from-[#B8901E] via-[#E8CC70] to-[#B8901E]" />

      {/* Corps identité + QR code local sans donnée sensible */}
      <div className="relative bg-gradient-to-br from-[#FAF8F3] via-white to-[#F3EDE0] px-5 py-4 flex flex-col sm:flex-row print:flex-row items-center sm:items-stretch print:items-stretch justify-between gap-4">
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3.5 w-full">
          <div className="flex items-center gap-3">
            {card.hasPhoto && card.memberId ? (
              <img
                src={getMemberPhotoUrl(card.memberId, card.photoUpdatedAt)}
                alt={`Photo de ${card.fullName}`}
                className="shrink-0 w-11 h-11 rounded-full object-cover ring-2 ring-[#C9A227]/70 shadow-xs"
              />
            ) : (
              <div
                aria-hidden="true"
                className="shrink-0 w-11 h-11 rounded-full bg-[#14532D] text-[#FAF8F3] ring-2 ring-[#C9A227]/70 flex items-center justify-center font-display text-sm font-extrabold tracking-wide shadow-xs"
              >
                {initials}
              </div>
            )}
            <div className="min-w-0 text-left">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#707A6A] font-semibold">
                Titulaire
              </p>
              <p className="font-display text-lg font-extrabold text-[#14532D] leading-snug break-words">
                {card.fullName}
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2.5 text-left">
            <div className="rounded-xl bg-white/90 border border-[#E5E2D9] px-3 py-2">
              <dt className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#707A6A] font-semibold">
                <Hash className="w-3 h-3 text-[#C9A227]" />
                <span>Numéro</span>
              </dt>
              <dd className="font-mono text-xs sm:text-sm font-extrabold text-[#14532D] mt-0.5 truncate">
                {card.memberNumber}
              </dd>
            </div>
            <div className="rounded-xl bg-white/90 border border-[#E5E2D9] px-3 py-2">
              <dt className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#707A6A] font-semibold">
                <CalendarDays className="w-3 h-3 text-[#C9A227]" />
                <span>Adhésion</span>
              </dt>
              <dd className="text-xs sm:text-sm font-bold text-[#181D16] mt-0.5">
                {formatCardJoinedDate(card.joinedAt)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="shrink-0 flex flex-col items-center justify-center bg-white p-2.5 rounded-xl border border-[#C9A227]/55 shadow-xs">
          <QrCodeSvg
            payload={card.qrPayload}
            size={104}
            label={`QR code d’identification ${card.memberNumber}`}
          />
          <span className="mt-1.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#14532D]">
            Vérification locale
          </span>
        </div>
      </div>

      {/* Pied officiel */}
      <footer className="bg-[#14532D] px-5 py-2 flex items-center justify-between text-[10px] text-white/85">
        <span className="font-display font-bold tracking-wide">
          <span>Dahira</span>
          <span className="text-[#E6C766]">-Bi</span>
        </span>
        <span>Identification publique uniquement</span>
      </footer>
    </section>
  );
}
