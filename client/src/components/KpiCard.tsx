import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { RiskStatus } from '../types';
import { RiskBadge } from './RiskBadge';
import { fmtPp } from '../utils/format';

export function KpiCard({
  label,
  value,
  subtext,
  riskStatus,
  momPp,
  momCountText,
  formulaHint,
}: {
  label: string;
  value: string;
  subtext?: string;
  riskStatus?: RiskStatus | null;
  momPp?: number | null;
  momCountText?: string | null;
  formulaHint?: string;
}) {
  const showMom = momPp !== undefined;
  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300">
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </span>
          {riskStatus !== undefined && <RiskBadge status={riskStatus} size="xs" />}
        </div>
        <div className="mt-2.5 flex items-baseline gap-2.5">
          <span className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {value}
          </span>
        </div>
        {subtext && (
          <p className="mt-1 text-xs text-slate-600 tabular-nums">{subtext}</p>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        {showMom ? (
          momPp === null ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Minus className="h-3 w-3" />
              MoM: N/A (baseline month)
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                momPp > 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : momPp < 0
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {momPp > 0 ? (
                <ArrowUpRight className="h-3 w-3" />
              ) : momPp < 0 ? (
                <ArrowDownRight className="h-3 w-3" />
              ) : (
                <Minus className="h-3 w-3" />
              )}
              {fmtPp(momPp)} MoM
            </span>
          )
        ) : momCountText ? (
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            {momCountText}
          </span>
        ) : (
          <span />
        )}

        {formulaHint && (
          <span className="text-[11px] text-slate-400 tabular-nums">{formulaHint}</span>
        )}
      </div>
    </div>
  );
}
