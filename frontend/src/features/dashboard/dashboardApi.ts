import { ApiError, httpClient } from '../../api/httpClient';
import type { EventType } from '../events/eventsApi';

export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;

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

export interface DashboardPayload {
  generatedAt: string;
  dahira: DashboardDahiraInfo;
  members?: DashboardMembersStats;
  finances?: DashboardFinancesStats;
  events: DashboardEventsStats;
  alertsCount: number;
  alerts: DashboardAlert[];
}

export function getDashboardApiErrorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export const dashboardApi = {
  async get(signal?: AbortSignal): Promise<DashboardPayload> {
    const { data } = await httpClient.get<DashboardPayload>('/dashboard', { signal });
    return data;
  },
};
