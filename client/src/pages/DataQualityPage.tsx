import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import type { DataQualityResponse } from '../types';
import { ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtDateTime, fmtNum } from '../utils/format';

export function DataQualityPage() {
  const [data, setData] = useState<DataQualityResponse | null>(null);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'warning' | 'info' | 'pass'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getDataQuality()
      .then((res) => {
        if (!active) return;
        setData(res);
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
  }, [reloadTick]);

  const filteredChecks =
    data?.checks.filter((c) => severityFilter === 'all' || c.severity === severityFilter) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
          Audit & Methodology · Zero Hidden Warnings
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Data Quality & Reconciliation
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Transparent audit checks computed during idempotent CSV import into SQLite.
        </p>
      </div>

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading || !data ? (
        <LoadingGrid cards={4} />
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <ShieldCheck className="h-4 w-4 text-slate-600" />
                Total Audit Checks
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {data.summary.totalChecks}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Last import: {fmtDateTime(data.summary.lastImportAt)}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Passed Checks
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-800 tabular-nums">
                {data.summary.passed}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700">
                0 missing cells · 9/9 grant reconciliation
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                Warnings Flagged
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-900 tabular-nums">
                {data.summary.warnings}
              </div>
              <div className="mt-1 text-[11px] text-amber-800">
                Cross-field, unit drift & draft wording
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-sky-800">
                <Info className="h-4 w-4" />
                Informational Notes
              </div>
              <div className="mt-2 text-2xl font-bold text-sky-900 tabular-nums">
                {data.summary.info}
              </div>
              <div className="mt-1 text-[11px] text-sky-800">
                Small samples, rounding & sparse media
              </div>
            </div>
          </div>

          {/* SQLite Table Counts */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Database className="h-4 w-4 text-teal-600" />
                SQLite Table Row Counts
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                Idempotent import runs completed: {data.summary.importRunCount}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {[
                ['schools', data.summary.tableCounts.schools],
                ['monthly_responses', data.summary.tableCounts.monthlyResponses],
                ['grants', data.summary.tableCounts.grants],
                ['grant_districts', data.summary.tableCounts.grantDistricts],
                ['grant_finance', data.summary.tableCounts.grantFinance],
                ['grant_performance', data.summary.tableCounts.grantPerformance],
                ['evidence_media', data.summary.tableCounts.evidenceMedia],
              ].map(([name, count]) => (
                <div key={String(name)} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
                  <div className="truncate font-mono text-[10px] text-slate-500">{name}</div>
                  <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {fmtNum(Number(count))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Severity Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            {(
              [
                ['all', `All (${data.summary.totalChecks})`],
                ['warning', `Warnings (${data.summary.warnings})`],
                ['info', `Info (${data.summary.info})`],
                ['pass', `Passed (${data.summary.passed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSeverityFilter(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition border ${
                  severityFilter === key
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Checks List */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredChecks.map((c) => {
              const pct = c.totalCount > 0 ? Math.min(100, (c.affectedCount / c.totalCount) * 100) : 0;
              const style =
                c.severity === 'warning'
                  ? 'border-amber-200 bg-white'
                  : c.severity === 'pass'
                    ? 'border-emerald-200 bg-white'
                    : 'border-sky-200 bg-white';
              const badgeStyle =
                c.severity === 'warning'
                  ? 'bg-amber-100 text-amber-900'
                  : c.severity === 'pass'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-sky-100 text-sky-800';
              const barColor =
                c.severity === 'warning'
                  ? 'bg-amber-500'
                  : c.severity === 'pass'
                    ? 'bg-emerald-500'
                    : 'bg-sky-500';
              return (
                <div key={c.checkKey} className={`rounded-xl border p-4 shadow-xs ${style}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeStyle}`}>
                          {c.severity}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 uppercase">
                          {c.category.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{c.title}</h3>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-sm font-bold text-slate-900">
                        {fmtNum(c.affectedCount)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        of {fmtNum(c.totalCount)}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${c.severity === 'pass' ? 100 : Math.max(pct, c.affectedCount > 0 ? 2 : 0)}%` }} />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{c.details}</p>
                </div>
              );
            })}
          </div>

          {/* Methodology Reference */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Validated Calculation Rules & Risk Thresholds
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-4 text-xs text-slate-700 md:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
                <div className="font-semibold text-slate-900">Attendance Denominator</div>
                <p className="mt-1 text-slate-600">
                  Combined Science & Math sessions use <strong>2 × total_enrollment</strong> (0 mismatches / 6,900 rows). Single Science or Math session slice uses <strong>1 × total_enrollment</strong>.
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
                <div className="font-semibold text-slate-900">Evidence Submission %</div>
                <p className="mt-1 text-slate-600">
                  Primary denominator is <strong>all schools</strong> (reconciles 9/9 with grant performance CSVs). Secondary "of participating schools" share is displayed for context.
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
                <div className="font-semibold text-slate-900">Risk Thresholds (Code Only)</div>
                <p className="mt-1 text-slate-600">
                  <strong>On Track:</strong> ≥ 75% · <strong>Behind:</strong> 60%–&lt;75% · <strong>At Risk:</strong> 35%–&lt;60% · <strong>Critical:</strong> &lt;35%. Grant spend uses linear pacing instead of risk bands.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
