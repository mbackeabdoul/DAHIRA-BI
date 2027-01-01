import { Link } from 'react-router-dom';
import { CalendarDays, Coins, Landmark, MapPin, Users } from 'lucide-react';
import { formatFcfa, formatYearMonth } from '../../lib/format';
import {
  EVENT_TYPE_BADGE_CLASSES,
  EVENT_TYPE_LABELS,
  formatEventDateTime,
} from '../events/eventsApi';
import type {
  DashboardEventsStats,
  DashboardFinancesStats,
  DashboardMembersStats,
} from './dashboardApi';

interface DashboardStatCardsProps {
  members?: DashboardMembersStats;
  finances?: DashboardFinancesStats;
  events: DashboardEventsStats;
}

export function DashboardStatCards({ members, finances, events }: DashboardStatCardsProps) {
  const nextEvent = events.nextEvent;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {members && (
        <section className="bg-white border border-[#E5E2D9] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
                Membres actifs
              </p>
              <p className="font-display text-3xl font-bold text-[#14532D] mt-1.5">
                {members.activeCount}
              </p>
              <p className="text-xs text-[#404A3B] mt-1">
                {members.totalCount} au total · {members.disabledCount} désactivé(s)
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#14532D]">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <Link
            to="/members"
            className="text-xs font-semibold text-[#14532D] hover:underline self-start"
          >
            Gérer les membres →
          </Link>
        </section>
      )}

      {finances && (
        <section className="bg-[#14532D] text-white rounded-2xl p-5 islamic-pattern flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white/80 uppercase tracking-wide">
                Solde de caisse
              </p>
              <p className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
                {formatFcfa(finances.cashBalance)}
              </p>
              <p className="text-xs text-white/80 mt-1">
                {finances.openCollectionsCount} collecte(s) ouverte(s)
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 text-[#C9A227]">
              <Landmark className="w-5 h-5" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <Link to="/cash" className="text-[#C9A227] hover:underline">
              Journal de caisse →
            </Link>
            <Link to="/collections" className="text-white/90 hover:underline">
              Collectes →
            </Link>
          </div>
        </section>
      )}

      {finances && (
        <section className="bg-white border border-[#E5E2D9] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
                Sass — {formatYearMonth(finances.currentMonth)}
              </p>
              {finances.sassConfigured ? (
                <>
                  <p className="font-display text-3xl font-bold text-[#14532D] mt-1.5">
                    {finances.sassPaymentRatePercent} %
                  </p>
                  <p className="text-xs text-[#404A3B] mt-1">
                    {finances.sassPaidMembersCount}/{finances.sassExpectedMembersCount} à jour ·{' '}
                    <span className={finances.sassLateMembersCount > 0 ? 'text-amber-800 font-semibold' : ''}>
                      {finances.sassLateMembersCount} en retard
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-sm text-[#707A6A] mt-2">Sass mensuel non configuré.</p>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 text-[#C9A227]">
              <Coins className="w-5 h-5" />
            </div>
          </div>
          <Link
            to="/sass"
            className="text-xs font-semibold text-[#14532D] hover:underline self-start"
          >
            Suivi du Sass →
          </Link>
        </section>
      )}

      <section className="bg-white border border-[#E5E2D9] rounded-2xl p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#707A6A] uppercase tracking-wide">
              Prochain événement
            </p>
            {nextEvent ? (
              <div className="mt-1.5 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-lg font-bold text-[#181D16] truncate">
                    {nextEvent.title}
                  </p>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${EVENT_TYPE_BADGE_CLASSES[nextEvent.type]}`}
                  >
                    {EVENT_TYPE_LABELS[nextEvent.type]}
                  </span>
                </div>
                <p className="text-xs text-[#404A3B]">{formatEventDateTime(nextEvent.startsAt)}</p>
                {nextEvent.location && (
                  <p className="text-xs text-[#707A6A] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{nextEvent.location}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[#707A6A] mt-2">Aucun événement planifié à venir.</p>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 text-[#14532D] shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#707A6A]">
            {events.upcomingThisMonthCount} ce mois · {events.upcomingNext7DaysCount} dans 7 j
          </span>
          <Link to="/events" className="font-semibold text-[#14532D] hover:underline shrink-0">
            Agenda →
          </Link>
        </div>
      </section>
    </div>
  );
}
