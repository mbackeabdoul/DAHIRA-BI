import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError } from '../../../api/httpClient';
import { membersApi } from '../../../api/members.api';
import type { CsvConfirmResponse, CsvPreviewResponse } from '../../../api/types';
import { formatDateFr } from '../../../lib/format';
import { FINANCE_ACTIVE_MEMBERS_QUERY_KEY } from '../../cash/financeMembersApi';
import { COLLECTIONS_QUERY_KEY } from '../../collections/collectionsApi';
import { SASS_QUERY_KEY } from '../../sass/hooks/useSass';
import { MEMBERS_QUERY_KEY } from '../hooks/useMembers';

const MAX_CSV_FILE_BYTES = 256 * 1024;

interface MembersCsvImportModalProps {
  onClose: () => void;
}

type ImportStep = 1 | 2 | 3;

export function MembersCsvImportModal({ onClose }: MembersCsvImportModalProps) {
  const baseId = useId();
  const fileInputId = `${baseId}-file`;
  const pasteInputId = `${baseId}-paste`;

  const qc = useQueryClient();

  const [step, setStep] = useState<ImportStep>(1);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvContent, setCsvContent] = useState('');
  const [preview, setPreview] = useState<CsvPreviewResponse | null>(null);
  // Ephemeral local memory ONLY — never persisted in storage or React Query cache
  const [result, setResult] = useState<CsvConfirmResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const previewMutation = useMutation({
    mutationFn: (content: string) => membersApi.previewCsvImport(content),
  });

  const confirmMutation = useMutation({
    mutationFn: (content: string) => membersApi.confirmCsvImport(content),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: SASS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: FINANCE_ACTIVE_MEMBERS_QUERY_KEY });
    },
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      // Purge secrets on unmount
      setResult(null);
      setCsvContent('');
      setPreview(null);
      confirmMutation.reset();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSafeClose() {
    setResult(null);
    setCsvContent('');
    setPreview(null);
    setError(null);
    confirmMutation.reset();
    previewMutation.reset();
    onClose();
  }

  async function handleDownloadTemplate() {
    setError(null);
    setDownloadingTemplate(true);
    try {
      const templateText = await membersApi.downloadImportTemplate();
      const blob = new Blob([templateText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'modele-membres-dahira.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Impossible de télécharger le modèle CSV.',
      );
    } finally {
      setDownloadingTemplate(false);
    }
  }

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setError(null);
    if (file.size > MAX_CSV_FILE_BYTES) {
      setFileName(null);
      setCsvContent('');
      setError('Le fichier dépasse la taille maximale autorisée (256 Ko).');
      return;
    }
    setFileName(file.name);
    try {
      const text = await file.text();
      setCsvContent(text);
    } catch {
      setError('Impossible de lire le fichier sélectionné en UTF-8.');
    }
  }

  async function handlePreview() {
    setError(null);
    if (!csvContent.trim()) {
      setError('Veuillez choisir un fichier CSV ou coller son contenu.');
      return;
    }
    if (new Blob([csvContent]).size > MAX_CSV_FILE_BYTES) {
      setError('Le contenu CSV dépasse la taille maximale autorisée (256 Ko).');
      return;
    }

    try {
      const data = await previewMutation.mutateAsync(csvContent);
      setPreview(data);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Analyse CSV impossible.');
    }
  }

  async function handleConfirm() {
    setError(null);
    try {
      const data = await confirmMutation.mutateAsync(csvContent);
      // Immediately clear mutation cache data and keep secrets strictly in local component state
      confirmMutation.reset();
      setResult(data);
      setStep(3);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Import CSV impossible.');
    }
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (key === '__all__') {
        setCopiedAll(true);
        setCopiedId(null);
      } else {
        setCopiedId(key);
        setCopiedAll(false);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
        setCopiedAll(false);
      }, 2500);
    } catch {
      // Clipboard API unavailable
    }
  }

  function handleCopyAll() {
    if (!result) return;
    const lines = result.created.map(
      (item) =>
        `${item.member.fullName} (${item.member.phone}) — Numéro: ${item.member.memberNumber} — Mot de passe temporaire: ${item.temporaryPassword}`,
    );
    void copyText(lines.join('\n'), '__all__');
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-xl flex flex-col">
        {/* Header */}
        <div className="bg-[#14532D] px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#C9A227]" />
            <div>
              <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
                Importer des membres (CSV)
              </h2>
              <p className="text-xs text-white/80">
                Étape {step} sur 3 —{' '}
                {step === 1
                  ? 'Fichier CSV'
                  : step === 2
                    ? 'Aperçu & validation'
                    : 'Remise unique des mots de passe'}
              </p>
            </div>
          </div>

          {step !== 3 && (
            <button
              type="button"
              onClick={handleSafeClose}
              aria-label="Fermer"
              className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Stepper Indicator */}
        <div className="px-6 py-3 bg-[#FAF8F3] border-b border-[#E5E2D9] flex items-center gap-2 text-xs shrink-0">
          {[
            { num: 1, label: '1. Fichier CSV' },
            { num: 2, label: '2. Aperçu' },
            { num: 3, label: '3. Mots de passe' },
          ].map((s) => (
            <div
              key={s.num}
              className={`px-3 py-1 rounded-full font-semibold ${
                step === s.num
                  ? 'bg-[#14532D] text-white'
                  : step > s.num
                    ? 'bg-emerald-100 text-[#15803D]'
                    : 'bg-white text-[#707A6A] border border-[#E5E2D9]'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          )}

          {/* STEP 1 : Upload / Paste CSV */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm text-[#404A3B]">
                  <p className="font-semibold text-[#181D16]">Format attendu (UTF-8)</p>
                  <p className="text-xs mt-0.5">
                    Colonnes obligatoires : <code>nom_complet</code>, <code>telephone</code>.
                    Colonne facultative : <code>date_adhesion</code> (AAAA-MM-JJ). Maximum 500
                    lignes.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={downloadingTemplate}
                  onClick={() => void handleDownloadTemplate()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#14532D] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#14532D]/5 shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingTemplate ? 'Téléchargement…' : 'Télécharger le modèle CSV'}
                  </span>
                </button>
              </div>

              <div>
                <label
                  htmlFor={fileInputId}
                  className="block text-sm font-semibold text-[#181D16] mb-1.5"
                >
                  Choisir un fichier CSV (.csv)
                </label>
                <div className="flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-[#D1CEC5] bg-[#FAF8F3]/60">
                  <Upload className="w-5 h-5 text-[#14532D] shrink-0" />
                  <input
                    id={fileInputId}
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
                    className="text-sm text-[#404A3B] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#14532D] file:text-white file:text-xs file:font-semibold file:cursor-pointer"
                  />
                </div>
                {fileName && (
                  <p className="text-xs text-[#15803D] mt-1 font-medium">
                    Fichier chargé : {fileName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={pasteInputId}
                  className="block text-sm font-semibold text-[#181D16] mb-1.5"
                >
                  Coller le contenu CSV
                </label>
                <textarea
                  id={pasteInputId}
                  rows={6}
                  value={csvContent}
                  onChange={(e) => setCsvContent(e.target.value)}
                  placeholder={'nom_complet,telephone,date_adhesion\nAminata Diallo,771234567,2026-01-15'}
                  className="w-full p-3.5 rounded-xl border border-[#D1CEC5] font-mono text-xs focus:outline-none focus:border-[#14532D]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={previewMutation.isPending}
                  onClick={() => void handlePreview()}
                  className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-60 cursor-pointer"
                >
                  {previewMutation.isPending ? 'Analyse en cours…' : 'Analyser et prévisualiser'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 : Preview & Validation */}
          {step === 2 && preview && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9]">
                  <p className="text-xs text-[#707A6A]">Total lignes</p>
                  <p className="font-display text-xl font-bold text-[#181D16]">
                    {preview.summary.totalRows}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-xs text-[#15803D]">Valides</p>
                  <p className="font-display text-xl font-bold text-[#15803D]">
                    {preview.summary.validCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200">
                  <p className="text-xs text-[#B91C1C]">Erreurs</p>
                  <p className="font-display text-xl font-bold text-[#B91C1C]">
                    {preview.summary.errorCount}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                Seules les lignes valides seront importées ; les lignes en erreur seront ignorées.
                Aucun compte n’a encore été créé.
              </div>

              {/* Preview list: desktop table + mobile cards */}
              <div className="border border-[#E5E2D9] rounded-xl overflow-hidden">
                <div className="hidden md:block overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-[#707A6A] uppercase sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Ligne</th>
                        <th className="py-2.5 px-3">Nom complet</th>
                        <th className="py-2.5 px-3">Téléphone</th>
                        <th className="py-2.5 px-3">Adhésion</th>
                        <th className="py-2.5 px-3">Statut & motifs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2D9]">
                      {preview.rows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.status === 'error' ? 'bg-red-50/40' : ''}
                        >
                          <td className="py-2.5 px-3 font-mono text-[#707A6A]">#{row.rowNumber}</td>
                          <td className="py-2.5 px-3 font-medium text-[#181D16]">
                            {row.fullName || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#404A3B]">
                            {row.phone || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-[#404A3B]">
                            {row.joinedAt ? formatDateFr(row.joinedAt) : 'Aujourd’hui'}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.status === 'valid' ? (
                              <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Valide
                              </span>
                            ) : (
                              <div className="space-y-0.5 text-[#B91C1C]">
                                {row.errors.map((e, idx) => (
                                  <p key={`${row.rowNumber}-${idx}`} className="flex items-start gap-1">
                                    <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                    <span>{e.message}</span>
                                  </p>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-[#E5E2D9] max-h-72 overflow-y-auto">
                  {preview.rows.map((row) => (
                    <div
                      key={row.rowNumber}
                      className={`p-3.5 space-y-1 text-xs ${row.status === 'error' ? 'bg-red-50/40' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#181D16]">
                          #{row.rowNumber} — {row.fullName || 'Nom manquant'}
                        </span>
                        {row.status === 'valid' ? (
                          <span className="text-[#15803D] font-semibold">Valide</span>
                        ) : (
                          <span className="text-[#B91C1C] font-semibold">Erreur</span>
                        )}
                      </div>
                      <p className="font-mono text-[#404A3B]">{row.phone || 'Téléphone manquant'}</p>
                      {row.errors.map((e, idx) => (
                        <p key={`${row.rowNumber}-m-${idx}`} className="text-[#B91C1C]">
                          • {e.message}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => {
                    setError(null);
                    setStep(1);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
                >
                  Modifier le fichier
                </button>
                <button
                  type="button"
                  disabled={preview.summary.validCount === 0 || confirmMutation.isPending}
                  onClick={() => void handleConfirm()}
                  className="px-5 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {confirmMutation.isPending
                    ? 'Import en cours…'
                    : `Confirmer l’import (${preview.summary.validCount} ${
                        preview.summary.validCount > 1 ? 'membres' : 'membre'
                      })`}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 : One-Time Temporary Passwords */}
          {step === 3 && result && (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border-2 border-amber-400 text-amber-950">
                <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-bold text-red-900">Affichés une seule fois</p>
                  <p className="mt-1">
                    Ces mots de passe ne seront plus visibles après la fermeture de cet écran.
                    Copiez-les et remettez-les aux membres créés ; chacun devra définir son propre
                    mot de passe dès sa première connexion.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#181D16]">
                  {result.summary.createdCount} membre(s) créé(s)
                  {result.summary.skippedCount > 0
                    ? ` · ${result.summary.skippedCount} ligne(s) ignorée(s)`
                    : ''}
                </p>
                <button
                  type="button"
                  onClick={handleCopyAll}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#14532D] text-[#14532D] text-xs font-semibold hover:bg-[#14532D]/5 cursor-pointer"
                >
                  {copiedAll ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedAll ? 'Tout copié' : 'Tout copier'}</span>
                </button>
              </div>

              {/* Created members table / cards */}
              <div className="border border-[#E5E2D9] rounded-xl overflow-hidden">
                <div className="hidden md:block overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-[#707A6A] uppercase sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">Membre</th>
                        <th className="py-2.5 px-3">Téléphone</th>
                        <th className="py-2.5 px-3">Mot de passe temporaire</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2D9]">
                      {result.created.map((item) => (
                        <tr key={item.member.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#181D16]">{item.member.fullName}</p>
                            <p className="text-[11px] text-[#707A6A]">{item.member.memberNumber}</p>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#404A3B]">
                            {item.member.phone}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-sm font-bold text-[#14532D] bg-[#FAF8F3] px-2.5 py-1 rounded-lg border border-[#E5E2D9] select-all">
                              {item.temporaryPassword}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(item.temporaryPassword, item.member.id)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2D9] text-[#14532D] font-semibold hover:bg-[#FAF8F3] cursor-pointer"
                            >
                              {copiedId === item.member.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === item.member.id ? 'Copié' : 'Copier'}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-[#E5E2D9] max-h-64 overflow-y-auto">
                  {result.created.map((item) => (
                    <div key={item.member.id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold text-[#181D16]">
                          {item.member.fullName}
                        </span>
                        <span className="text-[#707A6A]">{item.member.memberNumber}</span>
                      </div>
                      <p className="font-mono text-[#404A3B]">{item.member.phone}</p>
                      <div className="flex items-center justify-between gap-2 bg-[#FAF8F3] p-2 rounded-lg border border-[#E5E2D9]">
                        <span className="font-mono font-bold text-[#14532D] select-all">
                          {item.temporaryPassword}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyText(item.temporaryPassword, item.member.id)}
                          className="px-2.5 py-1 rounded-lg border border-[#14532D] text-[#14532D] font-semibold cursor-pointer"
                        >
                          {copiedId === item.member.id ? 'Copié' : 'Copier'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {result.skipped.length > 0 && (
                <div className="p-4 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] space-y-2">
                  <p className="text-xs font-semibold text-[#181D16]">
                    Lignes ignorées ({result.skipped.length})
                  </p>
                  <ul className="space-y-1 text-xs text-[#404A3B] max-h-32 overflow-y-auto">
                    {result.skipped.map((sk) => (
                      <li key={sk.rowNumber}>
                        Ligne #{sk.rowNumber} ({sk.fullName || sk.phone || 'vide'}) :{' '}
                        <span className="text-[#B91C1C]">
                          {sk.errors.map((e) => e.message).join(' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={handleSafeClose}
                className="w-full py-3.5 px-4 rounded-xl bg-[#14532D] text-white font-semibold text-sm hover:bg-[#0F3E21] cursor-pointer"
              >
                J’ai enregistré les mots de passe — Fermer
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
