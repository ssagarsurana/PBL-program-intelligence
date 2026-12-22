import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import type {
  DashboardFilters,
  DashboardOverviewResponse,
  FilterMetadataResponse,
  TrendsResponse,
} from '../types';
import { FilterBar } from '../components/FilterBar';
import { KpiCard } from '../components/KpiCard';
import { RiskBadge } from '../components/RiskBadge';
import { EmptyPanel, ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtMonth, fmtMonthShort, fmtNum, fmtPct, fmtPp } from '../utils/format';

export function OverviewPage({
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
  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [trends, setTrends] = useState<TrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getDashboardOverview(filters),
      api.getDashboardTrends({
        district: filters.district,
        block: filters.block,
        grade: filters.grade,
        subjectTaught: filters.subjectTaught,
        sessionSubject: filters.sessionSubject,
      }),
    ])
      .then(([ov, tr]) => {
        if (!active) return;
        setOverview(ov);
        setTrends(tr);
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
  }, [filters, reloadTick]);

  const trendData =
    trends?.months.map((m) => ({
      name: fmtMonthShort(m.month),
      participation: m.participationPct,
      evidence: m.evidencePct,
      attendance: m.attendancePct,
      onTrack: m.riskDistribution.onTrack,
      behind: m.riskDistribution.behind,
      atRisk: m.riskDistribution.atRisk,
      critical: m.riskDistribution.critical,
    })) ?? [];

  const riskChartData = overview
    ? [
        { name: 'On Track (≥75%)', count: overview.kpis.riskDistribution.onTrack, fill: '#10b981' },
        { name: 'Behind (60–74.9%)', count: overview.kpis.riskDistribution.behind, fill: '#f59e0b' },
        { name: 'At Risk (35–59.9%)', count: overview.kpis.riskDistribution.atRisk, fill: '#f97316' },
        { name: 'Critical (<35%)', count: overview.kpis.riskDistribution.critical, fill: '#e11d48' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-700 border border-teal-200">
            Overall Program Scope · {filters.district ? filters.district : 'All 38 Districts'}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Monthly PBL implementation intelligence for {fmtMonth(filters.month)} (kept separate from grant-level reporting).
          </p>
        </div>
      </div>

      <FilterBar
        meta={meta}
        filters={filters}
        onChange={onChangeFilters}
        onReset={onResetFilters}
      />

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading || !overview ? (
        <LoadingGrid cards={4} />
      ) : overview.kpis.totalSchools === 0 ? (
        <EmptyPanel
          title="No school records match the selected filters"
          description="Try broadening your district, block, or survey subject filters to view implementation metrics."
        />
      ) : (
        <>
          {/* Primary KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total Schools & Participation"
              value={fmtNum(overview.kpis.participatingSchools)}
              subtext={`of ${fmtNum(overview.kpis.totalSchools)} total schools conducted PBL`}
              momCountText={
                overview.kpis.participatingSchoolsMoM.delta !== null
                  ? `${overview.kpis.participatingSchoolsMoM.delta >= 0 ? '+' : ''}${fmtNum(overview.kpis.participatingSchoolsMoM.delta)} schools MoM`
                  : 'MoM: N/A (baseline month)'
              }
            />
            <KpiCard
              label="School Participation %"
              value={fmtPct(overview.kpis.participationRate.valuePct)}
              subtext="Schools where PBL conducted = Yes"
              riskStatus={overview.kpis.participationRate.riskStatus}
              momPp={overview.kpis.participationRate.mom.deltaPp}
              formulaHint="conducted / total"
            />
            <KpiCard
              label="Evidence Submission %"
              value={fmtPct(overview.kpis.evidenceSubmissionRate.valuePct)}
              subtext={`${fmtNum(overview.kpis.evidenceSchools)} schools · ${fmtPct(overview.kpis.evidenceOfParticipatingPct)} of participating`}
              riskStatus={overview.kpis.evidenceSubmissionRate.riskStatus}
              momPp={overview.kpis.evidenceSubmissionRate.mom.deltaPp}
              formulaHint="evidence / total"
            />
            <KpiCard
              label="Weighted Attendance %"
              value={fmtPct(overview.kpis.attendanceRate.valuePct)}
              subtext={`${fmtNum(overview.kpis.totalAttendance)} / ${fmtNum(overview.kpis.attendanceDenominator)} (${overview.kpis.sessionsPerGrade}× ${fmtNum(overview.kpis.totalEnrollment)})`}
              riskStatus={overview.kpis.attendanceRate.riskStatus}
              momPp={overview.kpis.attendanceRate.mom.deltaPp}
              formulaHint={`${overview.kpis.sessionsPerGrade}× denom`}
            />
          </div>

          {/* Deterministic Risk Driver Banner */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-700">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Deterministic Risk Classification
                  </span>
                  <RiskBadge status={overview.kpis.overallRiskStatus} size="xs" />
                </div>
                <p className="mt-1 text-sm text-slate-700">{overview.kpis.riskDriver}</p>
              </div>
            </div>
            <div className="shrink-0 rounded-lg bg-slate-50 px-3 py-2 text-right border border-slate-100">
              <div className="text-[11px] font-medium text-slate-500">Total Enrollment</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">
                {fmtNum(overview.kpis.totalEnrollment)}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {fmtNum(overview.kpis.totalAttendance)} attended
                {overview.kpis.totalAttendanceMoM.delta !== null
                  ? ` (${overview.kpis.totalAttendanceMoM.delta >= 0 ? '+' : ''}${fmtNum(overview.kpis.totalAttendanceMoM.delta)})`
                  : ''}
              </div>
            </div>
          </div>

          {/* Charts Row: Monthly Trends + Risk Distribution */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Monthly Implementation Trends (Jul–Sep 2025)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Dashed lines mark exact risk thresholds: 75% On Track, 60% Behind, 35% At Risk.
                  </p>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {overview.kpis.sessionsPerGrade}× attendance denominator
                </span>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v) => `${v}%`}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                    />
                    <Tooltip
                      formatter={(val: number) => fmtPct(val)}
                      contentStyle={{
                        borderRadius: '10px',
                        borderColor: '#cbd5e1',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <ReferenceLine y={75} stroke="#10b981" strokeDasharray="4 4" label={{ value: '75%', position: 'right', fill: '#059669', fontSize: 10 }} />
                    <ReferenceLine y={60} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: '60%', position: 'right', fill: '#d97706', fontSize: 10 }} />
                    <ReferenceLine y={35} stroke="#e11d48" strokeDasharray="4 4" label={{ value: '35%', position: 'right', fill: '#be123c', fontSize: 10 }} />
                    <Line
                      type="monotone"
                      dataKey="participation"
                      name="Participation %"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="evidence"
                      name="Evidence %"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="attendance"
                      name="Attendance %"
                      stroke="#7c3aed"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {trends && (
                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
                  {trends.months.map((m) => (
                    <div key={m.month} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div className="flex items-center justify-between font-medium text-slate-700">
                        <span>{fmtMonthShort(m.month)}</span>
                        <RiskBadge status={m.overallRiskStatus} size="xs" />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>Att: {fmtPct(m.attendancePct, 1)}</span>
                        <span>MoM: {fmtPp(m.attendanceMoMPp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">
                School Risk Distribution
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Schools classified by attendance rate in {fmtMonthShort(filters.month)}.
              </p>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={riskChartData}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={118}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip
                      formatter={(v: number) => `${fmtNum(v)} schools`}
                      contentStyle={{ borderRadius: '10px', borderColor: '#cbd5e1', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                      {riskChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {overview.kpis.riskDistribution.unclassified > 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  Unclassified (zero enrollment): {overview.kpis.riskDistribution.unclassified}
                </p>
              )}
            </div>
          </div>

          {/* Grade & Session Breakdown */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">
                Grade & Session Attendance Rates ({fmtMonthShort(filters.month)})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Science & Math sessions individually use 1× enrollment; combined uses 2× enrollment.
              </p>
              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={overview.gradeBreakdown.map((g) => ({
                      grade: `Class ${g.grade}`,
                      Science: g.scienceRatePct,
                      Math: g.mathRatePct,
                      Combined: g.combinedRatePct,
                    }))}
                    margin={{ top: 5, right: 15, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="grade" tick={{ fontSize: 12, fill: '#334155' }} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(v: number) => fmtPct(v)} contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <ReferenceLine y={75} stroke="#10b981" strokeDasharray="4 4" />
                    <Bar dataKey="Science" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Math" fill="#2563eb" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Combined" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-semibold text-slate-900">
                Grade-Level Attendance Table
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Grade</th>
                      <th className="py-2 px-3 text-right font-semibold">Enrollment</th>
                      <th className="py-2 px-3 text-right font-semibold">Science (1×)</th>
                      <th className="py-2 px-3 text-right font-semibold">Math (1×)</th>
                      <th className="py-2 px-3 text-right font-semibold">Combined (2×)</th>
                      <th className="py-2 pl-3 text-right font-semibold">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {overview.gradeBreakdown.map((g) => (
                      <tr key={g.grade} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 font-semibold text-slate-800">Class {g.grade}</td>
                        <td className="py-3 px-3 text-right text-slate-700">{fmtNum(g.enrollment)}</td>
                        <td className="py-3 px-3 text-right text-slate-700">{fmtPct(g.scienceRatePct)}</td>
                        <td className="py-3 px-3 text-right text-slate-700">{fmtPct(g.mathRatePct)}</td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-900">{fmtPct(g.combinedRatePct)}</td>
                        <td className="py-3 pl-3 text-right">
                          <RiskBadge status={g.riskStatus} size="xs" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-[11px] text-sky-900">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                  <ul className="space-y-1">
                    <li>{overview.formulaNotes.attendanceDenominatorRule}</li>
                    <li>{overview.formulaNotes.evidenceDenominatorRule}</li>
                    <li>{overview.formulaNotes.subjectFilterNote}</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
