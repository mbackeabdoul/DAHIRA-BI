import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Lock, X } from 'lucide-react';
import { formatFcfa } from '../../lib/format';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type CollectionSummaryDto,
} from './collectionsApi';

interface CloseCollectionModalProps {
  collection: CollectionSummaryDto;
  onClose: () => void;
  onClosed?: (collection: CollectionSummaryDto) => void;
}

export function CloseCollectionModal({ collection, onClose, onClosed }: CloseCollectionModalProps) {
  const baseId = useId();
  const qc = useQueryClient();

  const closeMutation = useMutation({
    mutationFn: () => collectionsApi.close(collection.id),
    onSuccess: (closed) => {
      void qc.invalidateQueries({ queryKey: COLLECTIONS_QUERY_KEY });
      onClosed?.(closed);
      onClose();
    },
  });

  const errorMessage = closeMutation.error
    ? getCollectionApiErrorMessage(closeMutation.error, 'Clôture impossible.')
    : null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${baseId}-title`}
    >
      <div className="w-full max-w-md bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-[#B91C1C] px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5" />
            <h2 id={`${baseId}-title`} className="font-display text-lg font-bold">
              Clôturer la collecte
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FAF8F3] border border-[#E5E2D9] text-sm space-y-1">
            <p className="font-semibold text-[#181D16]">{collection.name}</p>
            <p className="text-xs text-[#404A3B]">
              Collecté : <strong>{formatFcfa(collection.totalCollected)}</strong> /{' '}
              {formatFcfa(collection.effectiveTargetAmount)} ({collection.progressPercent} %)
            </p>
          </div>

          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p>
              <strong>Action définitive :</strong> une fois clôturée, cette collecte ne pourra plus
              être rouverte et aucun nouveau paiement ne pourra être enregistré. La liste des
              participants sera figée.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {errorMessage}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={closeMutation.isPending}
              className="px-4 py-2.5 rounded-xl border border-[#E5E2D9] text-sm font-semibold text-[#181D16] hover:bg-[#FAF8F3] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => closeMutation.mutate()}
              disabled={closeMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {closeMutation.isPending ? 'Clôture…' : 'Confirmer la clôture définitive'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
