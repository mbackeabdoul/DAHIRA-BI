import { useEffect, useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, History, RotateCcw } from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_LOGS_QUERY_KEY,
  getSettingsErrorMessage,
  settingsApi,
  type ActivityCategory,
} from './settingsApi';

const PAGE_SIZE = 20;

const CATEGORY_BADGE_CLASSES: Record<ActivityCategory, string> = {
  members: 'bg-sky-50 text-sky-800 border-sky-200',
  roles: 'bg-purple-50 text-purple-800 border-purple-200',
  finances: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  events: 'bg-amber-50 text-amber-800 border-amber-200',
  settings: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatDateTimeFr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ActivityLogSection() {
  const baseId = useId();
  const categoryId = `${baseId}-category`;
  const actorId = `${baseId}-actor`;
  const fromId = `${baseId}-from`;
  const toId = `${baseId}-to`;

  const [category, setCategory] = useState<'' | ActivityCategory>('');
  const [actorAccountId, setActorAccountId] = useState('');
  const [knownActors, setKnownActors] = useState<Array<{ id: string; fullName: string }>>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);

  const queryParams = {
    ...(category ? { category } : {}),
    ...(actorAccountId ? { actorAccountId } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    limit: PAGE_SIZE,
    offset,
  };

  const logsQuery = useQuery({
    queryKey: [...ACTIVITY_LOGS_QUERY_KEY, queryParams],
    queryFn: ({ signal }) => settingsApi.listActivityLogs(queryParams, signal),
  });

  const items = logsQuery.data?.items ?? [];

  useEffect(() => {
    if (items.length === 0) return;
    setKnownActors((prev) => {
      const map = new Map(prev.map((a) => [a.id, a.fullName]));
      let changed = false;
      for (const item of items) {
        if (item.actor.id && map.get(item.actor.id) !== item.actor.fullName) {
          map.set(item.actor.id, item.actor.fullName);
          changed = true;
        }
      }
      if (!changed) return prev;
      return [...map.entries()]
        .map(([id, fullName]) => ({ id, fullName }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
    });
  }, [items]);

  const total = logsQuery.data?.total ?? 0;
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;
  const hasFilters = Boolean(category || actorAccountId || from || to);

  function resetFilters() {
    setCategory('');
    setActorAccountId('');
    setFrom('');
    setTo('');
    setOffset(0);
  }

  return (
    <section className="bg-white border border-[#E5E2D9] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <History className="w-5 h-5 text-[#14532D]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#181D16]">
              Journal d’activité de la dahira
            </h2>
            <p className="text-xs text-[#707A6A]">
              Historique horodaté des actions sensibles réalisées dans votre dahira.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#404A3B] bg-[#FAF8F3] border border-[#E5E2D9] px-3 py-1 rounded-full">
          {total} entrée{total > 1 ? 's' : ''}
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#FAF8F3] border border-[#E5E2D9] rounded-xl p-3.5 items-end">
        <div>
          <label htmlFor={categoryId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Catégorie
          </label>
          <select
            id={categoryId}
            value={category}
            onChange={(e) => { setCategory(e.target.value as '' | ActivityCategory); setOffset(0); }}
            className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-sm"
          >
            <option value="">Toutes les catégories</option>
            {ACTIVITY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{ACTIVITY_CATEGORY_LABELS[cat]}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={actorId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Auteur
          </label>
          <select
            id={actorId}
            value={actorAccountId}
            onChange={(e) => { setActorAccountId(e.target.value); setOffset(0); }}
            className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-sm"
          >
            <option value="">Tous les auteurs</option>
            {knownActors.map((actor) => (
              <option key={actor.id} value={actor.id}>{actor.fullName}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={fromId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Du
          </label>
          <input
            id={fromId}
            type="date"
            value={from}
            onChange={(e) => { setFrom(e.target.value); setOffset(0); }}
            className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-sm"
          />
        </div>

        <div>
          <label htmlFor={toId} className="block text-xs font-semibold text-[#404A3B] mb-1">
            Au
          </label>
          <input
            id={toId}
            type="date"
            value={to}
            onChange={(e) => { setTo(e.target.value); setOffset(0); }}
            className="w-full h-10 px-3 rounded-xl border border-[#D1CEC5] bg-white text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!hasFilters}
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold text-[#404A3B] hover:bg-[#FAF8F3] disabled:opacity-45 cursor-pointer w-full sm:w-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Réinitialiser</span>
          </button>
        </div>
      </div>

      {logsQuery.error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {getSettingsErrorMessage(logsQuery.error, 'Impossible de charger le journal d’activité.')}
        </div>
      )}

      {logsQuery.isLoading ? (
        <p className="text-sm text-[#707A6A] py-4">Chargement du journal d’activité…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[#707A6A] text-center py-8 bg-[#FAF8F3] rounded-xl border border-[#E5E2D9]">
          Aucune activité enregistrée pour ces critères.
        </p>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border border-[#E5E2D9] rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#FAF8F3] text-xs uppercase text-[#707A6A] border-b border-[#E5E2D9]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Catégorie</th>
                  <th className="px-4 py-3 font-semibold">Action & résumé</th>
                  <th className="px-4 py-3 font-semibold">Auteur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2D9]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-4 py-3 text-xs text-[#404A3B] whitespace-nowrap">
                      {formatDateTimeFr(item.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${CATEGORY_BADGE_CLASSES[item.category]}`}
                      >
                        {ACTIVITY_CATEGORY_LABELS[item.category]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#181D16]">{item.summary}</p>
                      <p className="text-[11px] font-mono text-[#707A6A] mt-0.5">{item.action}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#181D16] whitespace-nowrap">
                      {item.actor.fullName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((item) => (
              <article
                key={item.id}
                className="border border-[#E5E2D9] rounded-xl p-3.5 bg-[#FAF8F3]/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${CATEGORY_BADGE_CLASSES[item.category]}`}
                  >
                    {ACTIVITY_CATEGORY_LABELS[item.category]}
                  </span>
                  <span className="text-[11px] text-[#707A6A]">
                    {formatDateTimeFr(item.createdAt)}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#181D16]">{item.summary}</p>
                <div className="flex items-center justify-between text-xs text-[#707A6A] pt-1 border-t border-[#E5E2D9]">
                  <span className="font-semibold text-[#404A3B]">{item.actor.fullName}</span>
                  <span className="font-mono text-[11px]">{item.action}</span>
                </div>
              </article>
            ))}
          </div>

          {/* Pagination */}
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[#707A6A]">
                Affichage {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} sur {total}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold text-[#181D16] disabled:opacity-45 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Précédent</span>
                </button>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#D1CEC5] bg-white text-xs font-semibold text-[#181D16] disabled:opacity-45 cursor-pointer"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
