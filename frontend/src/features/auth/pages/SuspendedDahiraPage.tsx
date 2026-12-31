import { AlertOctagon, LogOut } from 'lucide-react';

interface SuspendedDahiraPageProps {
  onLogout: () => void;
}

export function SuspendedDahiraPage({ onLogout }: SuspendedDahiraPageProps) {
  return (
    <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl p-6 text-center shadow-sm space-y-5">
        <div className="w-14 h-14 mx-auto rounded-full bg-red-50 flex items-center justify-center text-[#B91C1C]">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-[#181D16]">Dahira suspendue</h1>
          <p className="text-sm text-[#404A3B] mt-2 leading-relaxed">
            L’accès à cette dahira est temporairement suspendu par l’administration de la
            plateforme. Aucune action métier n’est disponible pour le moment.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full py-3.5 px-4 rounded-xl bg-[#14532D] text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0F3E21] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Se déconnecter</span>
        </button>
      </div>
    </div>
  );
}
