import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  EvidenceResponse,
  GrantFinanceResponse,
  GrantPerformanceRow,
  GrantSummary,
} from '../types';
import { KpiCard } from '../components/KpiCard';
import { PacingBadge, RiskBadge } from '../components/RiskBadge';
import { EmptyPanel, ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtMonth, fmtNum, fmtPct, fmtPp } from '../utils/format';

function buildDeterministicGrantNarrative(
  perf: GrantPerformanceRow,
  fin: GrantFinanceResponse,
  ev: EvidenceResponse
): string {
  const mediaRefs =
    ev.items.length > 0
      ? ev.items
          .map(
            (i) =>
              `- [${i.recordId}] ${i.title} (${i.recordType}, scope: ${i.district}) — ${i.fileName} (synthetic asset)`
          )
          .join('\n')
      : '- No indexed evidence or media assets are recorded for this grant and reporting month.';

  const momParts =
    perf.mom.previousMonth !== null
      ? `Month-over-month vs. ${fmtMonth(perf.mom.previousMonth)}: PBL completion ${fmtPp(perf.mom.completionPp)}, evidence submission ${fmtPp(perf.mom.evidencePp)}, attendance ${fmtPp(perf.mom.attendancePp)}.`
      : `Baseline reporting month (${fmtMonth(perf.reportingMonth)}); month-over-month deltas are N/A.`;

  const driftNote =
    fin.totals.unitDriftLineCount > 0 || fin.totals.rateRoundingDriftLineCount > 0
      ? `Audit note: ${fin.totals.unitDriftLineCount} budget line(s) show ±1 unit drift vs. cumulative sum of monthly units, and ${fin.totals.rateRoundingDriftLineCount} line(s) show >0.05 pp rounding difference vs. recomputed rate. Reported CSV values are preserved.`
      : 'No unit or rounding drift detected across budget lines.';

  const keyGap =
    perf.recomputedFromPbl.riskStatus === 'On Track'
      ? 'All core attendance metrics meet the 75% On Track threshold; sustain evidence quality and review pacing.'
      : `Primary priority is attendance (${fmtPct(perf.recomputedFromPbl.attendancePct)}, status: ${perf.recomputedFromPbl.riskStatus}), which determines overall grant risk. Target follow-up across covered districts: ${perf.coveredDistricts.join(', ')}.`;

  return `# Grant Reporting Section — ${perf.grantName} (${perf.grantId})
**Donor:** ${perf.donor} | **Reporting Month:** ${fmtMonth(perf.reportingMonth)} | **Due Date:** ${perf.reportDueDate} | **Status:** ${perf.reportStatus}
**Generation Mode:** Deterministic Rule-Based Summary (No LLM) · Synthetic Assessment Data

## 1. Program Outcomes (Reconciled With Primary PBL Data: ${perf.reconciled ? 'Verified' : 'Mismatch'})
In ${fmtMonth(perf.reportingMonth)}, ${perf.grantName} covered ${fmtNum(perf.recomputedFromPbl.sampledSchoolRecords)} schools across ${perf.coveredDistricts.join(', ')}. [KPI]
- **PBL Completion:** ${fmtNum(perf.recomputedFromPbl.schoolsCompletedPbl)} / ${fmtNum(perf.recomputedFromPbl.sampledSchoolRecords)} schools (${fmtPct(perf.recomputedFromPbl.pblCompletionPct)}, **${perf.indicatorRisks.completion}**). [KPI]
- **Evidence Submission (all schools):** ${fmtNum(perf.recomputedFromPbl.schoolsWithEvidence)} / ${fmtNum(perf.recomputedFromPbl.sampledSchoolRecords)} schools (${fmtPct(perf.recomputedFromPbl.evidenceSubmissionPct)}, **${perf.indicatorRisks.evidence}**; ${fmtPct(perf.recomputedFromPbl.evidenceOfParticipatingPct)} of participating schools). [KPI]
- **Weighted PBL Attendance (2× denominator):** ${fmtNum(perf.recomputedFromPbl.totalAttendance)} / ${fmtNum(perf.recomputedFromPbl.attendanceDenominator)} (${fmtPct(perf.recomputedFromPbl.attendancePct)}, **${perf.indicatorRisks.attendance}**). [KPI]
- ${momParts}

## 2. Financial Utilization & Pacing (Weighted Total)
- **Approved Budget Units:** ${fmtNum(fin.totals.approvedBudgetUnits)} | **Cumulative Utilized (Reported):** ${fmtNum(fin.totals.reportedCumulativeUtilizedUnits)} | **Remaining:** ${fmtNum(fin.totals.remainingUnits)}. [FIN]
- **Weighted Cumulative Utilization:** ${fmtPct(fin.totals.weightedUtilizationPct)} (Month ${fin.pacing.monthIndex} of ${fin.pacing.totalMonths} linear benchmark: ${fmtPct(fin.pacing.expectedBenchmarkPct, 1)}; variance: ${fmtPp(fin.pacing.variancePp)}; pacing: **${fin.pacing.pacingStatus}**). [FIN]
- ${driftNote} [FIN]

## 3. Milestones & Risk Assessment
- **Milestones:** ${perf.milestoneSummary} [MILESTONE]
- **Overall Risk Status:** **${perf.recomputedFromPbl.riskStatus}** — ${keyGap} [KPI]

## 4. Linked Synthetic Evidence & Media Assets (${ev.count})
${mediaRefs}

> *Disclaimer: All metrics, grant labels, budget units, writeups, and media assets in this section are synthetic and for assessment purposes only.*`;
}

export function GrantReportingPage({
  months,
  onNavigateEvidence,
}: {
  months: string[];
  onNavigateEvidence: (grantId: string, month: string) => void;
}) {
  const [grants, setGrants] = useState<GrantSummary[]>([]);
  const [selectedGrantId, setSelectedGrantId] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('2025-09');

  const [perf, setPerf] = useState<GrantPerformanceRow | null>(null);
  const [fin, setFin] = useState<GrantFinanceResponse | null>(null);
  const [ev, setEv] = useState<EvidenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [copied, setCopied] = useState(false);

  // Load grant list
  useEffect(() => {
    let active = true;
    api
      .getGrants()
      .then((res) => {
        if (!active) return;
        setGrants(res.grants);
        if (res.grants.length > 0 && !selectedGrantId) {
          setSelectedGrantId(res.grants[0].grantId);
        }
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load selected grant-month facts
  useEffect(() => {
    if (!selectedGrantId) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getGrantPerformance(selectedGrantId, selectedMonth),
      api.getGrantFinance(selectedGrantId, selectedMonth),
      api.getGrantEvidence(selectedGrantId, selectedMonth),
    ])
      .then(([pRes, fRes, eRes]) => {
        if (!active) return;
        setPerf(pRes.records[0] ?? null);
        setFin(fRes.records[0] ?? null);
        setEv(eRes);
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
  }, [selectedGrantId, selectedMonth, reloadTick]);

  const draftMarkdown = useMemo(() => {
    if (!perf || !fin || !ev) return '';
    return buildDeterministicGrantNarrative(perf, fin, ev);
  }, [perf, fin, ev]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    if (!perf || !draftMarkdown) return;
    const blob = new Blob([draftMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${perf.grantId}_${perf.reportingMonth}_report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const financeChartData =
    fin?.lines.map((l) => ({
      name: l.budgetLine.length > 18 ? `${l.budgetLine.slice(0, 17)}…` : l.budgetLine,
      fullName: l.budgetLine,
      Approved: l.approvedBudgetUnits,
      Utilized: l.reportedCumulativeUtilizedUnits,
    })) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
            Grant Reporting Scope · 12 Covered Districts (Separate from Overall 38)
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Grant Performance & Finance
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Reconciled grant outcomes, weighted budget utilization, pacing benchmarks, and deterministic report assembly.
          </p>
        </div>

        {/* Selectors */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            value={selectedGrantId}
            onChange={(e) => setSelectedGrantId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs focus:border-indigo-500 focus:outline-none"
          >
            {grants.map((g) => (
              <option key={g.grantId} value={g.grantId}>
                {g.grantName} ({g.donor})
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs focus:border-indigo-500 focus:outline-none"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {fmtMonth(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* All 3 Grants Strip */}
      {grants.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {grants.map((g) => {
            const active = g.grantId === selectedGrantId;
            return (
              <button
                key={g.grantId}
                type="button"
                onClick={() => setSelectedGrantId(g.grantId)}
                className={`rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-500/15'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-indigo-700">{g.donor}</div>
                    <div className="text-sm font-bold text-slate-900">{g.grantName}</div>
                  </div>
                  <RiskBadge status={g.latestRiskStatus} size="xs" />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                  <span>{fmtNum(g.schoolCount)} schools · {g.coveredDistricts.length} districts</span>
                  <span>Sep Util: <strong>{fmtPct(g.latestUtilizationPct, 1)}</strong></span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading ? (
        <LoadingGrid cards={4} />
      ) : !perf || !fin || !ev ? (
        <EmptyPanel
          title="No grant record found"
          description="Select a valid grant and reporting month."
        />
      ) : (
        <>
          {/* Fact Header */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {perf.grantName} — {fmtMonth(perf.reportingMonth)}
                  </h2>
                  <RiskBadge status={perf.recomputedFromPbl.riskStatus} />
                  {perf.reconciled && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Reconciled w/ PBL CSVs
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  <strong>Covered Districts:</strong> {perf.coveredDistricts.join(', ')} ·{' '}
                  <strong>Period End:</strong> {perf.periodEndDate} ·{' '}
                  <strong>Report Due:</strong> {perf.reportDueDate} ·{' '}
                  <strong>Status:</strong> {perf.reportStatus}
                </p>
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 border border-slate-100">
                  <strong>Milestones:</strong> {perf.milestoneSummary}
                </p>
              </div>
            </div>

            {perf.sourceDraftTextWarning && (
              <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <strong>Data-Quality Warning (Static CSV Draft Text):</strong>{' '}
                  {perf.sourceDraftTextWarning}
                </div>
              </div>
            )}
          </div>

          {/* Grant Outcomes KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Sampled Schools"
              value={fmtNum(perf.recomputedFromPbl.sampledSchoolRecords)}
              subtext={`${perf.coveredDistricts.length} covered districts (no overlap)`}
            />
            <KpiCard
              label="PBL Completion %"
              value={fmtPct(perf.recomputedFromPbl.pblCompletionPct)}
              subtext={`${fmtNum(perf.recomputedFromPbl.schoolsCompletedPbl)} schools completed`}
              riskStatus={perf.indicatorRisks.completion}
              momPp={perf.mom.completionPp}
            />
            <KpiCard
              label="Evidence Submission %"
              value={fmtPct(perf.recomputedFromPbl.evidenceSubmissionPct)}
              subtext={`${fmtNum(perf.recomputedFromPbl.schoolsWithEvidence)} schools · ${fmtPct(perf.recomputedFromPbl.evidenceOfParticipatingPct)} of participating`}
              riskStatus={perf.indicatorRisks.evidence}
              momPp={perf.mom.evidencePp}
            />
            <KpiCard
              label="Attendance Rate (2×)"
              value={fmtPct(perf.recomputedFromPbl.attendancePct)}
              subtext={`${fmtNum(perf.recomputedFromPbl.totalAttendance)} / ${fmtNum(perf.recomputedFromPbl.attendanceDenominator)}`}
              riskStatus={perf.indicatorRisks.attendance}
              momPp={perf.mom.attendancePp}
            />
          </div>

          {/* Grant Finance Section */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Budget Utilization & Pacing ({fin.periodStart} to {fin.periodEnd})
                </h2>
                <p className="text-xs text-slate-500">
                  Weighted total = SUM(cumulative utilized) / SUM(approved budget). Pacing uses linear time-elapsed benchmark (NOT 75/60/35 risk thresholds).
                </p>
              </div>
              <PacingBadge status={fin.pacing.pacingStatus} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">Approved Budget</div>
                <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {fmtNum(fin.totals.approvedBudgetUnits)} <span className="text-xs font-normal text-slate-500">units</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">Cumulative Utilized</div>
                <div className="mt-1 text-xl font-bold text-indigo-700 tabular-nums">
                  {fmtNum(fin.totals.reportedCumulativeUtilizedUnits)} <span className="text-xs font-normal text-slate-500">units</span>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  This month: {fmtNum(fin.totals.monthlyUtilizedUnits)} units
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">Remaining Budget</div>
                <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {fmtNum(fin.totals.remainingUnits)} <span className="text-xs font-normal text-slate-500">units</span>
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <div className="text-[11px] font-medium uppercase text-slate-500">Weighted Utilization</div>
                <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {fmtPct(fin.totals.weightedUtilizationPct)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Unweighted avg line: {fmtPct(fin.totals.unweightedAvgLinePct)}
                </div>
              </div>
            </div>

            {/* Linear Pacing Bar */}
            <div className="mt-4 rounded-lg border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700">{fin.pacing.note}</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  Benchmark: {fmtPct(fin.pacing.expectedBenchmarkPct, 1)}
                </span>
              </div>
              <div className="relative mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${Math.min(100, fin.totals.weightedUtilizationPct ?? 0)}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-800"
                  style={{ left: `${Math.min(100, fin.pacing.expectedBenchmarkPct)}%` }}
                  title={`Linear pacing benchmark: ${fin.pacing.expectedBenchmarkPct}%`}
                />
              </div>
            </div>

            {/* Chart + Table */}
            <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-5">
              <div className="xl:col-span-2">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Approved vs. Cumulative Utilized
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={financeChartData} margin={{ top: 5, right: 10, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} angle={-18} textAnchor="end" interval={0} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip contentStyle={{ borderRadius: '10px', fontSize: '12px' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Approved" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Utilized" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xl:col-span-3 overflow-x-auto">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Budget-Line Audit (Reported vs. Recomputed)
                </h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Budget Line</th>
                      <th className="py-2 px-2 text-right font-semibold">Approved</th>
                      <th className="py-2 px-2 text-right font-semibold">Mo.</th>
                      <th className="py-2 px-2 text-right font-semibold">Cum. (Rep/Calc)</th>
                      <th className="py-2 px-2 text-right font-semibold">Util % (Rep/Calc)</th>
                      <th className="py-2 px-2 font-semibold">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {fin.lines.map((l) => (
                      <tr key={l.budgetLine} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-800">
                          {l.budgetLine}
                          <div className="text-[10px] font-normal text-slate-400">{l.financeNote}</div>
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-700">{l.approvedBudgetUnits}</td>
                        <td className="py-2.5 px-2 text-right text-slate-700">{l.monthlyUtilizedUnits}</td>
                        <td className="py-2.5 px-2 text-right font-medium text-slate-900">
                          {l.reportedCumulativeUtilizedUnits}
                          {l.hasUnitDrift && (
                            <span className="ml-1 text-[10px] text-amber-700">
                              ({l.recomputedCumulativeUtilizedUnits})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-700">
                          {fmtPct(l.reportedCumulativeUtilizationPct, 2)}
                          {l.hasRateRoundingDrift && (
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({fmtPct(l.recomputedCumulativeUtilizationPct, 2)})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex flex-wrap gap-1">
                            {l.hasUnitDrift && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                ±{Math.abs(l.cumulativeUnitDiff)} unit
                              </span>
                            )}
                            {l.hasRateRoundingDrift && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                {fmtPp(l.rateRoundingDiffPp)}
                              </span>
                            )}
                            {!l.hasUnitDrift && !l.hasRateRoundingDrift && (
                              <span className="text-[10px] text-emerald-600">Exact</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Linked Evidence Preview + Deterministic Report Builder */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Linked Evidence Assets ({ev.count})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateEvidence(perf.grantId, perf.reportingMonth)}
                  className="text-xs font-medium text-indigo-700 hover:underline"
                >
                  Open gallery →
                </button>
              </div>
              {ev.count === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  <ImageIcon className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                  {ev.emptyMonthMessage}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {ev.items.map((item) => (
                    <div
                      key={item.recordId}
                      className="flex gap-3 rounded-lg border border-slate-200 p-2.5"
                    >
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          className="h-16 w-20 shrink-0 rounded-md object-cover border border-slate-200"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {item.title}
                          </span>
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-amber-800 border border-amber-200">
                            Synthetic
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {item.recordId} · {item.district}
                        </div>
                        <div className="mt-1 line-clamp-2 text-[11px] text-slate-600">
                          {item.summaryOrCaption}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      Rule-Based Grant Report Section
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      AI Disabled · Deterministic
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Assembled purely from verified API facts above—zero LLM calls, zero hallucinated claims.
                  </p>
                </div>

                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <>
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium">
                <span className="inline-flex items-center gap-1 rounded bg-teal-50 px-2 py-0.5 text-teal-800 border border-teal-200">
                  <CheckCircle2 className="h-3 w-3" /> [KPI] Reconciled PBL
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-indigo-800 border border-indigo-200">
                  <CheckCircle2 className="h-3 w-3" /> [FIN] Weighted Budget
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-slate-700 border border-slate-200">
                  <CheckCircle2 className="h-3 w-3" /> [MILESTONE] CSV Status
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-amber-800 border border-amber-200">
                  <CheckCircle2 className="h-3 w-3" /> [MEDIA] {ev.count} Indexed Asset(s)
                </span>
              </div>

              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-[11px] leading-relaxed text-slate-800">
                {draftMarkdown}
              </pre>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
