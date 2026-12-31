import { WifiOff } from 'lucide-react';

export function OfflineShell() {
  return (
    <div className="min-h-screen bg-[#FAF8F3] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl p-6 text-center shadow-sm">
        <img
          src="/logo-dahira-bi.png"
          alt="Dahira-Bi"
          className="w-20 h-20 mx-auto mb-4 rounded-xl object-contain"
        />
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium mb-4">
          <WifiOff className="w-4 h-4" />
          <span>Hors connexion</span>
        </div>
        <h1 className="font-display text-xl font-bold text-[#14532D] mb-2">
          Connexion Internet requise
        </h1>
        <p className="text-sm text-[#404A3B] leading-relaxed">
          Seule la coquille de l’application Dahira-Bi est disponible hors ligne : aucune donnée
          personnelle ou financière n’est conservée sur cet appareil. Reconnectez-vous au réseau
          pour continuer.
        </p>
      </div>
    </div>
  );
}
