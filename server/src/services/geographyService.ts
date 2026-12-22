import type { SqliteDb } from '../db/client.js';
import {
  calculateAttendanceDenominator,
  calculateAttendancePct,
  calculateEvidenceOfParticipatingPct,
  calculateEvidencePct,
  calculateParticipationPct,
  calculateRateMoM,
  getPreviousMonth,
} from '../../../shared/metrics.js';
import {
  buildRiskDriverExplanation,
  classifyRiskPct,
  classifyRiskRatio,
  gapToOnTrackPp,
} from '../../../shared/riskRules.js';
import type {
  DashboardFilters,
  GeographyPerformanceRow,
  RiskStatus,
  SchoolDrilldownRow,
} from '../../../shared/types.js';
import { buildMetricExpressions, buildWhereClause } from './filterHelper.js';

interface GeoRawRow {
  district: string;
  block: string | null;
  grant_id: string | null;
  school_count: number;
  participating_schools: number | null;
  evidence_schools: number | null;
  total_enrollment: number | null;
  total_attendance: number | null;
}

export interface GeographyQueryOptions extends DashboardFilters {
  level: 'district' | 'block';
  minSchools: number;
  sortBy: 'attendancePct' | 'participationPct' | 'evidencePct' | 'gapToOnTrackPp' | 'schoolCount';
  order: 'asc' | 'desc';
  limit?: number;
}

function fetchGeoAggMap(
  db: SqliteDb,
  opts: Omit<DashboardFilters, 'month'>,
  month: string,
  level: 'district' | 'block'
): GeoRawRow[] {
  const { enrollmentExpr, attendanceExpr } = buildMetricExpressions(
    opts.grade,
    opts.sessionSubject
  );
  const { whereSql, params } = buildWhereClause({
    month,
    district: opts.district,
    block: opts.block,
    subjectTaught: opts.subjectTaught,
  });

  const groupCols = level === 'district' ? 's.district' : 's.district, s.block';
  const selectBlock = level === 'district' ? 'NULL AS block' : 's.block AS block';

  return db
    .prepare(
      `SELECT
         s.district AS district,
         ${selectBlock},
         gd.grant_id AS grant_id,
         COUNT(*) AS school_count,
         SUM(mr.conducted) AS participating_schools,
         SUM(mr.evidence_submitted) AS evidence_schools,
         SUM(${enrollmentExpr}) AS total_enrollment,
         SUM(${attendanceExpr}) AS total_attendance
       FROM monthly_responses mr
       JOIN schools s ON s.school_code = mr.school_code
       LEFT JOIN grant_districts gd ON gd.district = s.district
       ${whereSql}
       GROUP BY ${groupCols}`
    )
    .all(...params) as unknown as GeoRawRow[];
}

export function getGeographyPerformance(
  db: SqliteDb,
  opts: GeographyQueryOptions
): {
  scope: 'overall_program';
  level: 'district' | 'block';
  month: string;
  previousMonth: string | null;
  totalGeographiesBeforeMinFilter: number;
  rows: GeographyPerformanceRow[];
  topPerformers: GeographyPerformanceRow[];
  bottomPerformers: GeographyPerformanceRow[];
} {
  const currentRows = fetchGeoAggMap(db, opts, opts.month, opts.level);
  const prevMonth = getPreviousMonth(opts.month);
  const prevMap = new Map<string, GeoRawRow>();
  if (prevMonth) {
    for (const r of fetchGeoAggMap(db, opts, prevMonth, opts.level)) {
      prevMap.set(`${r.district}::${r.block ?? ''}`, r);
    }
  }

  const mapped: GeographyPerformanceRow[] = currentRows
    .filter((r) => r.school_count >= opts.minSchools)
    .map((r) => {
      const partSchools = r.participating_schools ?? 0;
      const evidSchools = r.evidence_schools ?? 0;
      const enr = r.total_enrollment ?? 0;
      const att = r.total_attendance ?? 0;

      const partPct = calculateParticipationPct(partSchools, r.school_count);
      const evidPct = calculateEvidencePct(evidSchools, r.school_count);
      const attDenom = calculateAttendanceDenominator(enr, opts.sessionSubject);
      const attPct = calculateAttendancePct(att, enr, opts.sessionSubject);
      const overallRisk = classifyRiskRatio(att, attDenom);

      const prev = prevMap.get(`${r.district}::${r.block ?? ''}`);
      const prevPartPct = prev
        ? calculateParticipationPct(prev.participating_schools ?? 0, prev.school_count)
        : null;
      const prevEvidPct = prev
        ? calculateEvidencePct(prev.evidence_schools ?? 0, prev.school_count)
        : null;
      const prevAttPct = prev
        ? calculateAttendancePct(
            prev.total_attendance ?? 0,
            prev.total_enrollment ?? 0,
            opts.sessionSubject
          )
        : null;

      return {
        level: opts.level,
        district: r.district,
        block: r.block,
        schoolCount: r.school_count,
        isSmallSample: r.school_count <= 3,
        participatingSchools: partSchools,
        participationPct: partPct,
        participationRisk: classifyRiskPct(partPct),
        evidenceSchools: evidSchools,
        evidencePct: evidPct,
        evidenceOfParticipatingPct: calculateEvidenceOfParticipatingPct(
          evidSchools,
          partSchools
        ),
        evidenceRisk: classifyRiskPct(evidPct),
        totalEnrollment: enr,
        totalAttendance: att,
        attendanceDenominator: attDenom,
        attendancePct: attPct,
        attendanceRisk: overallRisk,
        attendanceMoMPp: calculateRateMoM(attPct, prevAttPct).deltaPp,
        participationMoMPp: calculateRateMoM(partPct, prevPartPct).deltaPp,
        evidenceMoMPp: calculateRateMoM(evidPct, prevEvidPct).deltaPp,
        overallRiskStatus: overallRisk,
        gapToOnTrackPp: gapToOnTrackPp(attPct),
        riskReason: buildRiskDriverExplanation({
          participationPct: partPct,
          evidencePct: evidPct,
          attendancePct: attPct,
          overallRisk,
        }),
        isGrantCovered: r.grant_id !== null,
        grantId: r.grant_id,
      };
    });

  // Sort for explicit requested order
  const sorted = [...mapped].sort((a, b) => {
    const av = a[opts.sortBy];
    const bv = b[opts.sortBy];
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return opts.order === 'asc' ? av - bv : bv - av;
  });

  // Top/bottom performers always ranked by attendancePct (ignoring nulls)
  const rankable = mapped.filter((r) => r.attendancePct !== null);
  const byAttDesc = [...rankable].sort(
    (a, b) => (b.attendancePct ?? 0) - (a.attendancePct ?? 0)
  );
  const byAttAsc = [...rankable].sort(
    (a, b) => (a.attendancePct ?? 0) - (b.attendancePct ?? 0)
  );

  return {
    scope: 'overall_program',
    level: opts.level,
    month: opts.month,
    previousMonth: prevMonth,
    totalGeographiesBeforeMinFilter: currentRows.length,
    rows: opts.limit ? sorted.slice(0, opts.limit) : sorted,
    topPerformers: byAttDesc.slice(0, 5),
    bottomPerformers: byAttAsc.slice(0, 5),
  };
}

export function getSchoolDrilldown(
  db: SqliteDb,
  opts: DashboardFilters & {
    riskStatus?: RiskStatus;
    search?: string;
    page: number;
    pageSize: number;
  }
): {
  month: string;
  page: number;
  pageSize: number;
  totalRows: number;
  rows: SchoolDrilldownRow[];
} {
  const { enrollmentExpr, attendanceExpr } = buildMetricExpressions(
    opts.grade,
    opts.sessionSubject
  );
  const { whereSql, params } = buildWhereClause({
    month: opts.month,
    district: opts.district,
    block: opts.block,
    subjectTaught: opts.subjectTaught,
  });

  const extraClauses: string[] = [];
  const extraParams: Array<string | number> = [];

  if (opts.riskStatus) {
    extraClauses.push(`mr.reported_risk_status = ?`);
    extraParams.push(opts.riskStatus);
  }
  if (opts.search && opts.search.trim().length > 0) {
    const like = `%${opts.search.trim()}%`;
    extraClauses.push(`(s.school_name LIKE ? OR s.school_code LIKE ?)`);
    extraParams.push(like, like);
  }

  const combinedWhere =
    whereSql && extraClauses.length > 0
      ? `${whereSql} AND ${extraClauses.join(' AND ')}`
      : whereSql
        ? whereSql
        : extraClauses.length > 0
          ? `WHERE ${extraClauses.join(' AND ')}`
          : '';

  const allParams = [...params, ...extraParams];

  const totalRows = (
    db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM monthly_responses mr
         JOIN schools s ON s.school_code = mr.school_code
         ${combinedWhere}`
      )
      .get(...allParams) as { c: number }
  ).c;

  const offset = (opts.page - 1) * opts.pageSize;
  const rawRows = db
    .prepare(
      `SELECT
         s.school_code, s.school_name, s.district, s.block,
         mr.reporting_month, mr.conducted, mr.evidence_submitted,
         mr.classes_conducted, mr.subject_taught,
         ${enrollmentExpr} AS enr,
         ${attendanceExpr} AS att,
         mr.reported_attendance_rate, mr.reported_risk_status,
         mr.flag_classes_mismatch, mr.flag_subject_mismatch, mr.flag_zero_enrollment_grade
       FROM monthly_responses mr
       JOIN schools s ON s.school_code = mr.school_code
       ${combinedWhere}
       ORDER BY s.district, s.block, s.school_code
       LIMIT ? OFFSET ?`
    )
    .all(...allParams, opts.pageSize, offset) as unknown as Array<{
    school_code: string;
    school_name: string;
    district: string;
    block: string;
    reporting_month: string;
    conducted: number;
    evidence_submitted: number;
    classes_conducted: string;
    subject_taught: string;
    enr: number;
    att: number;
    reported_attendance_rate: number;
    reported_risk_status: RiskStatus;
    flag_classes_mismatch: number;
    flag_subject_mismatch: number;
    flag_zero_enrollment_grade: number;
  }>;

  const rows: SchoolDrilldownRow[] = rawRows.map((r) => {
    const denom = calculateAttendanceDenominator(r.enr, opts.sessionSubject);
    return {
      schoolCode: r.school_code,
      schoolName: r.school_name,
      district: r.district,
      block: r.block,
      reportingMonth: r.reporting_month,
      conducted: r.conducted === 1,
      evidenceSubmitted: r.evidence_submitted === 1,
      classesConducted: r.classes_conducted,
      subjectTaught: r.subject_taught,
      enrollment: r.enr,
      attendance: r.att,
      attendanceDenominator: denom,
      attendancePct: calculateAttendancePct(r.att, r.enr, opts.sessionSubject),
      riskStatus: classifyRiskRatio(r.att, denom),
      reportedAttendancePct: Math.round(r.reported_attendance_rate * 10000) / 100,
      reportedRiskStatus: r.reported_risk_status,
      flagClassesMismatch: r.flag_classes_mismatch === 1,
      flagSubjectMismatch: r.flag_subject_mismatch === 1,
      flagZeroEnrollmentGrade: r.flag_zero_enrollment_grade === 1,
    };
  });

  return {
    month: opts.month,
    page: opts.page,
    pageSize: opts.pageSize,
    totalRows,
    rows,
  };
}
