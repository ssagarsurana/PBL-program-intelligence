/**
 * Monthly Review Summary (Tier 2 enhancement).
 *
 * Turns the deterministic dashboard and geography calculations into a
 * structured summary for a monthly program review meeting:
 * headline, achievements, month-over-month changes, risks, priority
 * districts/blocks and discussion points.
 *
 * Every line is written by fixed rules from computed numbers, and carries the
 * facts it used, so a reviewer can trace each sentence back to the data.
 * No AI is used, so the summary works when AI is disabled.
 */
import type { SqliteDb } from '../db/client.js';
import { RISK_THRESHOLDS } from '../../../shared/riskRules.js';
import type {
  DashboardFilters,
  GeographyPerformanceRow,
  MonthlyReviewSummaryResponse,
  ReviewFact,
  ReviewItem,
  ReviewPriorityGeography,
  RiskStatus,
} from '../../../shared/types.js';
import { getDashboardOverview } from './analyticsService.js';
import { getGeographyPerformance } from './geographyService.js';

/** Smallest number of schools a geography needs before we rank it as a priority. */
export const REVIEW_MIN_SCHOOLS = { district: 10, block: 5 } as const;
/** A month-over-month drop of this many percentage points (or more) is reported as a decline. */
export const REVIEW_DECLINE_PP = 5;
/** A Science vs Math attendance gap of this many percentage points (or more) is reported. */
export const REVIEW_SUBJECT_GAP_PP = 3;
const MAX_PRIORITY_ROWS = 5;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function monthLabel(month: string | null): string {
  if (!month) return 'n/a';
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[(m ?? 1) - 1]} ${y}`;
}

function pct(v: number | null | undefined): string {
  return v === null || v === undefined || !Number.isFinite(v) ? 'n/a' : `${v.toFixed(1)}%`;
}

function pp(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'n/a';
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(1)} pp`;
}

function num(v: number): string {
  return v.toLocaleString('en-IN');
}

function fact(label: string, value: string, source: string): ReviewFact {
  return { label, value, source };
}

function geoName(r: { district: string; block: string | null }): string {
  if (!r.block) return r.district;
  // Block names in the data already start with the district name.
  return r.block.startsWith(r.district) ? r.block : `${r.block} (${r.district})`;
}

function describeScope(f: DashboardFilters): string {
  const parts: string[] = [];
  if (f.block) parts.push(`Block ${f.block}, ${f.district}`);
  else if (f.district) parts.push(f.district);
  else parts.push('All districts');
  if (f.grade !== 'all') parts.push(`Class ${f.grade}`);
  if (f.subjectTaught !== 'all') parts.push(`teachers of ${f.subjectTaught}`);
  if (f.sessionSubject !== 'all') parts.push(`${f.sessionSubject} sessions only`);
  return parts.join(' · ');
}

interface Indicator {
  key: 'participation' | 'evidence' | 'attendance';
  name: string;
  valuePct: number | null;
  risk: RiskStatus | null;
  previousPct: number | null;
  deltaPp: number | null;
  detail: string;
  source: string;
}

export function getMonthlyReviewSummary(
  db: SqliteDb,
  filters: DashboardFilters
): MonthlyReviewSummaryResponse {
  const ov = getDashboardOverview(db, filters);
  const k = ov.kpis;
  const month = filters.month;
  const prevMonth = ov.previousMonth;
  const prevLabel = monthLabel(prevMonth);
  const scopeLabel = describeScope(filters);

  const indicators: Indicator[] = [
    {
      key: 'participation',
      name: 'Participation',
      valuePct: k.participationRate.valuePct,
      risk: k.participationRate.riskStatus,
      previousPct: k.participationRate.mom.previousPct,
      deltaPp: k.participationRate.mom.deltaPp,
      detail: `${num(k.participatingSchools)} of ${num(k.totalSchools)} schools ran PBL`,
      source: 'participating schools ÷ total schools',
    },
    {
      key: 'evidence',
      name: 'Evidence submission',
      valuePct: k.evidenceSubmissionRate.valuePct,
      risk: k.evidenceSubmissionRate.riskStatus,
      previousPct: k.evidenceSubmissionRate.mom.previousPct,
      deltaPp: k.evidenceSubmissionRate.mom.deltaPp,
      detail: `${num(k.evidenceSchools)} of ${num(k.totalSchools)} schools submitted evidence`,
      source: 'schools with evidence ÷ total schools',
    },
    {
      key: 'attendance',
      name: 'Attendance',
      valuePct: k.attendanceRate.valuePct,
      risk: k.attendanceRate.riskStatus,
      previousPct: k.attendanceRate.mom.previousPct,
      deltaPp: k.attendanceRate.mom.deltaPp,
      detail: `${num(k.totalAttendance)} attendances out of ${num(k.attendanceDenominator)} possible`,
      source: `total attendance ÷ (enrolment × ${k.sessionsPerGrade} session${k.sessionsPerGrade === 2 ? 's' : ''})`,
    },
  ];

  const indicatorFacts = (i: Indicator): ReviewFact[] => [
    fact(`${i.name} %`, pct(i.valuePct), i.source),
    fact(`${i.name} risk`, i.risk ?? 'n/a', '75 / 60 / 35% thresholds'),
  ];

  // ---- Headline ----------------------------------------------------------
  const headline: ReviewItem = {
    text:
      `${monthLabel(month)} · ${scopeLabel}: overall status is ${k.overallRiskStatus ?? 'not classifiable'} ` +
      `(based on attendance, ${pct(k.attendanceRate.valuePct)}). ` +
      `Participation ${pct(k.participationRate.valuePct)}, evidence ${pct(k.evidenceSubmissionRate.valuePct)}, ` +
      `across ${num(k.totalSchools)} schools and ${num(k.totalEnrollment)} enrolled students.`,
    facts: [
      fact('Total schools', num(k.totalSchools), 'count of school responses'),
      fact('Total enrolment', num(k.totalEnrollment), 'sum of Class 6–8 enrolment'),
      ...indicators.flatMap(indicatorFacts),
    ],
  };

  // ---- Geography data at the right level -------------------------------
  const priorityLevel: 'district' | 'block' | null = filters.block
    ? null
    : filters.district
      ? 'block'
      : 'district';
  const priorityMinSchools = priorityLevel ? REVIEW_MIN_SCHOOLS[priorityLevel] : null;

  let geoRows: GeographyPerformanceRow[] = [];
  if (priorityLevel) {
    geoRows = getGeographyPerformance(db, {
      ...filters,
      level: priorityLevel,
      minSchools: priorityMinSchools ?? 1,
      sortBy: 'attendancePct',
      order: 'asc',
    }).rows;
  }
  const levelWord = priorityLevel === 'block' ? 'blocks' : 'districts';

  // ---- Achievements -----------------------------------------------------
  const achievements: ReviewItem[] = [];
  for (const i of indicators) {
    if (i.risk === 'On Track') {
      achievements.push({
        text: `${i.name} is On Track at ${pct(i.valuePct)} (${i.detail}).`,
        facts: indicatorFacts(i),
      });
    }
  }
  if (priorityLevel && geoRows.length > 0) {
    const onTrack = geoRows.filter((r) => r.overallRiskStatus === 'On Track');
    if (onTrack.length > 0) {
      const best = [...onTrack].sort((a, b) => (b.attendancePct ?? 0) - (a.attendancePct ?? 0))[0];
      achievements.push({
        text:
          `${onTrack.length} of ${geoRows.length} ${levelWord} (with at least ${priorityMinSchools} schools) are On Track on attendance; ` +
          `the highest is ${geoName(best)} at ${pct(best.attendancePct)}.`,
        facts: [
          fact(`${levelWord} On Track`, `${onTrack.length} of ${geoRows.length}`, `attendance ≥ ${RISK_THRESHOLDS.onTrackMinPct}%`),
          fact(`Highest ${priorityLevel}`, `${geoName(best)} · ${pct(best.attendancePct)}`, 'attendance %'),
        ],
      });
    }
  }
  if (achievements.length === 0) {
    achievements.push({
      text: 'No indicator is On Track this month.',
      facts: indicators.flatMap(indicatorFacts),
    });
  }

  // ---- Month-over-month changes ----------------------------------------
  const changes: ReviewItem[] = [];
  if (!prevMonth) {
    changes.push({
      text: `${monthLabel(month)} is the first month in the data, so there is no earlier month to compare with.`,
      facts: [fact('Months available', 'July–September 2025', 'monthly CSV files')],
    });
  } else {
    for (const i of indicators) {
      if (i.deltaPp === null) continue;
      const dir = i.deltaPp > 0 ? 'rose' : i.deltaPp < 0 ? 'fell' : 'did not change';
      changes.push({
        text:
          i.deltaPp === 0
            ? `${i.name} did not change from ${prevLabel} (${pct(i.valuePct)}).`
            : `${i.name} ${dir} ${pp(Math.abs(i.deltaPp)).replace('+', '')} from ${prevLabel} (${pct(i.previousPct)} → ${pct(i.valuePct)}).`,
        facts: [
          fact(`${i.name} % (${prevLabel})`, pct(i.previousPct), i.source),
          fact(`${i.name} % (${monthLabel(month)})`, pct(i.valuePct), i.source),
          fact('Change', pp(i.deltaPp), 'this month − previous month'),
        ],
      });
    }
    if (priorityLevel) {
      const declines = geoRows
        .filter((r) => r.attendanceMoMPp !== null && r.attendanceMoMPp <= -REVIEW_DECLINE_PP)
        .sort((a, b) => (a.attendanceMoMPp ?? 0) - (b.attendanceMoMPp ?? 0));
      if (declines.length > 0) {
        const top = declines.slice(0, 3);
        changes.push({
          text:
            `${declines.length} ${levelWord} saw attendance fall by ${REVIEW_DECLINE_PP} pp or more since ${prevLabel}. ` +
            `Largest falls: ${top.map((r) => `${geoName(r)} (${pp(r.attendanceMoMPp)})`).join(', ')}.`,
          facts: top.map((r) =>
            fact(`${geoName(r)} attendance change`, pp(r.attendanceMoMPp), 'this month − previous month')
          ),
        });
      }
    }
  }

  // ---- Risks and gaps ----------------------------------------------------
  const risks: ReviewItem[] = [];
  for (const i of indicators) {
    if (i.risk && i.risk !== 'On Track' && i.valuePct !== null) {
      const gap = RISK_THRESHOLDS.onTrackMinPct - i.valuePct;
      risks.push({
        text: `${i.name} is ${i.risk} at ${pct(i.valuePct)}, ${gap.toFixed(1)} pp below the ${RISK_THRESHOLDS.onTrackMinPct}% On Track line (${i.detail}).`,
        facts: [...indicatorFacts(i), fact('Gap to On Track', `${gap.toFixed(1)} pp`, `${RISK_THRESHOLDS.onTrackMinPct}% − value`)],
      });
    }
  }
  if (k.evidenceOfParticipatingPct !== null && k.evidenceOfParticipatingPct < RISK_THRESHOLDS.onTrackMinPct) {
    risks.push({
      text: `Only ${pct(k.evidenceOfParticipatingPct)} of schools that ran PBL submitted evidence.`,
      facts: [
        fact('Evidence of participating schools', pct(k.evidenceOfParticipatingPct), 'schools with evidence ÷ participating schools'),
      ],
    });
  }
  const gradeRows = ov.gradeBreakdown.filter((g) => g.combinedRatePct !== null && g.enrollment > 0);
  if (gradeRows.length > 1) {
    const lowest = [...gradeRows].sort((a, b) => (a.combinedRatePct ?? 0) - (b.combinedRatePct ?? 0))[0];
    if (lowest.riskStatus !== 'On Track') {
      risks.push({
        text: `Class ${lowest.grade} has the lowest attendance of the three classes: ${pct(lowest.combinedRatePct)} (${lowest.riskStatus}).`,
        facts: gradeRows.map((g) =>
          fact(`Class ${g.grade} attendance`, pct(g.combinedRatePct), 'class attendance ÷ (class enrolment × 2)')
        ),
      });
    }
  }
  if (filters.sessionSubject === 'all' && gradeRows.length > 0) {
    const enr = gradeRows.reduce((s, g) => s + g.enrollment, 0);
    const sci = gradeRows.reduce((s, g) => s + g.scienceAttendance, 0);
    const mat = gradeRows.reduce((s, g) => s + g.mathAttendance, 0);
    if (enr > 0) {
      const sciPct = (sci / enr) * 100;
      const matPct = (mat / enr) * 100;
      const gap = Math.abs(sciPct - matPct);
      if (gap >= REVIEW_SUBJECT_GAP_PP) {
        const [low, lowPct, high, highPct] =
          sciPct < matPct ? ['Science', sciPct, 'Math', matPct] as const : ['Math', matPct, 'Science', sciPct] as const;
        risks.push({
          text: `${low} session attendance (${pct(lowPct)}) trails ${high} (${pct(highPct)}) by ${gap.toFixed(1)} pp.`,
          facts: [
            fact('Science attendance', pct(sciPct), 'science attendance ÷ enrolment'),
            fact('Math attendance', pct(matPct), 'math attendance ÷ enrolment'),
          ],
        });
      }
    }
  }
  if (priorityLevel && geoRows.length > 0) {
    const counts: Record<RiskStatus, number> = { 'On Track': 0, Behind: 0, 'At Risk': 0, Critical: 0 };
    for (const r of geoRows) if (r.overallRiskStatus) counts[r.overallRiskStatus] += 1;
    if (counts['At Risk'] + counts.Critical > 0) {
      risks.push({
        text:
          `${counts['At Risk'] + counts.Critical} of the ${geoRows.length} ${levelWord} with at least ${priorityMinSchools} schools are At Risk or Critical on attendance ` +
          `(${counts.Critical} Critical, ${counts['At Risk']} At Risk, ${counts.Behind} Behind, ${counts['On Track']} On Track).`,
        facts: (Object.keys(counts) as RiskStatus[]).map((s) =>
          fact(`${levelWord} ${s}`, String(counts[s]), `${priorityLevel}s with ≥ ${priorityMinSchools} schools`)
        ),
      });
    }
  }
  if (risks.length === 0) {
    risks.push({ text: 'No indicator or geography is below the On Track line this month.', facts: indicators.flatMap(indicatorFacts) });
  }

  // ---- Priority geographies -------------------------------------------
  const priorityGeographies: ReviewPriorityGeography[] = geoRows
    .filter((r) => r.overallRiskStatus !== null && r.overallRiskStatus !== 'On Track')
    .sort((a, b) => (a.attendancePct ?? 0) - (b.attendancePct ?? 0))
    .slice(0, MAX_PRIORITY_ROWS)
    .map((r) => ({
      level: r.level,
      district: r.district,
      block: r.block,
      schoolCount: r.schoolCount,
      attendancePct: r.attendancePct,
      participationPct: r.participationPct,
      evidencePct: r.evidencePct,
      riskStatus: r.overallRiskStatus,
      gapToOnTrackPp: r.gapToOnTrackPp,
      attendanceMoMPp: r.attendanceMoMPp,
      reason: r.riskReason,
    }));

  // ---- Discussion points ----------------------------------------------
  const discussionPoints: ReviewItem[] = [];
  const weakest = indicators
    .filter((i) => i.valuePct !== null && i.risk !== 'On Track')
    .sort((a, b) => (a.valuePct ?? 0) - (b.valuePct ?? 0))[0];
  if (weakest) {
    const question: Record<Indicator['key'], string> = {
      participation: 'Why are some schools not running PBL each month, and what support would get them started?',
      evidence: 'What stops schools from submitting evidence after running PBL, and can the upload process be made simpler?',
      attendance: 'What keeps students away from PBL sessions, and which support would move attendance towards 75%?',
    };
    discussionPoints.push({
      text: `${weakest.name} is the weakest indicator (${pct(weakest.valuePct)}, ${weakest.risk}). ${question[weakest.key]}`,
      facts: indicatorFacts(weakest),
    });
  }
  const worst = priorityGeographies[0];
  if (worst) {
    discussionPoints.push({
      text:
        `${geoName(worst)} has the lowest attendance (${pct(worst.attendancePct)}, ${worst.riskStatus}) across ${worst.schoolCount} schools. ` +
        'Who will follow up there before the next review, and what will they check?',
      facts: [
        fact(`${geoName(worst)} attendance`, pct(worst.attendancePct), 'attendance %'),
        fact('Schools', String(worst.schoolCount), 'school responses'),
      ],
    });
  }
  const biggestFall = geoRows
    .filter((r) => r.attendanceMoMPp !== null && r.attendanceMoMPp <= -REVIEW_DECLINE_PP)
    .sort((a, b) => (a.attendanceMoMPp ?? 0) - (b.attendanceMoMPp ?? 0))[0];
  if (prevMonth && biggestFall) {
    discussionPoints.push({
      text: `${geoName(biggestFall)} fell ${pp(biggestFall.attendanceMoMPp).replace('+', '')} since ${prevLabel}. What changed there this month?`,
      facts: [fact(`${geoName(biggestFall)} attendance change`, pp(biggestFall.attendanceMoMPp), 'this month − previous month')],
    });
  }
  if (k.evidenceOfParticipatingPct !== null && k.evidenceOfParticipatingPct < RISK_THRESHOLDS.onTrackMinPct && weakest?.key !== 'evidence') {
    discussionPoints.push({
      text: `${pct(k.evidenceOfParticipatingPct)} of schools that ran PBL submitted evidence. How can the remaining schools be helped to submit?`,
      facts: [fact('Evidence of participating schools', pct(k.evidenceOfParticipatingPct), 'schools with evidence ÷ participating schools')],
    });
  }
  if (gradeRows.length > 1) {
    const lowest = [...gradeRows].sort((a, b) => (a.combinedRatePct ?? 0) - (b.combinedRatePct ?? 0))[0];
    if (lowest.riskStatus !== 'On Track') {
      discussionPoints.push({
        text: `Class ${lowest.grade} attendance is the lowest (${pct(lowest.combinedRatePct)}). Is the PBL timetable or project design harder for this class?`,
        facts: [fact(`Class ${lowest.grade} attendance`, pct(lowest.combinedRatePct), 'class attendance ÷ (class enrolment × 2)')],
      });
    }
  }
  if (discussionPoints.length === 0) {
    discussionPoints.push({
      text: 'All indicators are On Track. Which practices from the strongest areas should be shared with others?',
      facts: indicators.flatMap(indicatorFacts),
    });
  }

  const methodNotes = [
    `Risk thresholds: On Track ≥ ${RISK_THRESHOLDS.onTrackMinPct}%, Behind ${RISK_THRESHOLDS.behindMinPct}% to below ${RISK_THRESHOLDS.onTrackMinPct}%, At Risk ${RISK_THRESHOLDS.atRiskMinPct}% to below ${RISK_THRESHOLDS.behindMinPct}%, Critical below ${RISK_THRESHOLDS.atRiskMinPct}%.`,
    'Overall status uses attendance; participation and evidence are labelled separately.',
    priorityLevel
      ? `Priority ${levelWord} must have at least ${priorityMinSchools} schools, so that very small samples do not dominate the list.`
      : 'A single block is selected, so no priority list is shown.',
    `A fall of ${REVIEW_DECLINE_PP} pp or more in attendance from the previous month is reported as a decline.`,
    'Every sentence is produced by fixed rules from computed numbers. No AI is used.',
  ];

  const summary: Omit<MonthlyReviewSummaryResponse, 'markdown'> = {
    scope: 'overall_program',
    generatedBy: 'deterministic_rules',
    month,
    previousMonth: prevMonth,
    scopeLabel,
    filtersApplied: filters,
    overallRiskStatus: k.overallRiskStatus,
    headline,
    achievements,
    changes,
    risks,
    priorityLevel,
    priorityMinSchools,
    priorityGeographies,
    discussionPoints,
    methodNotes,
  };

  return { ...summary, markdown: buildReviewMarkdown(summary) };
}

/** Copy-ready Markdown version of the summary (used for Copy and Download). */
export function buildReviewMarkdown(s: Omit<MonthlyReviewSummaryResponse, 'markdown'>): string {
  const lines: string[] = [];
  const list = (items: ReviewItem[]) => items.forEach((i) => lines.push(`- ${i.text}`));
  lines.push(`# Monthly PBL Program Review: ${monthLabel(s.month)}`);
  lines.push('');
  lines.push(`**Scope:** ${s.scopeLabel}  `);
  lines.push(`**Overall status:** ${s.overallRiskStatus ?? 'n/a'}  `);
  lines.push(`**Compared with:** ${s.previousMonth ? monthLabel(s.previousMonth) : 'no earlier month'}`);
  lines.push('');
  lines.push(`> ${s.headline.text}`);
  lines.push('');
  lines.push('## Achievements');
  list(s.achievements);
  lines.push('');
  lines.push('## Changes since last month');
  list(s.changes);
  lines.push('');
  lines.push('## Risks and gaps');
  list(s.risks);
  lines.push('');
  if (s.priorityLevel) {
    lines.push(`## Priority ${s.priorityLevel === 'block' ? 'blocks' : 'districts'} for follow-up`);
    if (s.priorityGeographies.length === 0) {
      lines.push('- None below the On Track line.');
    } else {
      lines.push('| # | Name | Schools | Attendance | Participation | Evidence | Status | Change vs last month |');
      lines.push('|---|---|---|---|---|---|---|---|');
      s.priorityGeographies.forEach((g, i) => {
        lines.push(
          `| ${i + 1} | ${geoName(g)} | ${g.schoolCount} | ${pct(g.attendancePct)} | ${pct(g.participationPct)} | ${pct(g.evidencePct)} | ${g.riskStatus ?? 'n/a'} | ${pp(g.attendanceMoMPp)} |`
        );
      });
    }
    lines.push('');
  }
  lines.push('## Discussion points for the review meeting');
  s.discussionPoints.forEach((d, i) => lines.push(`${i + 1}. ${d.text}`));
  lines.push('');
  lines.push('## How this summary was produced');
  s.methodNotes.forEach((n) => lines.push(`- ${n}`));
  lines.push('');
  lines.push('_All data is synthetic and for assessment use only._');
  return lines.join('\n');
}
