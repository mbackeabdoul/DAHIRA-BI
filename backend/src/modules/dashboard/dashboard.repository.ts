import type { EventType } from '../../domain/events.js';
import type { SassMonthlyRatePoint } from '../../domain/sass.js';

export interface DashboardDahiraRecord {
  id: string;
  name: string;
  city: string;
  logoUpdatedAt: Date | null;
}

export interface DashboardMemberCounts {
  activeCount: number;
  disabledCount: number;
}

export interface DashboardSassConfigRecord {
  dueDay: number;
  lateThresholdMonths: number;
  firstConfiguredMonth: string;
  rates: SassMonthlyRatePoint[];
}

export interface DashboardSassData {
  config: DashboardSassConfigRecord | null;
  members: Array<{
    id: string;
    joinedAt: Date;
    status: 'active' | 'disabled';
  }>;
  activeAllocations: Array<{
    memberId: string;
    month: string;
    expectedAmount: number;
    allocatedAmount: number;
  }>;
  exemptions: Array<{
    memberId: string;
    month: string;
  }>;
}

export interface DashboardFinancesData {
  cashBalance: number;
  sass: DashboardSassData;
  openCollectionsCount: number;
  openCollectionsDue: Array<{
    id: string;
    name: string;
    dueDate: Date;
  }>;
}

export interface DashboardEventRecord {
  id: string;
  title: string;
  type: EventType;
  startsAt: Date;
  endsAt: Date | null;
  location: string | null;
}

export interface DashboardEventsData {
  nextEvent: DashboardEventRecord | null;
  upcomingThisMonthCount: number;
  upcomingNext7Days: Array<{
    id: string;
    title: string;
    type: EventType;
    startsAt: Date;
    location: string | null;
  }>;
}

export interface DashboardRepository {
  findDahiraInfo(dahiraId: string): Promise<DashboardDahiraRecord | null>;
  getMemberCounts(dahiraId: string): Promise<DashboardMemberCounts>;
  getFinancesData(
    dahiraId: string,
    todayStartUtc: Date,
    horizonEnd: Date,
  ): Promise<DashboardFinancesData>;
  getEventsData(
    dahiraId: string,
    now: Date,
    monthEndExclusive: Date,
    horizonEnd: Date,
  ): Promise<DashboardEventsData>;
}
