import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, ShieldCheck } from 'lucide-react';
import {
  ACTIVITY_LOGS_QUERY_KEY,
  getSettingsErrorMessage,
  settingsApi,
} from './settingsApi';

export function DahiraBackupSection() {
  const qc = useQueryClient();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleDownload() {
    setError(null);
    setSuccess(null);
    setDownloading(true);
    try {
      const { blob, filename } = await settingsApi.downloadDahiraBackup();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);

      setSuccess(`Sauvegarde téléchargée : ${filename}`);
      void qc.invalidateQueries({ queryKey: ACTIVITY_LOGS_QUERY_KEY });
    } catch (err) {
      setError(
        getSettingsErrorMessage(err, 'Impossible de télécharger la sauvegarde JSON.'),
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center">
          <Download className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-[#181D16]">
            Sauvegarde complète JSON de la dahira
          </h2>
          <p className="text-sm text-[#404A3B]">
            Exportez en un clic les données structurées de votre dahira (informations générales,
            membres, rôles, Sass mensuel, collectes, Diayante, journal de caisse immuable,
            événements et journal d’activité) au format JSON versionné.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
        <ShieldCheck className="w-5 h-5 text-[#14532D] shrink-0 mt-0.5" />
        <div className="text-xs text-[#404A3B] space-y-1">
          <p className="font-semibold text-[#181D16]">Garantie de confidentialité</p>
          <p>
            Cette sauvegarde ne contient <strong>aucun mot de passe</strong>, aucun hash
            d’authentification, aucun jeton ni secret de session. Seules les données de votre
            dahira sont incluses.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {success}
        </div>
      )}

      <div>
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownload()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>
            {downloading ? 'Préparation de la sauvegarde…' : 'Télécharger la sauvegarde JSON'}
          </span>
        </button>
      </div>
    </section>
  );
}
