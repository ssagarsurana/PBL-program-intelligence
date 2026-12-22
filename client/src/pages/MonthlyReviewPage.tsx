import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Download,
  Info,
  MessageSquareText,
  Printer,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  DashboardFilters,
  FilterMetadataResponse,
  MonthlyReviewSummaryResponse,
  ReviewItem,
} from '../types';
import { FilterBar } from '../components/FilterBar';
import { RiskBadge } from '../components/RiskBadge';
import { ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtMonth, fmtNum, fmtPct, fmtPp } from '../utils/format';

/**
 * Monthly Review Summary (Tier 2).
 * Shows a meeting-ready summary built by fixed rules on the server.
 * Each line can be expanded to show the exact numbers it was written from.
 */
export function MonthlyReviewPage({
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
  const [data, setData] = useState<MonthlyReviewSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [showFacts, setShowFacts] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getReviewSummary(filters)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, reloadTick]);

  const handleCopy = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    if (!data) return;
    const blob = new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly_review_${data.month}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-800">
            Program Review · Rule-based, works with AI off
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Monthly Review Summary
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            A meeting-ready summary for the selected month and filters: achievements, changes, risks,
            priority areas and discussion points.
          </p>
        </div>
        {data && (
          <div className="flex flex-wrap gap-2 no-print">
            <button
              type="button"
              onClick={() => setShowFacts((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Info className="h-3.5 w-3.5" />
              {showFacts ? 'Hide source numbers' : 'Show source numbers'}
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy text'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download .md
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-700"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        )}
      </div>

      <FilterBar
        meta={meta}
        filters={filters}
        onChange={onChangeFilters}
        onReset={onResetFilters}
      />

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading || !data ? (
        <LoadingGrid cards={3} />
      ) : (
        <>
          {/* Headline */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">{fmtMonth(data.month)}</span>
              <span>·</span>
              <span>{data.scopeLabel}</span>
              <span>·</span>
              <span>
                compared with {data.previousMonth ? fmtMonth(data.previousMonth) : 'no earlier month'}
              </span>
              <span className="ml-auto">
                <RiskBadge status={data.overallRiskStatus} />
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-800">{data.headline.text}</p>
            {showFacts && <FactList item={data.headline} />}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Section
              title="Achievements"
              icon={<Trophy className="h-4 w-4 text-emerald-600" />}
              items={data.achievements}
              showFacts={showFacts}
            />
            <Section
              title="Changes since last month"
              icon={<TrendingUp className="h-4 w-4 text-sky-600" />}
              items={data.changes}
              showFacts={showFacts}
            />
            <Section
              title="Risks and gaps"
              icon={<AlertTriangle className="h-4 w-4 text-orange-600" />}
              items={data.risks}
              showFacts={showFacts}
            />
          </div>

          {data.priorityLevel && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Priority {data.priorityLevel === 'block' ? 'blocks' : 'districts'} for follow-up
                </h2>
                <p className="text-xs text-slate-500">
                  Lowest attendance first; only {data.priorityLevel === 'block' ? 'blocks' : 'districts'} below
                  On Track with at least {data.priorityMinSchools} schools.
                </p>
              </div>
              {data.priorityGeographies.length === 0 ? (
                <div className="px-5 py-4 text-sm text-slate-600">
                  None below the On Track line for this selection.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">#</th>
                        <th className="px-4 py-2 font-medium">Name</th>
                        <th className="px-4 py-2 text-right font-medium">Schools</th>
                        <th className="px-4 py-2 text-right font-medium">Attendance</th>
                        <th className="px-4 py-2 text-right font-medium">Participation</th>
                        <th className="px-4 py-2 text-right font-medium">Evidence</th>
                        <th className="px-4 py-2 font-medium">Status</th>
                        <th className="px-4 py-2 text-right font-medium">Gap to On Track</th>
                        <th className="px-4 py-2 text-right font-medium">vs last month</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {data.priorityGeographies.map((g, i) => (
                        <tr key={`${g.district}-${g.block ?? ''}`}>
                          <td className="px-4 py-2">{i + 1}</td>
                          <td className="px-4 py-2 font-medium text-slate-900">
                            {!g.block ? g.district : g.block.startsWith(g.district) ? g.block : `${g.block} (${g.district})`}
                          </td>
                          <td className="px-4 py-2 text-right">{fmtNum(g.schoolCount)}</td>
                          <td className="px-4 py-2 text-right">{fmtPct(g.attendancePct, 1)}</td>
                          <td className="px-4 py-2 text-right">{fmtPct(g.participationPct, 1)}</td>
                          <td className="px-4 py-2 text-right">{fmtPct(g.evidencePct, 1)}</td>
                          <td className="px-4 py-2">
                            <RiskBadge status={g.riskStatus} size="xs" />
                          </td>
                          <td className="px-4 py-2 text-right">{fmtPp(g.gapToOnTrackPp)}</td>
                          <td className="px-4 py-2 text-right">{fmtPp(g.attendanceMoMPp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquareText className="h-4 w-4 text-teal-700" />
              Discussion points for the review meeting
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-800">
              {data.discussionPoints.map((d, i) => (
                <li key={i}>
                  {d.text}
                  {showFacts && <FactList item={d} />}
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600 shadow-xs">
            <h2 className="mb-2 text-sm font-semibold text-slate-900">How this summary was produced</h2>
            <ul className="list-disc space-y-1 pl-5">
              {data.methodNotes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function Section({
  title,
  icon,
  items,
  showFacts,
}: {
  title: string;
  icon: ReactNode;
  items: ReviewItem[];
  showFacts: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        {icon}
        {title}
      </h2>
      <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
        {items.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {item.text}
            {showFacts && <FactList item={item} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FactList({ item }: { item: ReviewItem }) {
  return (
    <div className="mt-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
      {item.facts.map((f, i) => (
        <div key={i} className="flex flex-wrap gap-x-1.5">
          <span className="font-medium text-slate-700">{f.label}:</span>
          <span>{f.value}</span>
          <span className="text-slate-400">({f.source})</span>
        </div>
      ))}
    </div>
  );
}
