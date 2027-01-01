import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatYearMonth } from '../../lib/format';
import {
  EVENT_TYPE_BADGE_CLASSES,
  EVENT_TYPE_LABELS,
  formatEventDateTime,
  type EventListItemDto,
} from './eventsApi';

interface EventsCalendarViewProps {
  month: string;
  events: EventListItemDto[];
  isLoading: boolean;
  onMonthChange: (nextMonth: string) => void;
  onSelectEvent: (eventId: string) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function shiftYearMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildMonthGrid(ym: string): Array<{ day: number | null; key: string }> {
  const [yStr, mStr] = ym.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(Date.UTC(year, monthIdx, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const mondayOffset = (firstDay.getUTCDay() + 6) % 7;

  const cells: Array<{ day: number | null; key: string }> = [];
  for (let i = 0; i < mondayOffset; i += 1) {
    cells.push({ day: null, key: `pad-start-${i}` });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, key: `${ym}-${String(day).padStart(2, '0')}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, key: `pad-end-${cells.length}` });
  }
  return cells;
}

export function EventsCalendarView({
  month,
  events,
  isLoading,
  onMonthChange,
  onSelectEvent,
}: EventsCalendarViewProps) {
  const cells = buildMonthGrid(month);
  const eventsByDay = new Map<string, EventListItemDto[]>();

  for (const ev of events) {
    const dayKey = ev.startsAt.slice(0, 10);
    const list = eventsByDay.get(dayKey) ?? [];
    list.push(ev);
    eventsByDay.set(dayKey, list);
  }

  return (
    <div className="bg-white border border-[#E5E2D9] rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5E2D9] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onMonthChange(shiftYearMonth(month, -1))}
          aria-label="Mois précédent"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E5E2D9] text-xs font-semibold text-[#14532D] hover:bg-[#FAF8F3] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Précédent</span>
        </button>

        <h2 className="font-display text-base font-bold text-[#181D16]">
          {formatYearMonth(month)}
        </h2>

        <button
          type="button"
          onClick={() => onMonthChange(shiftYearMonth(month, 1))}
          aria-label="Mois suivant"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E5E2D9] text-xs font-semibold text-[#14532D] hover:bg-[#FAF8F3] cursor-pointer"
        >
          <span className="hidden sm:inline">Suivant</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="p-6 text-sm text-[#707A6A]">Chargement du calendrier…</div>
      ) : (
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase text-[#707A6A]">
            {WEEKDAYS.map((dayName) => (
              <div key={dayName} className="py-1">
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              const dayEvents = cell.day ? (eventsByDay.get(cell.key) ?? []) : [];
              return (
                <div
                  key={cell.key}
                  className={`min-h-[72px] sm:min-h-[96px] p-1.5 rounded-xl border ${
                    cell.day
                      ? 'bg-[#FAF8F3]/60 border-[#E5E2D9]'
                      : 'bg-slate-50/40 border-transparent'
                  }`}
                >
                  {cell.day && (
                    <>
                      <p className="text-xs font-semibold text-[#404A3B] mb-1">{cell.day}</p>
                      <div className="space-y-1">
                        {dayEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => onSelectEvent(ev.id)}
                            title={`${ev.title} (${EVENT_TYPE_LABELS[ev.type]})`}
                            className={`w-full text-left px-1.5 py-0.5 rounded-md text-[11px] font-semibold truncate border cursor-pointer ${
                              ev.status === 'cancelled'
                                ? 'bg-red-50 text-red-700 border-red-200 line-through'
                                : EVENT_TYPE_BADGE_CLASSES[ev.type]
                            }`}
                          >
                            {ev.title}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="md:hidden pt-2 border-t border-[#E5E2D9] space-y-2">
            <p className="text-xs font-semibold text-[#707A6A] uppercase">
              Événements du mois ({events.length})
            </p>
            {events.length === 0 ? (
              <p className="text-xs text-[#707A6A]">Aucun événement sur ce mois.</p>
            ) : (
              events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev.id)}
                  className="w-full text-left p-3 rounded-xl border border-[#E5E2D9] bg-[#FAF8F3] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#181D16] truncate">{ev.title}</p>
                    <p className="text-[11px] text-[#707A6A]">{formatEventDateTime(ev.startsAt)}</p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${EVENT_TYPE_BADGE_CLASSES[ev.type]}`}
                  >
                    {EVENT_TYPE_LABELS[ev.type]}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
