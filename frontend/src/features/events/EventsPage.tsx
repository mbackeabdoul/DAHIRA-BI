import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, List, Plus } from 'lucide-react';
import { getCurrentYearMonth } from '../../lib/format';
import { EventDetailModal } from './EventDetailModal';
import { EventFormModal } from './EventFormModal';
import {
  EVENTS_QUERY_KEY,
  eventsApi,
  getEventApiErrorMessage,
  type EventPeriodFilter,
  type EventStatus,
  type EventType,
} from './eventsApi';
import { EventsCalendarView } from './EventsCalendarView';
import { EventsListView } from './EventsListView';

interface EventsPageProps {
  canManageEvents?: boolean;
}

export function EventsPage({ canManageEvents = false }: EventsPageProps) {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [period, setPeriod] = useState<EventPeriodFilter>('upcoming');
  const [status, setStatus] = useState<'' | EventStatus>('');
  const [type, setType] = useState<'' | EventType>('');
  const [month, setMonth] = useState<string>(() => getCurrentYearMonth());
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const queryParams =
    viewMode === 'calendar'
      ? { month }
      : {
          period,
          ...(status ? { status } : {}),
          ...(type ? { type } : {}),
        };

  const listQuery = useQuery({
    queryKey: [...EVENTS_QUERY_KEY, viewMode, queryParams],
    queryFn: ({ signal }) => eventsApi.list(queryParams, signal),
  });

  const events = listQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E5E2D9] bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[#14532D] text-white'
                : 'text-[#404A3B] hover:bg-[#FAF8F3]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Liste</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-[#14532D] text-white'
                : 'text-[#404A3B] hover:bg-[#FAF8F3]'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Calendrier</span>
          </button>
        </div>

        {canManageEvents && (
          <button
            type="button"
            onClick={() => {
              setSuccessMsg(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532D] text-white text-sm font-semibold hover:bg-[#0F3E21] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvel événement</span>
          </button>
        )}
      </div>

      {listQuery.error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {getEventApiErrorMessage(listQuery.error, 'Impossible de charger les événements.')}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[#15803D] text-sm">
          {successMsg}
        </div>
      )}

      {viewMode === 'list' ? (
        <EventsListView
          events={events}
          isLoading={listQuery.isLoading}
          period={period}
          status={status}
          type={type}
          onPeriodChange={setPeriod}
          onStatusChange={setStatus}
          onTypeChange={setType}
          onSelectEvent={setSelectedEventId}
        />
      ) : (
        <EventsCalendarView
          month={month}
          events={events}
          isLoading={listQuery.isLoading}
          onMonthChange={setMonth}
          onSelectEvent={setSelectedEventId}
        />
      )}

      {createOpen && (
        <EventFormModal
          mode="create"
          onClose={() => setCreateOpen(false)}
          onSaved={(ev) => setSuccessMsg(`Événement « ${ev.title} » créé avec succès.`)}
        />
      )}

      {selectedEventId && (
        <EventDetailModal
          eventId={selectedEventId}
          canManageEvents={canManageEvents}
          onClose={() => setSelectedEventId(null)}
        />
      )}
    </div>
  );
}
