import { ShieldCheck, Users, KeyRound } from 'lucide-react';

interface AuthIllustrationPanelProps {
  mode: 'login' | 'register';
}

export function AuthIllustrationPanel({ mode }: AuthIllustrationPanelProps) {
  return (
    <div className="hidden lg:flex lg:col-span-6 lg:min-h-screen relative flex-col justify-between bg-gradient-to-br from-[#14532D] via-[#114626] to-[#0B2F19] text-white px-12 py-10 overflow-hidden">
      {/* Subtle geometric background pattern */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-[0.09] pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="mouride-geo" width="64" height="64" patternUnits="userSpaceOnUse">
            <path
              d="M32 4 L40 24 L60 32 L40 40 L32 60 L24 40 L4 32 L24 24 Z"
              fill="none"
              stroke="#FED255"
              strokeWidth="1"
            />
            <circle cx="32" cy="32" r="6" fill="none" stroke="#FED255" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#mouride-geo)" />
      </svg>

      {/* Top identity */}
      <div className="relative z-10 flex items-center gap-3">
        <img
          src="/logo-dahira-bi.png"
          alt="Dahira-Bi"
          className="w-11 h-11 rounded-xl bg-[#FAF8F3] p-1 object-contain shadow-sm"
        />
        <div>
          <p className="font-display text-lg font-bold tracking-tight">
            <span>Dahira</span>
            <span className="text-[#FED255]">-Bi</span>
          </p>
          <p className="text-xs text-white/75">Gestion sereine &amp; organisée de votre dahira</p>
        </div>
      </div>

      {/* Central vector illustration */}
      <div className="relative z-10 my-6 flex flex-col items-center text-center">
        <svg
          viewBox="0 0 360 240"
          className="w-full max-w-[320px] h-auto drop-shadow-md"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Illustration Dahira-Bi"
        >
          {/* Halo */}
          <circle cx="180" cy="120" r="96" fill="#C9A227" fillOpacity="0.10" />
          <circle
            cx="180"
            cy="120"
            r="78"
            stroke="#FED255"
            strokeOpacity="0.35"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Stylized Touba arch & minaret silhouette */}
          <path
            d="M110 182 V114 C110 82 142 64 180 46 C218 64 250 82 250 114 V182 Z"
            fill="#0F3E21"
            stroke="#C9A227"
            strokeWidth="2"
          />
          {/* Inner arch */}
          <path
            d="M134 182 V122 C134 99 155 86 180 74 C205 86 226 99 226 122 V182 Z"
            fill="#14532D"
            stroke="#FED255"
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          {/* Central geometric Rub el Hizb star */}
          <g transform="translate(180 126)">
            <rect
              x="-16"
              y="-16"
              width="32"
              height="32"
              rx="2"
              stroke="#FED255"
              strokeWidth="1.8"
              fill="#C9A227"
              fillOpacity="0.22"
            />
            <rect
              x="-16"
              y="-16"
              width="32"
              height="32"
              rx="2"
              transform="rotate(45)"
              stroke="#FED255"
              strokeWidth="1.8"
              fill="#C9A227"
              fillOpacity="0.22"
            />
            <circle cx="0" cy="0" r="6" fill="#FED255" />
          </g>

          {/* Crown finial */}
          <line x1="180" y1="30" x2="180" y2="46" stroke="#FED255" strokeWidth="2" />
          <circle cx="180" cy="27" r="4" fill="#FED255" />

          {/* Side community cards (representing members & delegation) */}
          <g transform="translate(24 118)">
            <rect
              x="0"
              y="0"
              width="74"
              height="46"
              rx="10"
              fill="#FAF8F3"
              fillOpacity="0.96"
            />
            <circle cx="18" cy="23" r="9" fill="#14532D" fillOpacity="0.16" />
            <circle cx="18" cy="21" r="3.5" fill="#14532D" />
            <path d="M12 29 C13.5 26 22.5 26 24 29" stroke="#14532D" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="33" y="16" width="30" height="4.5" rx="2" fill="#14532D" />
            <rect x="33" y="25" width="22" height="3.5" rx="1.75" fill="#C9A227" />
          </g>

          <g transform="translate(262 96)">
            <rect
              x="0"
              y="0"
              width="74"
              height="46"
              rx="10"
              fill="#FAF8F3"
              fillOpacity="0.96"
            />
            <circle cx="18" cy="23" r="9" fill="#C9A227" fillOpacity="0.22" />
            <path
              d="M14 23 L17 26 L23 19.5"
              stroke="#14532D"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="33" y="16" width="30" height="4.5" rx="2" fill="#14532D" />
            <rect x="33" y="25" width="20" height="3.5" rx="1.75" fill="#707A6A" />
          </g>

          {/* Base horizon */}
          <line
            x1="56"
            y1="182"
            x2="304"
            y2="182"
            stroke="#FED255"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>

        <h2 className="font-display text-2xl font-bold mt-3 leading-snug">
          {mode === 'login'
            ? 'Retrouvez votre dahira en un instant'
            : 'Structurez votre dahira dès aujourd’hui'}
        </h2>
        <p className="text-sm text-white/80 mt-2 max-w-sm">
          {mode === 'login'
            ? 'Accédez à vos membres, vos délégations de rôles et votre espace personnel depuis mobile ou ordinateur.'
            : 'Votre espace est actif immédiatement après inscription, isolé et sécurisé pour votre communauté.'}
        </p>
      </div>

      {/* Bottom feature highlights */}
      <div className="relative z-10 grid grid-cols-1 gap-3 pt-4 border-t border-white/15">
        <div className="flex items-center gap-3 text-xs text-white/90">
          <div className="w-7 h-7 rounded-lg bg-[#C9A227]/20 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
            <Users className="w-3.5 h-3.5 text-[#FED255]" />
          </div>
          <span>Répertoire des membres avec numéros générés et fiches dédiées</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/90">
          <div className="w-7 h-7 rounded-lg bg-[#C9A227]/20 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
            <KeyRound className="w-3.5 h-3.5 text-[#FED255]" />
          </div>
          <span>Délégation claire des rôles (Adjoint, Trésorier, Secrétaire, personnalisés)</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/90">
          <div className="w-7 h-7 rounded-lg bg-[#C9A227]/20 border border-[#C9A227]/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#FED255]" />
          </div>
          <span>Isolation stricte entre dahiras et mots de passe temporaires sécurisés</span>
        </div>
      </div>
    </div>
  );
}
