import type {
  CountMoM,
  PacingStatus,
  RateMoM,
  SessionSubject,
} from './types.js';

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Validated attendance denominator multiplier:
 * - 'all' (combined Science + Math sessions): 2 sessions per grade => 2 * total_enrollment
 * - 'science' (Science session slice only): 1 session per grade => 1 * total_enrollment
 * - 'math' (Math session slice only): 1 session per grade => 1 * total_enrollment
 */
export function getSessionsPerGrade(sessionSubject: SessionSubject): 1 | 2 {
  return sessionSubject === 'all' ? 2 : 1;
}

export function calculateParticipationPct(
  participatingSchools: number,
  totalSchools: number
): number | null {
  if (totalSchools <= 0) return null;
  return roundTo((participatingSchools / totalSchools) * 100, 2);
}

/**
 * Primary evidence submission percentage uses total schools as denominator
 * (reconciles 9/9 with 02_Grant_Performance_and_Report_Material.csv).
 */
export function calculateEvidencePct(
  evidenceSchools: number,
  totalSchools: number
): number | null {
  if (totalSchools <= 0) return null;
  return roundTo((evidenceSchools / totalSchools) * 100, 2);
}

/**
 * Secondary contextual metric: evidence submission share among participating schools only.
 */
export function calculateEvidenceOfParticipatingPct(
  evidenceSchools: number,
  participatingSchools: number
): number | null {
  if (participatingSchools <= 0) return null;
  return roundTo((evidenceSchools / participatingSchools) * 100, 2);
}

export function calculateAttendanceDenominator(
  totalEnrollment: number,
  sessionSubject: SessionSubject = 'all'
): number {
  if (totalEnrollment <= 0) return 0;
  return totalEnrollment * getSessionsPerGrade(sessionSubject);
}

/**
 * Weighted attendance rate percentage:
 * totalAttendance / (sessionsPerGrade * totalEnrollment) * 100
 * Safely returns null when enrollment is 0 (no NaN / Infinity).
 */
export function calculateAttendancePct(
  totalAttendance: number,
  totalEnrollment: number,
  sessionSubject: SessionSubject = 'all'
): number | null {
  const denom = calculateAttendanceDenominator(totalEnrollment, sessionSubject);
  if (denom <= 0) return null;
  return roundTo((totalAttendance / denom) * 100, 2);
}

/**
 * Unrounded ratio helper used for exact boundary risk comparisons & reconciliation.
 */
export function calculateAttendanceRatio(
  totalAttendance: number,
  totalEnrollment: number,
  sessionSubject: SessionSubject = 'all'
): number | null {
  const denom = calculateAttendanceDenominator(totalEnrollment, sessionSubject);
  if (denom <= 0) return null;
  return totalAttendance / denom;
}

export function calculateRateMoM(
  currentPct: number | null,
  previousPct: number | null
): RateMoM {
  if (currentPct === null || previousPct === null) {
    return { previousPct, deltaPp: null, direction: null };
  }
  const deltaPp = roundTo(currentPct - previousPct, 2);
  const direction = deltaPp > 0 ? 'up' : deltaPp < 0 ? 'down' : 'flat';
  return { previousPct, deltaPp, direction };
}

export function calculateCountMoM(
  current: number,
  previous: number | null
): CountMoM {
  if (previous === null) {
    return { previous: null, delta: null, relativePct: null, direction: null };
  }
  const delta = current - previous;
  const relativePct = previous === 0 ? null : roundTo((delta / previous) * 100, 2);
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  return { previous, delta, relativePct, direction };
}

/**
 * Weighted grant budget utilization percentage:
 * SUM(cumulative_utilized_units) / SUM(approved_budget_units) * 100
 */
export function calculateWeightedUtilizationPct(
  cumulativeUtilizedUnits: number,
  approvedBudgetUnits: number
): number | null {
  if (approvedBudgetUnits <= 0) return null;
  return roundTo((cumulativeUtilizedUnits / approvedBudgetUnits) * 100, 2);
}

/**
 * Linear time-elapsed pacing benchmark for multi-month grants.
 * Avoids falsely flagging Q1 spend (~31% in Month 1 of 3) with 75/60/35 risk thresholds.
 */
export function calculateBudgetPacing(
  monthIndex: number,
  totalMonths: number,
  weightedUtilizationPct: number | null
): {
  monthIndex: number;
  totalMonths: number;
  expectedBenchmarkPct: number;
  variancePp: number | null;
  pacingStatus: PacingStatus | null;
  note: string;
} {
  const safeTotal = totalMonths > 0 ? totalMonths : 1;
  const expectedBenchmarkPct = roundTo((monthIndex / safeTotal) * 100, 2);
  if (weightedUtilizationPct === null) {
    return {
      monthIndex,
      totalMonths: safeTotal,
      expectedBenchmarkPct,
      variancePp: null,
      pacingStatus: null,
      note: 'Approved budget is zero; pacing cannot be calculated.',
    };
  }
  const variancePp = roundTo(weightedUtilizationPct - expectedBenchmarkPct, 2);
  let pacingStatus: PacingStatus;
  if (variancePp > 10) pacingStatus = 'Ahead of pace';
  else if (variancePp >= -10) pacingStatus = 'On pace';
  else if (variancePp >= -25) pacingStatus = 'Slightly behind pace';
  else pacingStatus = 'Under-utilized';

  const note = `Month ${monthIndex} of ${safeTotal} linear benchmark is ${expectedBenchmarkPct.toFixed(1)}%. Actual cumulative utilization is ${weightedUtilizationPct.toFixed(2)}% (${variancePp >= 0 ? '+' : ''}${variancePp.toFixed(2)} pp vs. linear pace).`;
  return {
    monthIndex,
    totalMonths: safeTotal,
    expectedBenchmarkPct,
    variancePp,
    pacingStatus,
    note,
  };
}

export const MONTHS_ORDERED = ['2025-07', '2025-08', '2025-09'] as const;

export function getPreviousMonth(month: string): string | null {
  const idx = MONTHS_ORDERED.indexOf(month as (typeof MONTHS_ORDERED)[number]);
  if (idx <= 0) return null;
  return MONTHS_ORDERED[idx - 1];
}
