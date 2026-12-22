import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ChevronLeft, ChevronRight, MapPin, Search, X } from 'lucide-react';
import { api } from '../api/client';
import type {
  DashboardFilters,
  FilterMetadataResponse,
  GeographyPerformanceResponse,
  GeographyPerformanceRow,
  RiskStatus,
  SchoolDrilldownResponse,
} from '../types';
import { FilterBar } from '../components/FilterBar';
import { RiskBadge } from '../components/RiskBadge';
import { EmptyPanel, ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtMonth, fmtNum, fmtPct, fmtPp } from '../utils/format';

function barColorForRisk(status: RiskStatus | null): string {
  switch (status) {
    case 'On Track':
      return '#10b981';
    case 'Behind':
      return '#f59e0b';
    case 'At Risk':
      return '#f97316';
    case 'Critical':
      return '#e11d48';
    default:
      return '#94a3b8';
  }
}

export function GeographyPage({
  meta,
  filters,
  onChangeFilters,
  onResetFilters,
}: {
  meta: FilterMetadataResponse;
  filters: DashboardFilters;
  onChangeFilters: (next: DashboardFilters) => void;
  onResetFilters: () => void;
}) {
  const [level, setLevel] = useState<'district' | 'block'>('district');
  const [minSchools, setMinSchools] = useState<number>(1);
  const [sortBy, setSortBy] = useState<
    'attendancePct' | 'participationPct' | 'evidencePct' | 'gapToOnTrackPp' | 'schoolCount'
  >('attendancePct');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');

  const [data, setData] = useState<GeographyPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Drill-down drawer state
  const [selectedGeo, setSelectedGeo] = useState<GeographyPerformanceRow | null>(null);
  const [drill, setDrill] = useState<SchoolDrilldownResponse | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [drillSearch, setDrillSearch] = useState('');
  const [drillRisk, setDrillRisk] = useState<RiskStatus | ''>('');
  const [drillPage, setDrillPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getGeographyPerformance({
        ...filters,
        block: level === 'district' ? undefined : filters.block,
        level,
        minSchools,
        sortBy,
        order,
      })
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
  }, [filters, level, minSchools, sortBy, order, reloadTick]);

  useEffect(() => {
    if (!selectedGeo) return;
    let active = true;
    setDrillLoading(true);
    setDrillError(null);
    api
      .getSchoolsDrilldown({
        ...filters,
        district: selectedGeo.district,
        block: selectedGeo.block ?? undefined,
        riskStatus: drillRisk || undefined,
        search: drillSearch || undefined,
        page: drillPage,
        pageSize: 15,
      })
      .then((res) => {
        if (!active) return;
        setDrill(res);
      })
      .catch((err: Error) => {
        if (!active) return;
        setDrillError(err.message);
      })
      .finally(() => {
        if (active) setDrillLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedGeo, filters, drillRisk, drillSearch, drillPage]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setOrder(col === 'gapToOnTrackPp' ? 'desc' : 'asc');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700">
            Overall Program Scope · Geography Comparison
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            District & Block Performance
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Identify high-performing and follow-up priority geographies for {fmtMonth(filters.month)}. Click any row to inspect schools.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-xs">
            {(['district', 'block'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  level === lvl
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl === 'district' ? 'Districts' : 'Blocks'}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-xs">
            <span>Min schools:</span>
            <select
              value={minSchools}
              onChange={(e) => setMinSchools(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none"
            >
              {[1, 3, 5, 10, 20].map((n) => (
                <option key={n} value={n}>
                  n ≥ {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <FilterBar
        meta={meta}
        filters={filters}
        onChange={onChangeFilters}
        onReset={onResetFilters}
        showBlock={level === 'block'}
      />

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading || !data ? (
        <LoadingGrid cards={2} />
      ) : data.rows.length === 0 ? (
        <EmptyPanel
          title="No geographies match the current filters"
          description={`Try lowering "Min schools" (currently n ≥ ${minSchools}) or clearing the district filter.`}
        />
      ) : (
        <>
          {/* Small sample notice */}
          {data.rows.some((r) => r.isSmallSample) && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Small-sample note: geographies with <strong>n ≤ 3 schools</strong> are marked with an amber flag so tiny units do not distort priorities. Use the <strong>Min schools</strong> filter above to compare larger cohorts.
              </span>
            </div>
          )}

          {/* Top 5 vs Bottom 5 Charts */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">
                Top 5 Performers ({level === 'district' ? 'Districts' : 'Blocks'}) by Attendance %
              </h2>
              <p className="text-xs text-slate-500">
                Showing {data.topPerformers.length} highest-attendance geographies (n ≥ {minSchools}).
              </p>
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.topPerformers.map((r) => ({
                      label: `${r.block ?? r.district} (n=${r.schoolCount})`,
                      attendancePct: r.attendancePct ?? 0,
                      risk: r.overallRiskStatus,
                    }))}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="label" width={160} tick={{ fontSize: 11, fill: '#334155' }} />
                    <Tooltip formatter={(v: number) => fmtPct(v)} contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                    <ReferenceLine x={75} stroke="#10b981" strokeDasharray="4 4" />
                    <Bar dataKey="attendancePct" radius={[0, 5, 5, 0]}>
                      {data.topPerformers.map((r) => (
                        <Cell key={`${r.district}-${r.block ?? ''}`} fill={barColorForRisk(r.overallRiskStatus)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">
                Bottom 5 Priority Follow-Up ({level === 'district' ? 'Districts' : 'Blocks'})
              </h2>
              <p className="text-xs text-slate-500">
                Lowest-attendance geographies needing immediate review focus.
              </p>
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.bottomPerformers.map((r) => ({
                      label: `${r.block ?? r.district} (n=${r.schoolCount})`,
                      attendancePct: r.attendancePct ?? 0,
                      risk: r.overallRiskStatus,
                    }))}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis type="category" dataKey="label" width={160} tick={{ fontSize: 11, fill: '#334155' }} />
                    <Tooltip formatter={(v: number) => fmtPct(v)} contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                    <ReferenceLine x={35} stroke="#e11d48" strokeDasharray="4 4" />
                    <ReferenceLine x={60} stroke="#f59e0b" strokeDasharray="4 4" />
                    <Bar dataKey="attendancePct" radius={[0, 5, 5, 0]}>
                      {data.bottomPerformers.map((r) => (
                        <Cell key={`${r.district}-${r.block ?? ''}`} fill={barColorForRisk(r.overallRiskStatus)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sortable Performance Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <div className="text-sm font-semibold text-slate-900">
                Showing {data.rows.length} of {data.totalGeographiesBeforeMinFilter}{' '}
                {level === 'district' ? 'districts' : 'blocks'}
              </div>
              <div className="text-xs text-slate-500">
                Click any row to open school-level drill-down
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 font-semibold">
                      {level === 'district' ? 'District' : 'Block / District'}
                    </th>
                    <th
                      className="cursor-pointer py-2.5 px-3 text-right font-semibold hover:text-slate-800"
                      onClick={() => toggleSort('schoolCount')}
                    >
                      Schools (n) {sortBy === 'schoolCount' ? (order === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      className="cursor-pointer py-2.5 px-3 text-right font-semibold hover:text-slate-800"
                      onClick={() => toggleSort('participationPct')}
                    >
                      Part. % {sortBy === 'participationPct' ? (order === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      className="cursor-pointer py-2.5 px-3 text-right font-semibold hover:text-slate-800"
                      onClick={() => toggleSort('evidencePct')}
                    >
                      Evidence % {sortBy === 'evidencePct' ? (order === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th
                      className="cursor-pointer py-2.5 px-3 text-right font-semibold hover:text-slate-800"
                      onClick={() => toggleSort('attendancePct')}
                    >
                      Att. % {sortBy === 'attendancePct' ? (order === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="py-2.5 px-3 text-right font-semibold">Att. MoM</th>
                    <th
                      className="cursor-pointer py-2.5 px-3 text-right font-semibold hover:text-slate-800"
                      onClick={() => toggleSort('gapToOnTrackPp')}
                    >
                      Gap to 75% {sortBy === 'gapToOnTrackPp' ? (order === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="py-2.5 px-3 font-semibold">Grant</th>
                    <th className="py-2.5 pl-3 pr-5 text-right font-semibold">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data.rows.map((r) => (
                    <tr
                      key={`${r.district}-${r.block ?? 'ALL'}`}
                      onClick={() => {
                        setSelectedGeo(r);
                        setDrillPage(1);
                        setDrillSearch('');
                        setDrillRisk('');
                      }}
                      className="cursor-pointer transition hover:bg-teal-50/40"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2 font-semibold text-slate-800">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          <span>{r.block ?? r.district}</span>
                          {r.isSmallSample && (
                            <span
                              title="Small sample size (n ≤ 3)"
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                            >
                              small n
                            </span>
                          )}
                        </div>
                        {r.block && (
                          <div className="pl-5 text-[11px] font-normal text-slate-500">
                            {r.district}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-slate-700">
                        {fmtNum(r.schoolCount)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700">
                        {fmtPct(r.participationPct, 1)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700">
                        {fmtPct(r.evidencePct, 1)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-900">
                        {fmtPct(r.attendancePct, 1)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={
                            r.attendanceMoMPp === null
                              ? 'text-slate-400'
                              : r.attendanceMoMPp > 0
                                ? 'text-emerald-700 font-medium'
                                : r.attendanceMoMPp < 0
                                  ? 'text-rose-700 font-medium'
                                  : 'text-slate-600'
                          }
                        >
                          {fmtPp(r.attendanceMoMPp)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700">
                        {r.gapToOnTrackPp !== null ? `${r.gapToOnTrackPp.toFixed(1)} pp` : 'N/A'}
                      </td>
                      <td className="py-3 px-3">
                        {r.grantId ? (
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 border border-indigo-200">
                            {r.grantId.replace('_2025', '')}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <RiskBadge status={r.overallRiskStatus} size="xs" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* School Drill-Down Modal */}
      {selectedGeo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setSelectedGeo(null)}
        >
          <div
            className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedGeo.block ?? selectedGeo.district}
                  </h2>
                  <RiskBadge status={selectedGeo.overallRiskStatus} />
                </div>
                <p className="mt-1 text-xs text-slate-600">{selectedGeo.riskReason}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGeo(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={drillSearch}
                  onChange={(e) => {
                    setDrillSearch(e.target.value);
                    setDrillPage(1);
                  }}
                  placeholder="Search school name or code..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
              <select
                value={drillRisk}
                onChange={(e) => {
                  setDrillRisk(e.target.value as RiskStatus | '');
                  setDrillPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
              >
                <option value="">All Risk Tiers</option>
                <option value="On Track">On Track</option>
                <option value="Behind">Behind</option>
                <option value="At Risk">At Risk</option>
                <option value="Critical">Critical</option>
              </select>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {drillError ? (
                <ErrorPanel message={drillError} />
              ) : drillLoading || !drill ? (
                <div className="py-12 text-center text-sm text-slate-500">Loading schools...</div>
              ) : drill.rows.length === 0 ? (
                <EmptyPanel
                  title="No matching schools"
                  description="Adjust your search or risk tier filter."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">School</th>
                        <th className="py-2 px-2 text-center font-semibold">PBL</th>
                        <th className="py-2 px-2 text-center font-semibold">Evid.</th>
                        <th className="py-2 px-2 text-right font-semibold">Att. %</th>
                        <th className="py-2 px-2 font-semibold">DQ Flags</th>
                        <th className="py-2 pl-2 text-right font-semibold">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {drill.rows.map((s) => (
                        <tr key={s.schoolCode} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-slate-800">{s.schoolName}</div>
                            <div className="text-[11px] text-slate-500">
                              {s.schoolCode} · {s.subjectTaught} · {s.classesConducted}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {s.conducted ? 'Yes' : 'No'}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {s.evidenceSubmitted ? 'Yes' : 'No'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-semibold text-slate-900">
                            {fmtPct(s.attendancePct, 1)}
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex flex-wrap gap-1">
                              {s.flagClassesMismatch && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                                  class mismatch
                                </span>
                              )}
                              {s.flagSubjectMismatch && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                                  subj mismatch
                                </span>
                              )}
                              {s.flagZeroEnrollmentGrade && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                  0-enr grade
                                </span>
                              )}
                              {!s.flagClassesMismatch &&
                                !s.flagSubjectMismatch &&
                                !s.flagZeroEnrollmentGrade && (
                                  <span className="text-slate-300">—</span>
                                )}
                            </div>
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <RiskBadge status={s.riskStatus} size="xs" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {drill && drill.totalRows > drill.pageSize && (
              <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3 text-xs text-slate-600">
                <span>
                  Page {drill.page} of {Math.ceil(drill.totalRows / drill.pageSize)} ({fmtNum(drill.totalRows)} schools)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={drill.page <= 1}
                    onClick={() => setDrillPage((p) => p - 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={drill.page >= Math.ceil(drill.totalRows / drill.pageSize)}
                    onClick={() => setDrillPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
