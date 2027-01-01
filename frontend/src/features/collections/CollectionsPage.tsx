import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, Eye, FolderKanban, Plus } from 'lucide-react';
import { formatDateFr, formatFcfa } from '../../lib/format';
import { CollectionDetailModal } from './CollectionDetailModal';
import {
  COLLECTIONS_QUERY_KEY,
  collectionsApi,
  getCollectionApiErrorMessage,
  type CollectionLinkedEventDto,
  type CollectionStatus,
  type CollectionSummaryDto,
} from './collectionsApi';
import { CreateCollectionModal } from './CreateCollectionModal';

const STATUS_TABS: Array<{ value: '' | CollectionStatus; label: string }> = [
  { value: '', label: 'Toutes' },
  { value: 'open', label: 'Ouvertes' },
  { value: 'closed', label: 'Clôturées' },
];

function StatusBadge({ status }: { status: CollectionStatus }) {
  return status === 'open' ? (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-[#15803D] border border-emerald-200">
      Ouverte
    </span>
  ) : (
    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
      Clôturée
    </span>
  );
}

function LinkedEventMeta({ event }: { event?: CollectionLinkedEventDto | null }) {
  if (!event) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1">
      <Link
        to="/events"
        className="inline-flex items-center gap-1 text-xs font-medium text-[#14532D] hover:underline"
      >
        <CalendarDays className="w-3.5 h-3.5 text-[#C9A227] shrink-0" />
        <span>{event.title}</span>
      </Link>
      {event.status === 'cancelled' && (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
          Événement annulé
        </span>
      )}
    </div>
  );
}

export function CollectionsPage() {
  const [statusFilter, setStatusFilter] = useState<'' | CollectionStatus>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: [...COLLECTIONS_QUERY_KEY, 'list', statusFilter],
    queryFn: ({ signal }) =>
      collectionsApi.list(statusFilter ? { status: statusFilter } : undefined, signal),
  });

  const collections = listQuery.data ?? [];
  const openCount = collections.filter((c) => c.status === 'open').length;
  const totalCollected = collections.reduce((acc, c) => acc + c.totalCollected, 0);

  function renderProgressBar(col: CollectionSummaryDto) {
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#14532D]">{formatFcfa(col.totalCollected)}</span>
          <span className="font-semibold text-[#404A3B]">{col.progressPercent} %</span>
        </div>
        <div className="w-full h-2 bg-[#E5E2D9] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#14532D] rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, col.progressPercent))}%` }}
          />
        </div>
        <p className="text-[11px] text-[#707A6A]">
          Objectif : {formatFcfa(col.effectiveTargetAmount)} · {col.paidParticipantsCount}/
          {col.activeParticipantsCount} soldé(s)
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold border cursor-pointer ${
                statusFilter === tab.value
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-[#404A3B] border-[#E5E2D9] hover:bg-[#FAF8F3]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setSuccessMsg(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle collecte</span>
        </button>
      </div>

      {listQuery.error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {getCollectionApiErrorMessage(listQuery.error, 'Impossible de charger les collectes.')}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#14532D] text-white rounded-2xl p-5 islamic-pattern">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-white/80 uppercase tracking-wide">
              Total collecté
            </p>
            <FolderKanban className="w-4 h-4 text-[#C9A227]" />
          </div>
          <p className="font-display text-2xl font-bold mt-1.5">{formatFcfa(totalCollected)}</p>
          <p className="text-xs text-white/75 mt-1">Calculé côté serveur</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
            Collectes affichées
          </p>
          <p className="font-display text-2xl font-bold text-[#181D16] mt-1.5">
            {collections.length}
          </p>
          <p className="text-xs text-[#707A6A] mt-1">Selon le filtre sélectionné</p>
        </div>

        <div className="bg-white border border-[#E5E2D9] rounded-2xl p-5">
          <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
            Collectes ouvertes
          </p>
          <p className="font-display text-2xl font-bold text-[#15803D] mt-1.5">{openCount}</p>
          <p className="text-xs text-[#707A6A] mt-1">Acceptant les paiements</p>
        </div>
      </div>

      <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#181D16]">Collectes de la dahira</h2>
          <span className="text-xs text-[#707A6A]">{collections.length} collecte(s)</span>
        </div>

        {listQuery.isLoading ? (
          <div className="p-6 text-sm text-[#707A6A]">Chargement des collectes…</div>
        ) : collections.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#707A6A]">
            Aucune collecte trouvée pour ce filtre.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#FAF8F3] border-b border-[#E5E2D9] text-xs uppercase text-[#707A6A]">
                    <th className="py-3 px-4">Collecte</th>
                    <th className="py-3 px-4">Statut</th>
                    <th className="py-3 px-4 w-64">Progression</th>
                    <th className="py-3 px-4">Échéance</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2D9]">
                  {collections.map((col) => (
                    <tr key={col.id} className="hover:bg-[#FAF8F3]/60">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#181D16]">{col.name}</p>
                        <p className="text-xs text-[#707A6A]">
                          {col.scope === 'all_active' ? 'Tous les actifs' : 'Sélection'}
                          {col.isMandatory ? ' · Obligatoire' : ' · Facultative'}
                        </p>
                        <LinkedEventMeta event={col.event} />
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={col.status} />
                      </td>
                      <td className="py-3.5 px-4">{renderProgressBar(col)}</td>
                      <td className="py-3.5 px-4 text-xs text-[#404A3B]">
                        {col.dueDate ? formatDateFr(col.dueDate) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailId(col.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E2D9] bg-white text-[#14532D] text-xs font-semibold hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Détails</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#E5E2D9]">
              {collections.map((col) => (
                <div key={col.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#181D16]">{col.name}</p>
                      <p className="text-xs text-[#707A6A]">
                        {col.scope === 'all_active' ? 'Tous les actifs' : 'Sélection'}
                        {col.dueDate ? ` · Échéance ${formatDateFr(col.dueDate)}` : ''}
                      </p>
                      <LinkedEventMeta event={col.event} />
                    </div>
                    <StatusBadge status={col.status} />
                  </div>
                  {renderProgressBar(col)}
                  <button
                    type="button"
                    onClick={() => setDetailId(col.id)}
                    className="w-full py-2 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] text-[#14532D] text-xs font-semibold cursor-pointer"
                  >
                    Détails
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {createOpen && (
        <CreateCollectionModal
          onClose={() => setCreateOpen(false)}
          onCreated={(col) => setSuccessMsg(`Collecte « ${col.name} » créée avec succès.`)}
        />
      )}

      {detailId && <CollectionDetailModal collectionId={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}
