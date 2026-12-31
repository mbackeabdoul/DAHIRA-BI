import { useId, useState, type FormEvent } from 'react';
import { Lock, LogOut } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { useChangePassword } from '../hooks/useAuthMutations';

interface MandatoryPasswordChangePageProps {
  mode: 'dahira' | 'super_admin';
  onSuccess: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function MandatoryPasswordChangePage({
  mode,
  onSuccess,
  onLogout,
}: MandatoryPasswordChangePageProps) {
  const baseId = useId();
  const currentPwdId = `${baseId}-current-password`;
  const newPwdId = `${baseId}-new-password`;
  const confirmPwdId = `${baseId}-confirm-password`;

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const changePwdMutation = useChangePassword(mode);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.trim().length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    try {
      await changePwdMutation.mutateAsync({ currentPassword, newPassword });
      await onSuccess();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de changer le mot de passe.');
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#14532D] islamic-pattern px-6 py-5 text-white">
          <h1 className="font-display text-xl font-bold">Changer le mot de passe</h1>
          <p className="text-sm text-white/85 mt-1">
            {mode === 'super_admin' ? 'Espace super administrateur' : 'Dahira-Bi'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-sm">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>Vous devez changer votre mot de passe avant de continuer.</span>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor={currentPwdId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
              Mot de passe actuel
            </label>
            <input
              id={currentPwdId}
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={newPwdId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
              Nouveau mot de passe (8 caractères minimum)
            </label>
            <input
              id={newPwdId}
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={confirmPwdId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
              Confirmer le nouveau mot de passe
            </label>
            <input
              id={confirmPwdId}
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <button
            type="submit"
            disabled={changePwdMutation.isPending}
            className="w-full py-3.5 rounded-xl bg-[#14532D] text-white font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
          >
            {changePwdMutation.isPending ? 'Validation…' : 'Valider le nouveau mot de passe'}
          </button>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full py-2.5 text-sm font-medium text-[#404A3B] hover:text-[#181D16] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Se déconnecter</span>
          </button>
        </form>
      </div>
    </div>
  );
}
