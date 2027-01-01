import { assertCanAccessDashboard } from './access-control.js';
import type { EventType } from './events.js';
import type { AccountRoleType, PermissionId } from './permissions.js';

export const ALERT_HORIZON_DAYS = 7;
const SEVEN_DAYS_MS = ALERT_HORIZON_DAYS * 24 * 60 * 60 * 1000;

export interface DashboardDahiraInfo {
  id: string;
  name: string;
  city: string;
  hasLogo: boolean;
  logoUpdatedAt: string | null;
}

export interface DashboardMembersStats {
  activeCount: number;
  disabledCount: number;
  totalCount: number;
}

export interface DashboardFinancesStats {
  cashBalance: number;
  currentMonth: string;
  sassConfigured: boolean;
  sassPaymentRatePercent: number;
  sassPaidMembersCount: number;
  sassExpectedMembersCount: number;
  sassLateMembersCount: number;
  openCollectionsCount: number;
}

export interface DashboardEventSummary {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
}

export interface DashboardEventsStats {
  nextEvent: DashboardEventSummary | null;
  upcomingThisMonthCount: number;
  upcomingNext7DaysCount: number;
}

export type DashboardAlertType = 'sass_late' | 'collection_due_soon' | 'upcoming_event';
export type DashboardAlertSeverity = 'warning' | 'info';

export interface DashboardAlert {
  id: string;
  type: DashboardAlertType;
  severity: DashboardAlertSeverity;
  title: string;
  message: string;
  actionPath: string;
  entityId?: string;
  dueDate?: string;
  startsAt?: string;
  count?: number;
}

export interface DashboardCollectionDueInput {
  id: string;
  name: string;
  dueDate: Date | string;
}

export interface DashboardEventUpcomingInput {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date | string;
  location?: string | null;
}

export interface BuildDashboardAlertsInput {
  now: Date;
  permissions: readonly PermissionId[];
  sassLateMembersCount?: number;
  sassCurrentMonth?: string;
  openCollectionsDue?: readonly DashboardCollectionDueInput[];
  upcomingEvents?: readonly DashboardEventUpcomingInput[];
}

export interface BuildDashboardPayloadInput {
  generatedAt: Date;
  accountType: AccountRoleType;
  permissions: readonly PermissionId[];
  dahira: DashboardDahiraInfo;
  members?: { activeCount: number; disabledCount: number } | null;
  finances?: DashboardFinancesStats | null;
  events: DashboardEventsStats;
  alerts: readonly DashboardAlert[];
}

export interface DashboardPayload {
  generatedAt: string;
  dahira: DashboardDahiraInfo;
  members?: DashboardMembersStats;
  finances?: DashboardFinancesStats;
  events: DashboardEventsStats;
  alertsCount: number;
  alerts: DashboardAlert[];
}

const ALERT_TYPE_PRIORITY: Record<DashboardAlertType, number> = {
  sass_late: 0,
  collection_due_soon: 1,
  upcoming_event: 2,
};

function toValidDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDayUtcMs(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0);
}

function isFinanceAlert(alert: DashboardAlert): boolean {
  return alert.type === 'sass_late' || alert.type === 'collection_due_soon';
}

function sortDashboardAlerts(alerts: DashboardAlert[]): DashboardAlert[] {
  return [...alerts].sort((a, b) => {
    const severityDiff = (a.severity === 'warning' ? 0 : 1) - (b.severity === 'warning' ? 0 : 1);
    if (severityDiff !== 0) return severityDiff;

    const typeDiff = ALERT_TYPE_PRIORITY[a.type] - ALERT_TYPE_PRIORITY[b.type];
    if (typeDiff !== 0) return typeDiff;

    const timeA = a.dueDate ?? a.startsAt ?? '';
    const timeB = b.dueDate ?? b.startsAt ?? '';
    return timeA.localeCompare(timeB);
  });
}

export function buildDashboardAlerts(input: BuildDashboardAlertsInput): DashboardAlert[] {
  const alerts: DashboardAlert[] = [];
  const canManageFinances = input.permissions.includes('finances:manage');
  const nowMs = input.now.getTime();
  const horizonMs = nowMs + SEVEN_DAYS_MS;
  const todayStartMs = startOfDayUtcMs(input.now);

  if (canManageFinances) {
    const lateCount = input.sassLateMembersCount ?? 0;
    if (lateCount > 0) {
      const monthSuffix = input.sassCurrentMonth ? ` (${input.sassCurrentMonth})` : '';
      alerts.push({
        id: `sass_late:${input.sassCurrentMonth ?? 'current'}`,
        type: 'sass_late',
        severity: 'warning',
        title: 'Retards de cotisation Sass',
        message: `${lateCount} membre${lateCount > 1 ? 's' : ''} en retard de Sass${monthSuffix}.`,
        actionPath: '/sass',
        count: lateCount,
      });
    }

    for (const collection of input.openCollectionsDue ?? []) {
      const due = toValidDate(collection.dueDate);
      if (!due) continue;
      const dueMs = due.getTime();
      if (dueMs >= todayStartMs && dueMs <= horizonMs) {
        alerts.push({
          id: `collection_due_soon:${collection.id}`,
          type: 'collection_due_soon',
          severity: 'warning',
          title: `Collecte à échéance proche : ${collection.name}`,
          message: `La collecte « ${collection.name} » arrive à échéance dans les ${ALERT_HORIZON_DAYS} prochains jours.`,
          actionPath: '/collections',
          entityId: collection.id,
          dueDate: due.toISOString(),
        });
      }
    }
  }

  for (const event of input.upcomingEvents ?? []) {
    const start = toValidDate(event.startsAt);
    if (!start) continue;
    const startMs = start.getTime();
    if (startMs >= nowMs && startMs <= horizonMs) {
      alerts.push({
        id: `upcoming_event:${event.id}`,
        type: 'upcoming_event',
        severity: 'info',
        title: `Événement proche : ${event.title}`,
        message: event.location
          ? `${event.title} prévu prochainement (${event.location}).`
          : `${event.title} prévu dans les ${ALERT_HORIZON_DAYS} prochains jours.`,
        actionPath: '/events',
        entityId: event.id,
        startsAt: start.toISOString(),
      });
    }
  }

  return sortDashboardAlerts(alerts);
}

export function buildDashboardPayload(input: BuildDashboardPayloadInput): DashboardPayload {
  assertCanAccessDashboard(input.accountType, input.permissions);

  const canManageMembers = input.permissions.includes('members:manage');
  const canManageFinances = input.permissions.includes('finances:manage');

  const filteredAlerts = sortDashboardAlerts(
    input.alerts.filter((alert) => canManageFinances || !isFinanceAlert(alert)),
  );

  const payload: DashboardPayload = {
    generatedAt: input.generatedAt.toISOString(),
    dahira: input.dahira,
    events: input.events,
    alertsCount: filteredAlerts.length,
    alerts: filteredAlerts,
  };

  if (canManageMembers && input.members) {
    payload.members = {
      activeCount: input.members.activeCount,
      disabledCount: input.members.disabledCount,
      totalCount: input.members.activeCount + input.members.disabledCount,
    };
  }

  if (canManageFinances && input.finances) {
    payload.finances = { ...input.finances };
  }

  return payload;
}
