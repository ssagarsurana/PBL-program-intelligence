import type { RiskStatus } from './types.js';

/**
 * Exact deterministic risk classification thresholds required by the assignment.
 *
 * - 75% or above: On Track
 * - 60% to below 75%: Behind
 * - 35% to below 60%: At Risk
 * - Below 35%: Critical
 */
export const RISK_THRESHOLDS = {
  onTrackMinPct: 75,
  behindMinPct: 60,
  atRiskMinPct: 35,
} as const;

export function classifyRiskPct(pct: number | null): RiskStatus | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  if (pct >= RISK_THRESHOLDS.onTrackMinPct) return 'On Track';
  if (pct >= RISK_THRESHOLDS.behindMinPct) return 'Behind';
  if (pct >= RISK_THRESHOLDS.atRiskMinPct) return 'At Risk';
  return 'Critical';
}

/**
 * Exact integer-safe risk classification using numerator and denominator
 * (avoids IEEE-754 boundary rounding errors such as 0.7499999999999999 vs 0.75).
 */
export function classifyRiskRatio(
  numerator: number,
  denominator: number
): RiskStatus | null {
  if (denominator <= 0 || !Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return null;
  }
  const scaled = numerator * 100;
  if (scaled >= RISK_THRESHOLDS.onTrackMinPct * denominator) return 'On Track';
  if (scaled >= RISK_THRESHOLDS.behindMinPct * denominator) return 'Behind';
  if (scaled >= RISK_THRESHOLDS.atRiskMinPct * denominator) return 'At Risk';
  return 'Critical';
}

export function gapToOnTrackPp(pct: number | null): number | null {
  if (pct === null || !Number.isFinite(pct)) return null;
  const gap = RISK_THRESHOLDS.onTrackMinPct - pct;
  return gap <= 0 ? 0 : Math.round(gap * 100) / 100;
}

export function buildRiskDriverExplanation(indicators: {
  participationPct: number | null;
  evidencePct: number | null;
  attendancePct: number | null;
  overallRisk: RiskStatus | null;
}): string {
  const { participationPct, evidencePct, attendancePct, overallRisk } = indicators;
  if (overallRisk === null) {
    return 'Insufficient enrollment or school records to classify risk.';
  }

  const parts: string[] = [];
  if (attendancePct !== null) {
    const r = classifyRiskPct(attendancePct);
    parts.push(`attendance is ${attendancePct.toFixed(1)}% (${r})`);
  }
  if (evidencePct !== null) {
    const r = classifyRiskPct(evidencePct);
    parts.push(`evidence submission is ${evidencePct.toFixed(1)}% (${r})`);
  }
  if (participationPct !== null) {
    const r = classifyRiskPct(participationPct);
    parts.push(`participation is ${participationPct.toFixed(1)}% (${r})`);
  }

  if (overallRisk === 'On Track') {
    const lagging = [
      evidencePct !== null && evidencePct < 75 ? `evidence (${evidencePct.toFixed(1)}%)` : null,
      participationPct !== null && participationPct < 75 ? `participation (${participationPct.toFixed(1)}%)` : null,
    ].filter(Boolean);
    if (lagging.length > 0) {
      return `Overall On Track based on attendance (${attendancePct?.toFixed(1)}%); monitor ${lagging.join(' and ')} to reach 75% across all indicators.`;
    }
    return `On Track across indicators: ${parts.join(', ')}.`;
  }

  const gap = gapToOnTrackPp(attendancePct);
  const gapText = gap !== null ? ` — ${gap.toFixed(1)} pp below the 75% On Track threshold` : '';
  return `Overall ${overallRisk} driven by attendance${gapText}. Breakdown: ${parts.join(', ')}.`;
}
