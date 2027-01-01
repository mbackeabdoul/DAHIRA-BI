import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Download, History } from 'lucide-react';
import { ActivityLogSection } from './ActivityLogSection';
import { DahiraBackupSection } from './DahiraBackupSection';
import { DahiraInfoForm } from './DahiraInfoForm';
import { DahiraLogoUploader } from './DahiraLogoUploader';
import {
  SETTINGS_QUERY_KEY,
  getSettingsErrorMessage,
  settingsApi,
} from './settingsApi';

type SettingsTab = 'info' | 'backup' | 'activity';

interface SettingsPageProps {
  onSessionChanged?: () => Promise<void> | void;
}

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof Building2 }> = [
  { id: 'info', label: 'Informations & Logo', icon: Building2 },
  { id: 'backup', label: 'Sauvegarde JSON', icon: Download },
  { id: 'activity', label: 'Journal d’activité', icon: History },
];

export function SettingsPage({ onSessionChanged }: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('info');

  const settingsQuery = useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: ({ signal }) => settingsApi.getSettings(signal),
    enabled: activeTab === 'info',
  });

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto pb-1">
        <div
          role="tablist"
          aria-label="Sections des paramètres"
          className="bg-white border border-[#E5E2D9] rounded-2xl p-1.5 inline-flex flex-nowrap gap-1.5 min-w-full sm:min-w-0"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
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

      {activeTab === 'info' && (
        <div role="tabpanel" className="space-y-6">
          {settingsQuery.isLoading ? (
            <div className="bg-white border border-[#E5E2D9] rounded-2xl p-6 text-sm text-[#707A6A]">
              Chargement des paramètres de la dahira…
            </div>
          ) : settingsQuery.error || !settingsQuery.data ? (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm"
            >
              {getSettingsErrorMessage(
                settingsQuery.error,
                'Impossible de charger les paramètres de la dahira.',
              )}
            </div>
          ) : (
            <>
              <DahiraInfoForm settings={settingsQuery.data} onUpdated={onSessionChanged} />
              <DahiraLogoUploader
                hasLogo={settingsQuery.data.hasLogo}
                logoUpdatedAt={settingsQuery.data.logoUpdatedAt}
                dahiraName={settingsQuery.data.name}
                onLogoChanged={onSessionChanged}
              />
            </>
          )}
        </div>
      )}

      {activeTab === 'backup' && (
        <div role="tabpanel">
          <DahiraBackupSection />
        </div>
      )}

      {activeTab === 'activity' && (
        <div role="tabpanel">
          <ActivityLogSection />
        </div>
      )}
    </div>
  );
}
