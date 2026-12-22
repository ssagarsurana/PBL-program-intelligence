import type { PacingStatus, RiskStatus } from '../types';

const RISK_STYLES: Record<RiskStatus, string> = {
  'On Track': 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-emerald-600/10',
  Behind: 'bg-amber-50 text-amber-800 border-amber-200 ring-amber-600/10',
  'At Risk': 'bg-orange-50 text-orange-800 border-orange-200 ring-orange-600/10',
  Critical: 'bg-rose-50 text-rose-700 border-rose-200 ring-rose-600/10',
};

const RISK_DOT: Record<RiskStatus, string> = {
  'On Track': 'bg-emerald-500',
  Behind: 'bg-amber-500',
  'At Risk': 'bg-orange-500',
  Critical: 'bg-rose-500',
};

export function RiskBadge({
  status,
  size = 'sm',
}: {
  status: RiskStatus | null | undefined;
  size?: 'xs' | 'sm';
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        N/A
      </span>
    );
  }
  const pad = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${pad} ${RISK_STYLES[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${RISK_DOT[status]}`} />
      {status}
    </span>
  );
}

const PACING_STYLES: Record<PacingStatus, string> = {
  'Ahead of pace': 'bg-sky-50 text-sky-700 border-sky-200',
  'On pace': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Slightly behind pace': 'bg-amber-50 text-amber-800 border-amber-200',
  'Under-utilized': 'bg-rose-50 text-rose-700 border-rose-200',
};

export function PacingBadge({ status }: { status: PacingStatus | null | undefined }) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        N/A
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${PACING_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
