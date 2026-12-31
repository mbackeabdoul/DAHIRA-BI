import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { useAuth } from '../../../context/AuthContext';
import { AuthIllustrationPanel } from '../components/AuthIllustrationPanel';
import { LoginForm } from '../components/LoginForm';
import { RegisterForm } from '../components/RegisterForm';
import { useLoginDahira, useRegisterDahira } from '../hooks/useAuthMutations';

export function AuthPage({ initialTab = 'login' }: { initialTab?: 'login' | 'register' }) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [error, setError] = useState<string | null>(null);
  const [retryCountdown, setRetryCountdown] = useState(0);

  const { refreshSession, setDahiraPasswordChangeRequired, setDahiraSuspended } = useAuth();
  const navigate = useNavigate();
  const loginMutation = useLoginDahira();
  const registerMutation = useRegisterDahira();

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  async function handleLogin(payload: { phone: string; password: string }) {
    setError(null);
    try {
      const res = await loginMutation.mutateAsync(payload);
      if (res.account.mustChangePassword) {
        setDahiraPasswordChangeRequired();
        navigate('/change-password', { replace: true });
        return;
      }
      await refreshSession();
      navigate(res.permissions.includes('members:manage') ? '/members' : '/my-space', {
        replace: true,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.retryAfterSeconds) {
          setRetryCountdown(err.retryAfterSeconds);
          setError(`Trop de tentatives. Réessayez dans ${err.retryAfterSeconds} secondes.`);
        } else if (err.status === 403 && err.code === 'DAHIRA_SUSPENDED') {
          setDahiraSuspended();
        } else {
          setError(err.message);
        }
      } else {
        setError('Connexion impossible. Vérifiez votre réseau.');
      }
    }
  }

  async function handleRegister(payload: {
    name: string;
    city: string;
    fullName: string;
    phone: string;
    password: string;
  }) {
    setError(null);
    try {
      await registerMutation.mutateAsync(payload);
      await refreshSession();
      navigate('/members', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429 && err.retryAfterSeconds) {
          setRetryCountdown(err.retryAfterSeconds);
          setError(
            `Trop d’inscriptions depuis cette connexion. Réessayez dans ${err.retryAfterSeconds} secondes.`,
          );
        } else {
          setError(err.message);
        }
      } else {
        setError('Inscription impossible. Vérifiez votre réseau.');
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-md lg:max-w-5xl bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 flex flex-col">
          {/* Header compact sur mobile, épuré sur desktop */}
          <div className="bg-[#14532D] islamic-pattern px-6 py-6 text-white text-center lg:bg-white lg:bg-none lg:text-[#181D16] lg:text-left lg:px-8 lg:pt-8 lg:pb-4">
            <img
              src="/logo-dahira-bi.png"
              alt="Dahira-Bi"
              className="w-16 h-16 mx-auto mb-3 rounded-xl bg-[#FAF8F3] p-1 object-contain shadow-sm lg:hidden"
            />
            <h1 className="font-display text-2xl font-bold">
              <span>Dahira</span>
              <span className="text-[#C9A227]">-Bi</span>
            </h1>
            <p className="text-sm text-white/85 lg:text-[#404A3B] mt-1">
              {tab === 'login'
                ? 'Accédez à l’espace de votre dahira.'
                : 'Créez l’espace de votre dahira pour commencer immédiatement.'}
            </p>
          </div>

          <div className="grid grid-cols-2 border-b border-[#E5E2D9] lg:mx-8">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`py-3.5 text-sm font-semibold transition-colors cursor-pointer ${
                tab === 'login'
                  ? 'text-[#14532D] border-b-2 border-[#14532D] bg-[#FAF8F3]/60 lg:bg-transparent'
                  : 'text-[#707A6A] hover:text-[#181D16]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`py-3.5 text-sm font-semibold transition-colors cursor-pointer ${
                tab === 'register'
                  ? 'text-[#14532D] border-b-2 border-[#14532D] bg-[#FAF8F3]/60 lg:bg-transparent'
                  : 'text-[#707A6A] hover:text-[#181D16]'
              }`}
            >
              Inscrire ma dahira
            </button>
          </div>

          <div className="p-6 lg:px-8 lg:py-6 flex-1">
            {retryCountdown > 0 && (
              <div className="mb-4 flex items-center gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm">
                <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Veuillez patienter encore {retryCountdown} secondes avant de réessayer.</span>
              </div>
            )}

            {error && retryCountdown === 0 && (
              <div className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                {error}
              </div>
            )}

            {tab === 'login' ? (
              <LoginForm
                disabled={retryCountdown > 0}
                submitting={loginMutation.isPending}
                onSubmit={(p) => void handleLogin(p)}
              />
            ) : (
              <RegisterForm
                disabled={retryCountdown > 0}
                submitting={registerMutation.isPending}
                onSubmit={(p) => void handleRegister(p)}
              />
            )}
          </div>
        </div>

        <AuthIllustrationPanel mode={tab} />
      </div>
    </div>
  );
}
