import type { SqliteDb } from '../db/client.js';
import { SERVER_CONFIG } from '../config.js';
import {
  calculateAttendanceDenominator,
  calculateAttendancePct,
  calculateCountMoM,
  calculateEvidenceOfParticipatingPct,
  calculateEvidencePct,
  calculateParticipationPct,
  calculateRateMoM,
  getPreviousMonth,
  getSessionsPerGrade,
  MONTHS_ORDERED,
} from '../../../shared/metrics.js';
import {
  buildRiskDriverExplanation,
  classifyRiskPct,
  classifyRiskRatio,
} from '../../../shared/riskRules.js';
import type {
  DashboardFilters,
  DashboardOverviewResponse,
  GradeBreakdownRow,
  MonthlyTrendPoint,
  RiskDistribution,
} from '../../../shared/types.js';
import { buildMetricExpressions, buildWhereClause } from './filterHelper.js';

interface AggRow {
  total_schools: number;
  participating_schools: number | null;
  evidence_schools: number | null;
  total_enrollment: number | null;
  total_attendance: number | null;
}

interface SchoolRiskRow {
  enr: number;
  att: number;
}

function queryAggregate(
  db: SqliteDb,
  filters: Omit<DashboardFilters, 'month'>,
  month: string
): {
  totalSchools: number;
  participatingSchools: number;
  evidenceSchools: number;
  totalEnrollment: number;
  totalAttendance: number;
  riskDistribution: RiskDistribution;
} {
  const { enrollmentExpr, attendanceExpr } = buildMetricExpressions(
    filters.grade,
    filters.sessionSubject
  );
  const { whereSql, params } = buildWhereClause({
    month,
    district: filters.district,
    block: filters.block,
    subjectTaught: filters.subjectTaught,
  });

  const agg = db
    .prepare(
      `SELECT
         COUNT(*) AS total_schools,
         SUM(mr.conducted) AS participating_schools,
         SUM(mr.evidence_submitted) AS evidence_schools,
         SUM(${enrollmentExpr}) AS total_enrollment,
         SUM(${attendanceExpr}) AS total_attendance
       FROM monthly_responses mr
       JOIN schools s ON s.school_code = mr.school_code
       ${whereSql}`
    )
    .get(...params) as unknown as AggRow;

  const schoolRows = db
    .prepare(
      `SELECT ${enrollmentExpr} AS enr, ${attendanceExpr} AS att
       FROM monthly_responses mr
       JOIN schools s ON s.school_code = mr.school_code
       ${whereSql}`
    )
    .all(...params) as unknown as SchoolRiskRow[];

  const sessions = getSessionsPerGrade(filters.sessionSubject);
  const dist: RiskDistribution = {
    onTrack: 0,
    behind: 0,
    atRisk: 0,
    critical: 0,
    unclassified: 0,
  };
  for (const row of schoolRows) {
    const status = classifyRiskRatio(row.att, row.enr * sessions);
    if (status === 'On Track') dist.onTrack += 1;
    else if (status === 'Behind') dist.behind += 1;
    else if (status === 'At Risk') dist.atRisk += 1;
    else if (status === 'Critical') dist.critical += 1;
    else dist.unclassified += 1;
  }

  return {
    totalSchools: agg.total_schools ?? 0,
    participatingSchools: agg.participating_schools ?? 0,
    evidenceSchools: agg.evidence_schools ?? 0,
    totalEnrollment: agg.total_enrollment ?? 0,
    totalAttendance: agg.total_attendance ?? 0,
    riskDistribution: dist,
  };
}

function queryGradeBreakdown(db: SqliteDb, filters: DashboardFilters): GradeBreakdownRow[] {
  const { whereSql, params } = buildWhereClause({
    month: filters.month,
    district: filters.district,
    block: filters.block,
    subjectTaught: filters.subjectTaught,
  });

  const row = db
    .prepare(
      `SELECT
         SUM(mr.enr_6) AS e6, SUM(mr.att_6_sci) AS s6, SUM(mr.att_6_math) AS m6,
         SUM(mr.enr_7) AS e7, SUM(mr.att_7_sci) AS s7, SUM(mr.att_7_math) AS m7,
         SUM(mr.enr_8) AS e8, SUM(mr.att_8_sci) AS s8, SUM(mr.att_8_math) AS m8
       FROM monthly_responses mr
       JOIN schools s ON s.school_code = mr.school_code
       ${whereSql}`
    )
    .get(...params) as unknown as Record<string, number | null>;

  const grades: Array<{ grade: '6' | '7' | '8'; e: number; s: number; m: number }> = [
    { grade: '6', e: row.e6 ?? 0, s: row.s6 ?? 0, m: row.m6 ?? 0 },
    { grade: '7', e: row.e7 ?? 0, s: row.s7 ?? 0, m: row.m7 ?? 0 },
    { grade: '8', e: row.e8 ?? 0, s: row.s8 ?? 0, m: row.m8 ?? 0 },
  ];

  return grades.map(({ grade, e, s, m }) => {
    const combined = s + m;
    const combinedRatePct = calculateAttendancePct(combined, e, 'all');
    return {
      grade,
      enrollment: e,
      scienceAttendance: s,
      mathAttendance: m,
      combinedAttendance: combined,
      scienceRatePct: calculateAttendancePct(s, e, 'science'),
      mathRatePct: calculateAttendancePct(m, e, 'math'),
      combinedRatePct,
      riskStatus: classifyRiskRatio(combined, e * 2),
    };
  });
}

export function getDashboardOverview(
  db: SqliteDb,
  filters: DashboardFilters
): DashboardOverviewResponse {
  const sessionsPerGrade = getSessionsPerGrade(filters.sessionSubject);
  const curr = queryAggregate(db, filters, filters.month);
  const prevMonth = getPreviousMonth(filters.month);
  const prev = prevMonth ? queryAggregate(db, filters, prevMonth) : null;

  const currPartPct = calculateParticipationPct(curr.participatingSchools, curr.totalSchools);
  const prevPartPct = prev
    ? calculateParticipationPct(prev.participatingSchools, prev.totalSchools)
    : null;

  const currEvidPct = calculateEvidencePct(curr.evidenceSchools, curr.totalSchools);
  const prevEvidPct = prev
    ? calculateEvidencePct(prev.evidenceSchools, prev.totalSchools)
    : null;

  const currAttPct = calculateAttendancePct(
    curr.totalAttendance,
    curr.totalEnrollment,
    filters.sessionSubject
  );
  const prevAttPct = prev
    ? calculateAttendancePct(
        prev.totalAttendance,
        prev.totalEnrollment,
        filters.sessionSubject
      )
    : null;

  const attDenom = calculateAttendanceDenominator(
    curr.totalEnrollment,
    filters.sessionSubject
  );
  const overallRiskStatus = classifyRiskRatio(curr.totalAttendance, attDenom);

  return {
    scope: 'overall_program',
    syntheticDataNotice: SERVER_CONFIG.syntheticDataNotice,
    filtersApplied: filters,
    previousMonth: prevMonth,
    kpis: {
      totalSchools: curr.totalSchools,
      participatingSchools: curr.participatingSchools,
      participatingSchoolsMoM: calculateCountMoM(
        curr.participatingSchools,
        prev ? prev.participatingSchools : null
      ),
      participationRate: {
        valuePct: currPartPct,
        riskStatus: classifyRiskPct(currPartPct),
        mom: calculateRateMoM(currPartPct, prevPartPct),
      },
      evidenceSchools: curr.evidenceSchools,
      evidenceSchoolsMoM: calculateCountMoM(
        curr.evidenceSchools,
        prev ? prev.evidenceSchools : null
      ),
      evidenceSubmissionRate: {
        valuePct: currEvidPct,
        riskStatus: classifyRiskPct(currEvidPct),
        mom: calculateRateMoM(currEvidPct, prevEvidPct),
      },
      evidenceOfParticipatingPct: calculateEvidenceOfParticipatingPct(
        curr.evidenceSchools,
        curr.participatingSchools
      ),
      totalEnrollment: curr.totalEnrollment,
      totalAttendance: curr.totalAttendance,
      totalAttendanceMoM: calculateCountMoM(
        curr.totalAttendance,
        prev ? prev.totalAttendance : null
      ),
      sessionsPerGrade,
      attendanceDenominator: attDenom,
      attendanceRate: {
        valuePct: currAttPct,
        riskStatus: overallRiskStatus,
        mom: calculateRateMoM(currAttPct, prevAttPct),
      },
      overallRiskStatus,
      riskDriver: buildRiskDriverExplanation({
        participationPct: currPartPct,
        evidencePct: currEvidPct,
        attendancePct: currAttPct,
        overallRisk: overallRiskStatus,
      }),
      riskDistribution: curr.riskDistribution,
    },
    gradeBreakdown: queryGradeBreakdown(db, filters),
    formulaNotes: {
      attendanceDenominatorRule:
        sessionsPerGrade === 2
          ? 'Combined Science & Math sessions use 2 × total_enrollment (2 sessions per grade).'
          : `Single-session slice (${filters.sessionSubject}) uses 1 × total_enrollment.`,
      evidenceDenominatorRule:
        'Primary evidence submission % uses total schools as denominator (matching grant CSVs). Secondary "of participating" share is provided alongside.',
      subjectFilterNote:
        'Filtering rows by survey field subjectTaught preserves the 2× denominator because single-subject rows still contain both Science and Math attendance.',
    },
  };
}

export function getMonthlyTrends(
  db: SqliteDb,
  filters: Omit<DashboardFilters, 'month'>
): {
  scope: 'overall_program';
  filtersApplied: Omit<DashboardFilters, 'month'>;
  sessionsPerGrade: 1 | 2;
  months: MonthlyTrendPoint[];
} {
  const sessionsPerGrade = getSessionsPerGrade(filters.sessionSubject);
  const points: MonthlyTrendPoint[] = [];
  let prevPartPct: number | null = null;
  let prevEvidPct: number | null = null;
  let prevAttPct: number | null = null;

  for (const month of MONTHS_ORDERED) {
    const agg = queryAggregate(db, filters, month);
    const partPct = calculateParticipationPct(agg.participatingSchools, agg.totalSchools);
    const evidPct = calculateEvidencePct(agg.evidenceSchools, agg.totalSchools);
    const attDenom = calculateAttendanceDenominator(
      agg.totalEnrollment,
      filters.sessionSubject
    );
    const attPct = calculateAttendancePct(
      agg.totalAttendance,
      agg.totalEnrollment,
      filters.sessionSubject
    );

    points.push({
      month,
      totalSchools: agg.totalSchools,
      participatingSchools: agg.participatingSchools,
      participationPct: partPct,
      participationMoMPp: calculateRateMoM(partPct, prevPartPct).deltaPp,
      evidenceSchools: agg.evidenceSchools,
      evidencePct: evidPct,
      evidenceOfParticipatingPct: calculateEvidenceOfParticipatingPct(
        agg.evidenceSchools,
        agg.participatingSchools
      ),
      evidenceMoMPp: calculateRateMoM(evidPct, prevEvidPct).deltaPp,
      totalEnrollment: agg.totalEnrollment,
      totalAttendance: agg.totalAttendance,
      attendanceDenominator: attDenom,
      attendancePct: attPct,
      attendanceMoMPp: calculateRateMoM(attPct, prevAttPct).deltaPp,
      overallRiskStatus: classifyRiskRatio(agg.totalAttendance, attDenom),
      riskDistribution: agg.riskDistribution,
    });

    prevPartPct = partPct;
    prevEvidPct = evidPct;
    prevAttPct = attPct;
  }

  return {
    scope: 'overall_program',
    filtersApplied: filters,
    sessionsPerGrade,
    months: points,
  };
}
