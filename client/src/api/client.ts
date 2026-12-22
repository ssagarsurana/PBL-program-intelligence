import type {
  DashboardFilters,
  DashboardOverviewResponse,
  DataQualityResponse,
  EvidenceResponse,
  FilterMetadataResponse,
  GeographyPerformanceResponse,
  GrantFinanceResponse,
  GrantPerformanceRow,
  GrantSummary,
  MonthlyReviewSummaryResponse,
  RiskStatus,
  SchoolDrilldownResponse,
  TrendsResponse,
} from '../types';

function toQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `API request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) msg = err.error;
    } catch {
      // keep fallback message
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  getMetaFilters: () => fetchJson<FilterMetadataResponse>('/api/meta/filters'),

  getDashboardOverview: (filters: DashboardFilters) =>
    fetchJson<DashboardOverviewResponse>(
      `/api/dashboard/overview${toQuery({
        month: filters.month,
        district: filters.district,
        block: filters.block,
        grade: filters.grade,
        subjectTaught: filters.subjectTaught,
        sessionSubject: filters.sessionSubject,
      })}`
    ),

  getDashboardTrends: (filters: Omit<DashboardFilters, 'month'>) =>
    fetchJson<TrendsResponse>(
      `/api/dashboard/trends${toQuery({
        district: filters.district,
        block: filters.block,
        grade: filters.grade,
        subjectTaught: filters.subjectTaught,
        sessionSubject: filters.sessionSubject,
      })}`
    ),

  getGeographyPerformance: (
    opts: DashboardFilters & {
      level: 'district' | 'block';
      minSchools: number;
      sortBy: 'attendancePct' | 'participationPct' | 'evidencePct' | 'gapToOnTrackPp' | 'schoolCount';
      order: 'asc' | 'desc';
    }
  ) =>
    fetchJson<GeographyPerformanceResponse>(
      `/api/geography/performance${toQuery({
        month: opts.month,
        district: opts.district,
        block: opts.block,
        grade: opts.grade,
        subjectTaught: opts.subjectTaught,
        sessionSubject: opts.sessionSubject,
        level: opts.level,
        minSchools: opts.minSchools,
        sortBy: opts.sortBy,
        order: opts.order,
      })}`
    ),

  getSchoolsDrilldown: (
    opts: DashboardFilters & {
      riskStatus?: RiskStatus;
      search?: string;
      page: number;
      pageSize: number;
    }
  ) =>
    fetchJson<SchoolDrilldownResponse>(
      `/api/geography/schools${toQuery({
        month: opts.month,
        district: opts.district,
        block: opts.block,
        grade: opts.grade,
        subjectTaught: opts.subjectTaught,
        sessionSubject: opts.sessionSubject,
        riskStatus: opts.riskStatus,
        search: opts.search,
        page: opts.page,
        pageSize: opts.pageSize,
      })}`
    ),

  getGrants: () =>
    fetchJson<{ scope: 'grant_reporting'; grants: GrantSummary[] }>('/api/grants'),

  getGrantPerformance: (grantId: string, month?: string) =>
    fetchJson<{
      scope: 'grant_reporting';
      grantId: string;
      count: number;
      records: GrantPerformanceRow[];
    }>(`/api/grants/${encodeURIComponent(grantId)}/performance${toQuery({ month })}`),

  getGrantFinance: (grantId: string, month?: string) =>
    fetchJson<{
      scope: 'grant_reporting';
      grantId: string;
      count: number;
      records: GrantFinanceResponse[];
    }>(`/api/grants/${encodeURIComponent(grantId)}/finance${toQuery({ month })}`),

  getGrantEvidence: (grantId?: string, month?: string) => {
    if (grantId) {
      return fetchJson<EvidenceResponse>(
        `/api/grants/${encodeURIComponent(grantId)}/evidence${toQuery({ month })}`
      );
    }
    return fetchJson<EvidenceResponse>(
      `/api/grants/evidence/all${toQuery({ month })}`
    );
  },

  getDataQuality: () => fetchJson<DataQualityResponse>('/api/data-quality'),

  getReviewSummary: (filters: DashboardFilters) =>
    fetchJson<MonthlyReviewSummaryResponse>(
      `/api/review/summary${toQuery({
        month: filters.month,
        district: filters.district,
        block: filters.block,
        grade: filters.grade,
        subjectTaught: filters.subjectTaught,
        sessionSubject: filters.sessionSubject,
      })}`
    ),
};
