import { useId, useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import { DASHBOARD_QUERY_KEY } from '../dashboard/dashboardApi';
import { MEMBER_CARD_QUERY_KEY } from '../members/memberCardApi';
import { getDahiraLogoUrl } from '../members/memberPhotoApi';
import {
  ACTIVITY_LOGS_QUERY_KEY,
  SETTINGS_QUERY_KEY,
  getSettingsErrorMessage,
  settingsApi,
  validateImageFileClient,
} from './settingsApi';

interface DahiraLogoUploaderProps {
  hasLogo: boolean;
  logoUpdatedAt: string | null;
  dahiraName: string;
  onLogoChanged?: () => Promise<void> | void;
}

export function DahiraLogoUploader({
  hasLogo,
  logoUpdatedAt,
  dahiraName,
  onLogoChanged,
}: DahiraLogoUploaderProps) {
  const qc = useQueryClient();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function syncAfterChange() {
    void qc.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: MEMBER_CARD_QUERY_KEY });
    void qc.invalidateQueries({ queryKey: ACTIVITY_LOGS_QUERY_KEY });
    await onLogoChanged?.();
  }

  const uploadMutation = useMutation({
    mutationFn: (file: File) => settingsApi.uploadLogo(file),
    onSuccess: async () => {
      setError(null);
      setSuccess('Le logo de la dahira a été mis à jour.');
      await syncAfterChange();
    },
    onError: (err) => {
      setSuccess(null);
      setError(getSettingsErrorMessage(err, 'Impossible de téléverser le logo.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => settingsApi.deleteLogo(),
    onSuccess: async () => {
      setError(null);
      setSuccess('Le logo personnalisé a été supprimé.');
      await syncAfterChange();
    },
    onError: (err) => {
      setSuccess(null);
      setError(getSettingsErrorMessage(err, 'Impossible de supprimer le logo.'));
    },
  });

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    if (!file) return;

    setSuccess(null);
    const validationError = validateImageFileClient(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    uploadMutation.mutate(file);
  }

  const busy = uploadMutation.isPending || deleteMutation.isPending;

  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5">
      <div className="flex items-center gap-2.5">
        <ImagePlus className="w-5 h-5 text-[#14532D]" />
        <div>
          <h2 className="font-display text-lg font-bold text-[#181D16]">Logo de la dahira</h2>
          <p className="text-xs text-[#707A6A]">
            Formats acceptés : PNG, JPEG ou WebP uniquement (512 Ko maximum, SVG interdit).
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

      <div className="flex flex-col sm:flex-row sm:items-center gap-5 bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-4">
        <div className="shrink-0 w-20 h-20 rounded-2xl bg-white border border-[#E5E2D9] p-1.5 flex items-center justify-center overflow-hidden">
          {hasLogo ? (
            <img
              src={getDahiraLogoUrl(logoUpdatedAt)}
              alt={`Logo ${dahiraName}`}
              className="w-full h-full object-contain rounded-xl"
            />
          ) : (
            <img
              src="/logo-dahira-bi.png"
              alt="Dahira-Bi"
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="flex-1 space-y-3 min-w-0">
          <p className="text-xs text-[#404A3B]">
            {hasLogo
              ? 'Un logo personnalisé est actuellement affiché dans la navigation et sur les cartes de membres.'
              : 'Aucun logo personnalisé enregistré. Le logo par défaut Dahira-Bi est utilisé.'}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={inputId}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532D] text-white text-xs font-semibold hover:bg-[#0F3E21] cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>{uploadMutation.isPending ? 'Envoi en cours…' : 'Choisir un logo'}</span>
            </label>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={handleFileChange}
              className="sr-only"
            />

            {hasLogo && (
              <button
                type="button"
                disabled={busy}
                onClick={() => deleteMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-300 text-[#B91C1C] text-xs font-semibold hover:bg-red-50 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteMutation.isPending ? 'Suppression…' : 'Supprimer le logo'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
