import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, ShieldCheck } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { useAuth } from '../../../context/AuthContext';
import { useSuperAdminLogin } from '../hooks/useSuperAdmin';

export function SuperAdminLoginPage() {
  const baseId = useId();
  const phoneId = `${baseId}-phone`;
  const passwordId = `${baseId}-password`;

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  const { setSuperAdminAuthenticated, setSuperAdminPasswordChangeRequired } = useAuth();
  const loginMutation = useSuperAdminLogin();
  const navigate = useNavigate();

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (retryCountdown > 0) return;
    setError(null);
    try {
      const account = await loginMutation.mutateAsync({ phone, password });
      if (account.mustChangePassword) {
        setSuperAdminPasswordChangeRequired();
        navigate('/super-admin/change-password', { replace: true });
      } else {
        setSuperAdminAuthenticated(account);
        navigate('/super-admin', { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.retryAfterSeconds) {
          setRetryCountdown(err.retryAfterSeconds);
          setError(`Trop de tentatives. Réessayez dans ${err.retryAfterSeconds} secondes.`);
        } else {
          setError(err.message);
        }
      } else {
        setError('Connexion impossible.');
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#14532D] islamic-pattern px-6 py-6 text-white text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C9A227]/20 border border-[#C9A227]/40 text-[#FED255] text-xs font-semibold mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Administration plateforme</span>
          </div>
          <h1 className="font-display text-2xl font-bold">Connexion super admin</h1>
          <p className="text-sm text-white/80 mt-1">Accès réservé à la gestion des dahiras.</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {retryCountdown > 0 && (
            <div className="flex items-center gap-2 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm">
              <Clock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Veuillez patienter encore {retryCountdown} secondes.</span>
            </div>
          )}

          {error && retryCountdown === 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor={phoneId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
              Numéro de téléphone
            </label>
            <input
              id={phoneId}
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <div>
            <label htmlFor={passwordId} className="block text-sm font-semibold text-[#181D16] mb-1.5">
              Mot de passe
            </label>
            <input
              id={passwordId}
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-12 px-3.5 rounded-xl border border-[#D1CEC5] bg-white focus:outline-none focus:border-[#14532D]"
            />
          </div>

          <button
            type="submit"
            disabled={loginMutation.isPending || retryCountdown > 0}
            className="w-full py-3.5 rounded-xl bg-[#14532D] text-white font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
          >
            {loginMutation.isPending ? 'Connexion…' : 'Se connecter'}
          </button>

          <div className="pt-3 text-center">
            <Link
              to="/login"
              className="text-xs font-medium text-[#707A6A] hover:text-[#14532D] underline underline-offset-4"
            >
              Retour à la connexion Dahira
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
