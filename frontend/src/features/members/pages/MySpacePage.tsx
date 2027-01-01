import { useId, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Coins,
  CreditCard,
  FolderKanban,
  HeartHandshake,
  Landmark,
  Lock,
  User,
} from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { useChangePassword } from '../../auth/hooks/useAuthMutations';
import { MemberCashSummaryCard } from '../../cash/components/MemberCashSummaryCard';
import { MyEventsTab } from '../../events/MyEventsTab';
import { MyCardTab } from '../../member-space/components/MyCardTab';
import { MyCollectionsTab } from '../../member-space/components/MyCollectionsTab';
import { MyDiayanteTab } from '../../member-space/components/MyDiayanteTab';
import { MySassSection } from '../../sass/components/MySassSection';
import { useMyMember } from '../hooks/useMembers';

type MySpaceTab = 'profile' | 'sass' | 'collections' | 'diayante' | 'events' | 'card' | 'cash';

export function MySpacePage() {
  const baseId = useId();
  const currentPwdId = `${baseId}-current-password`;
  const newPwdId = `${baseId}-new-password`;
  const confirmPwdId = `${baseId}-confirm-password`;

  const [activeTab, setActiveTab] = useState<MySpaceTab>('profile');

  const { data: member, isLoading } = useMyMember();
  const changePwd = useChangePassword('dahira');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);

  async function handleVoluntaryPasswordChange(e: FormEvent) {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);

    if (newPassword.trim().length < 8) {
      setPwdError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    try {
      await changePwd.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdSuccess('Votre mot de passe a été mis à jour.');
    } catch (err) {
      setPwdError(err instanceof ApiError ? err.message : 'Erreur lors du changement.');
    }
  }

  const tabs: Array<{ id: MySpaceTab; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Ma fiche & Sécurité', icon: User },
    { id: 'sass', label: 'Mon Sass mensuel', icon: Coins },
    { id: 'collections', label: 'Collectes', icon: FolderKanban },
    { id: 'diayante', label: 'Diayante', icon: HeartHandshake },
    { id: 'events', label: 'Événements', icon: CalendarDays },
    { id: 'card', label: 'Ma carte', icon: CreditCard },
    { id: 'cash', label: 'Synthèse caisse', icon: Landmark },
  ];

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Scrollable clean tabs on mobile & desktop, hidden in print */}
      <div className="print:hidden overflow-x-auto pb-1">
        <div
          role="tablist"
          aria-label="Sections de mon espace"
          className="bg-white border border-[#E5E2D9] rounded-2xl p-1.5 inline-flex flex-nowrap gap-1.5 min-w-full sm:min-w-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#14532D] text-white shadow-xs'
                    : 'text-[#404A3B] hover:bg-[#FAF8F3]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Ma fiche & Sécurité (default) */}
      {activeTab === 'profile' && (
        <div role="tabpanel" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-[#14532D]" />
              <h2 className="font-display text-lg font-bold text-[#181D16]">
                Ma fiche personnelle
              </h2>
            </div>

            {isLoading || !member ? (
              <p className="text-sm text-[#707A6A]">Chargement de votre fiche…</p>
            ) : (
              <dl className="space-y-3 text-sm bg-[#FAF8F3] p-4 rounded-xl border border-[#E5E2D9]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707A6A]">Nom complet</dt>
                  <dd className="font-semibold text-[#181D16]">{member.fullName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707A6A]">Téléphone</dt>
                  <dd className="font-medium text-[#181D16]">{member.phone}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707A6A]">Numéro de membre</dt>
                  <dd className="font-medium text-[#181D16]">{member.memberNumber}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707A6A]">Date d’adhésion</dt>
                  <dd className="font-medium text-[#181D16]">
                    {new Date(member.joinedAt).toLocaleDateString('fr-FR')}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#707A6A]">Rôles</dt>
                  <dd className="font-medium text-[#181D16]">
                    {member.accountType === 'dieuwrigne'
                      ? 'Dieuwrigne'
                      : member.roles.length > 0
                        ? member.roles.map((r) => r.name).join(', ')
                        : 'Membre'}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#14532D]" />
              <h2 className="font-display text-lg font-bold text-[#181D16]">
                Changer mon mot de passe
              </h2>
            </div>

            {pwdError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                {pwdError}
              </div>
            )}
            {pwdSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
                {pwdSuccess}
              </div>
            )}

            <form onSubmit={handleVoluntaryPasswordChange} className="space-y-4">
              <div>
                <label
                  htmlFor={currentPwdId}
                  className="block text-sm font-semibold text-[#181D16] mb-1"
                >
                  Mot de passe actuel
                </label>
                <input
                  id={currentPwdId}
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
                />
              </div>
              <div>
                <label htmlFor={newPwdId} className="block text-sm font-semibold text-[#181D16] mb-1">
                  Nouveau mot de passe (8 caractères minimum)
                </label>
                <input
                  id={newPwdId}
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
                />
              </div>
              <div>
                <label
                  htmlFor={confirmPwdId}
                  className="block text-sm font-semibold text-[#181D16] mb-1"
                >
                  Confirmer le nouveau mot de passe
                </label>
                <input
                  id={confirmPwdId}
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#D1CEC5]"
                />
              </div>
              <button
                type="submit"
                disabled={changePwd.isPending}
                className="w-full py-3 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
              >
                {changePwd.isPending ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 2: Mon Sass mensuel */}
      {activeTab === 'sass' && (
        <div role="tabpanel">
          <MySassSection />
        </div>
      )}

      {/* Tab 3: Collectes */}
      {activeTab === 'collections' && (
        <div role="tabpanel">
          <MyCollectionsTab />
        </div>
      )}

      {/* Tab 4: Diayante */}
      {activeTab === 'diayante' && (
        <div role="tabpanel">
          <MyDiayanteTab />
        </div>
      )}

      {/* Tab 5: Événements */}
      {activeTab === 'events' && (
        <div role="tabpanel">
          <MyEventsTab />
        </div>
      )}

      {/* Tab 6: Ma carte */}
      {activeTab === 'card' && (
        <div role="tabpanel">
          <MyCardTab />
        </div>
      )}

      {/* Tab 6: Synthèse caisse */}
      {activeTab === 'cash' && (
        <div role="tabpanel">
          <MemberCashSummaryCard />
        </div>
      )}
    </div>
  );
}
