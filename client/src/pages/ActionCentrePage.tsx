import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, ListChecks } from 'lucide-react';
import { api } from '../api/client';
import type {
  DashboardOverviewResponse,
  DataQualityResponse,
  FilterMetadataResponse,
  GeographyPerformanceResponse,
  GrantFinanceResponse,
  GrantPerformanceRow,
} from '../types';
import { EmptyPanel, ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtMonth, fmtPct } from '../utils/format';

type ActionStatus = 'Open' | 'In Progress' | 'Done';
type ActionPriority = 'Critical' | 'High' | 'Medium';

interface DerivedAction {
  id: string;
  scope: 'overall_program' | 'grant_reporting' | 'data_quality';
  title: string;
  description: string;
  owner: string;
  priority: ActionPriority;
  dueDate: string;
  linkedMetric: string;
  sourceLabel: string;
}

const STORAGE_KEY = 'm4c_pbl_action_statuses_v1';

const PRIORITY_STYLE: Record<ActionPriority, string> = {
  Critical: 'bg-rose-50 text-rose-700 border-rose-200',
  High: 'bg-orange-50 text-orange-800 border-orange-200',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200',
};

const SCOPE_STYLE: Record<DerivedAction['scope'], string> = {
  overall_program: 'bg-teal-50 text-teal-700 border-teal-200',
  grant_reporting: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  data_quality: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function ActionCentrePage({ meta }: { meta: FilterMetadataResponse }) {
  const [month, setMonth] = useState<string>('2025-09');
  const [scopeFilter, setScopeFilter] = useState<'all' | DerivedAction['scope']>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ActionPriority>('all');

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [geo, setGeo] = useState<GeographyPerformanceResponse | null>(null);
  const [grantPerfs, setGrantPerfs] = useState<GrantPerformanceRow[]>([]);
  const [grantFins, setGrantFins] = useState<GrantFinanceResponse[]>([]);
  const [dq, setDq] = useState<DataQualityResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [statusMap, setStatusMap] = useState<Record<string, ActionStatus>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, ActionStatus>) : {};
    } catch {
      return {};
    }
  });

  const updateStatus = (id: string, next: ActionStatus) => {
    setStatusMap((prev) => {
      const updated = { ...prev, [id]: next };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      api.getDashboardOverview({
        month,
        grade: 'all',
        subjectTaught: 'all',
        sessionSubject: 'all',
      }),
      api.getGeographyPerformance({
        month,
        grade: 'all',
        subjectTaught: 'all',
        sessionSubject: 'all',
        level: 'district',
        minSchools: 10,
        sortBy: 'attendancePct',
        order: 'asc',
      }),
      api.getGrants(),
      api.getDataQuality(),
    ])
      .then(async ([ov, geoRes, grantList, dqRes]) => {
        const [perfs, fins] = await Promise.all([
          Promise.all(grantList.grants.map((g) => api.getGrantPerformance(g.grantId, month))),
          Promise.all(grantList.grants.map((g) => api.getGrantFinance(g.grantId, month))),
        ]);
        if (!active) return;
        setOverview(ov);
        setGeo(geoRes);
        setGrantPerfs(perfs.flatMap((p) => p.records));
        setGrantFins(fins.flatMap((f) => f.records));
        setDq(dqRes);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month, reloadTick]);

  // Deterministically derive gap-linked actions straight from live API responses
  const actions = useMemo<DerivedAction[]>(() => {
    const list: DerivedAction[] = [];

    if (geo && geo.bottomPerformers.length > 0) {
      const lowest = geo.bottomPerformers[0];
      if (lowest.attendancePct !== null && lowest.attendancePct < 75) {
        list.push({
          id: `geo-att-${month}-${lowest.district}`,
          scope: 'overall_program',
          title: `Accelerate PBL attendance mentoring in ${lowest.district}`,
          description: `${lowest.district} (${lowest.schoolCount} schools) is the lowest-attendance district with n ≥ 10 at ${fmtPct(lowest.attendancePct)} (${lowest.overallRiskStatus}), ${lowest.gapToOnTrackPp?.toFixed(1)} pp below the 75% On Track threshold.`,
          owner: 'District Program Lead',
          priority: lowest.attendancePct < 35 ? 'Critical' : 'High',
          dueDate: month === '2025-09' ? '2025-10-15' : '2025-09-15',
          linkedMetric: `Attendance: ${fmtPct(lowest.attendancePct)} (Gap: ${lowest.gapToOnTrackPp?.toFixed(1)} pp)`,
          sourceLabel: 'GET /api/geography/performance (n ≥ 10)',
        });
      }
    }

    if (overview) {
      const lowestGrade = [...overview.gradeBreakdown]
        .filter((g) => g.combinedRatePct !== null)
        .sort((a, b) => (a.combinedRatePct ?? 0) - (b.combinedRatePct ?? 0))[0];
      if (lowestGrade && (lowestGrade.combinedRatePct ?? 100) < 75) {
        list.push({
          id: `grade-gap-${month}-${lowestGrade.grade}`,
          scope: 'overall_program',
          title: `Target Class ${lowestGrade.grade} PBL facilitation support`,
          description: `Class ${lowestGrade.grade} has the lowest combined attendance rate across grades at ${fmtPct(lowestGrade.combinedRatePct)} (Science: ${fmtPct(lowestGrade.scienceRatePct)}, Math: ${fmtPct(lowestGrade.mathRatePct)}).`,
          owner: 'Academic Support Lead',
          priority: lowestGrade.riskStatus === 'Critical' ? 'Critical' : lowestGrade.riskStatus === 'At Risk' ? 'High' : 'Medium',
          dueDate: month === '2025-09' ? '2025-10-20' : '2025-09-20',
          linkedMetric: `Class ${lowestGrade.grade} Combined: ${fmtPct(lowestGrade.combinedRatePct)} (${lowestGrade.riskStatus})`,
          sourceLabel: 'GET /api/dashboard/overview',
        });
      }
    }

    // Grant performance risk action
    const lowestGrant = [...grantPerfs]
      .filter((g) => g.recomputedFromPbl.attendancePct !== null)
      .sort((a, b) => (a.recomputedFromPbl.attendancePct ?? 0) - (b.recomputedFromPbl.attendancePct ?? 0))[0];
    if (lowestGrant && (lowestGrant.recomputedFromPbl.attendancePct ?? 100) < 75) {
      list.push({
        id: `grant-risk-${month}-${lowestGrant.grantId}`,
        scope: 'grant_reporting',
        title: `Attach district recovery plan to ${lowestGrant.grantName}`,
        description: `${lowestGrant.grantId} remains ${lowestGrant.recomputedFromPbl.riskStatus} at ${fmtPct(lowestGrant.recomputedFromPbl.attendancePct)} attendance across ${lowestGrant.coveredDistricts.join(', ')}. Report due ${lowestGrant.reportDueDate}.`,
        owner: 'Grant Manager',
        priority: lowestGrant.recomputedFromPbl.riskStatus === 'At Risk' ? 'High' : 'Medium',
        dueDate: lowestGrant.reportDueDate,
        linkedMetric: `Grant Att.: ${fmtPct(lowestGrant.recomputedFromPbl.attendancePct)} (${lowestGrant.recomputedFromPbl.riskStatus})`,
        sourceLabel: `GET /api/grants/${lowestGrant.grantId}/performance`,
      });
    }

    // Contradictory source draft text review
    const contradictedGrants = grantPerfs.filter((g) => g.sourceDraftTextWarning !== null);
    if (contradictedGrants.length > 0) {
      list.push({
        id: `grant-draft-fix-${month}`,
        scope: 'grant_reporting',
        title: `Correct wording in donor drafts for ${contradictedGrants.map((g) => g.grantId).join(', ')}`,
        description: `Static CSV draft_report_text claims "Core indicators are on track" even though overall grant risk is Behind. Use the rule-based narrative builder before submission.`,
        owner: 'M&E Reporting Lead',
        priority: 'High',
        dueDate: contradictedGrants[0].reportDueDate,
        linkedMetric: `${contradictedGrants.length} contradictory draft text row(s)`,
        sourceLabel: 'GET /api/grants/:id/performance',
      });
    }

    // Budget unit drift check
    const driftFins = grantFins.filter((f) => f.totals.unitDriftLineCount > 0);
    if (driftFins.length > 0) {
      list.push({
        id: `fin-drift-${month}`,
        scope: 'grant_reporting',
        title: `Reconcile ±1 unit cumulative budget drift in ${driftFins.map((f) => f.grantId).join(', ')}`,
        description: `${driftFins.reduce((s, f) => s + f.totals.unitDriftLineCount, 0)} budget line(s) in ${fmtMonth(month)} differ by ±1 unit between sum(monthly_utilized_units) and reported cumulative_utilized_units.`,
        owner: 'Finance Coordinator',
        priority: 'Medium',
        dueDate: month === '2025-09' ? '2025-10-18' : '2025-09-18',
        linkedMetric: `${driftFins.reduce((s, f) => s + f.totals.unitDriftLineCount, 0)} line(s) flagged`,
        sourceLabel: 'GET /api/grants/:id/finance',
      });
    }

    // Data quality cross-field check
    if (dq) {
      const clsMismatch = dq.checks.find((c) => c.checkKey === 'classes_conducted_vs_attendance');
      if (clsMismatch && clsMismatch.affectedCount > 0) {
        list.push({
          id: 'dq-cross-field-audit',
          scope: 'data_quality',
          title: 'Review survey form validation for class/subject consistency',
          description: `${clsMismatch.affectedCount.toLocaleString('en-IN')} of ${clsMismatch.totalCount.toLocaleString('en-IN')} records report partial classes conducted while logging attendance in other classes. Enforce skip-logic in future data collection.`,
          owner: 'Data & M&E Lead',
          priority: 'Medium',
          dueDate: '2025-10-25',
          linkedMetric: `${clsMismatch.affectedCount.toLocaleString('en-IN')} flagged records`,
          sourceLabel: 'GET /api/data-quality',
        });
      }
    }

    return list;
  }, [geo, overview, grantPerfs, grantFins, dq, month]);

  const filteredActions = actions.filter(
    (a) =>
      (scopeFilter === 'all' || a.scope === scopeFilter) &&
      (priorityFilter === 'all' || a.priority === priorityFilter)
  );

  const doneCount = actions.filter((a) => (statusMap[a.id] ?? 'Open') === 'Done').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700">
            Rule-Based Action Tracking · Live API Gaps
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Action Centre
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Prioritized follow-up actions derived deterministically from live API gaps for {fmtMonth(month)}. Status changes are saved in your browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs"
          >
            {meta.months.map((m) => (
              <option key={m} value={m}>
                {fmtMonth(m)}
              </option>
            ))}
          </select>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as typeof scopeFilter)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs"
          >
            <option value="all">All Scopes</option>
            <option value="overall_program">Overall Program</option>
            <option value="grant_reporting">Grant Reporting</option>
            <option value="data_quality">Data Quality</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs"
          >
            <option value="all">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
          </select>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ListChecks className="h-4 w-4 text-teal-600" />
            Derived Actions
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">{actions.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Clock className="h-4 w-4 text-amber-600" />
            Open / In Progress
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {actions.length - doneCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Completed
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">{doneCount}</div>
        </div>
      </div>

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading ? (
        <LoadingGrid cards={3} />
      ) : filteredActions.length === 0 ? (
        <EmptyPanel
          title="No actions match your filters"
          description="Try resetting the scope or priority dropdowns."
        />
      ) : (
        <div className="space-y-3">
          {filteredActions.map((a) => {
            const currentStatus: ActionStatus = statusMap[a.id] ?? 'Open';
            return (
              <div
                key={a.id}
                className={`rounded-xl border bg-white p-5 shadow-xs transition ${
                  currentStatus === 'Done'
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_STYLE[a.priority]}`}
                      >
                        {a.priority}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${SCOPE_STYLE[a.scope]}`}
                      >
                        {a.scope === 'overall_program'
                          ? 'Overall Program'
                          : a.scope === 'grant_reporting'
                            ? 'Grant Reporting'
                            : 'Data Quality'}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400">
                        Source: {a.sourceLabel}
                      </span>
                    </div>
                    <h2
                      className={`mt-2 text-sm font-bold ${
                        currentStatus === 'Done'
                          ? 'text-slate-500 line-through'
                          : 'text-slate-900'
                      }`}
                    >
                      {a.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{a.description}</p>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Owner: <strong className="text-slate-700">{a.owner}</strong>
                      </span>
                      <span>
                        Due: <strong className="tabular-nums text-slate-700">{a.dueDate}</strong>
                      </span>
                      <span>
                        Metric: <strong className="tabular-nums text-slate-700">{a.linkedMetric}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Status
                    </label>
                    <select
                      value={currentStatus}
                      onChange={(e) => updateStatus(a.id, e.target.value as ActionStatus)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none ${
                        currentStatus === 'Done'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : currentStatus === 'In Progress'
                            ? 'border-sky-300 bg-sky-50 text-sky-700'
                            : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      <option value="Open">Open</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Done">Done</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
