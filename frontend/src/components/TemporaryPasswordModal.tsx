import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';

interface TemporaryPasswordModalProps {
  memberName: string;
  temporaryPassword: string;
  onConfirmSaved: () => void;
}

export function TemporaryPasswordModal({
  memberName,
  temporaryPassword,
  onConfirmSaved,
}: TemporaryPasswordModalProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable in restricted browsers
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="temp-pwd-title"
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#14532D] islamic-pattern px-6 py-5 text-white">
          <h2 id="temp-pwd-title" className="font-display text-xl font-bold">
            Mot de passe temporaire
          </h2>
          <p className="text-sm text-white/85 mt-1">Membre : {memberName}</p>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Affiché une seule fois</p>
              <p className="mt-1">
                Ce mot de passe ne sera plus visible après la fermeture de cet écran.
              </p>
            </div>
          </div>

          <div className="bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-4 text-center">
            <p className="font-mono text-2xl font-bold tracking-wider text-[#14532D] select-all">
              {temporaryPassword}
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#14532D] text-[#14532D] text-sm font-semibold hover:bg-[#14532D]/5 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copié' : 'Copier le mot de passe'}</span>
            </button>
          </div>

          <p className="text-xs text-[#404A3B] text-center">
            Remettez ce mot de passe au membre. Il devra le changer obligatoirement dès sa première
            connexion.
          </p>

          <button
            type="button"
            onClick={onConfirmSaved}
            className="w-full py-3.5 px-4 rounded-xl bg-[#14532D] text-white font-semibold text-base hover:bg-[#0F3E21] transition-colors cursor-pointer"
          >
            J’ai enregistré le mot de passe
          </button>
        </div>
      </div>
    </div>
  );
}
