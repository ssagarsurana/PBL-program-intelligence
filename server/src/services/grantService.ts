import type { SqliteDb } from '../db/client.js';
import {
  calculateAttendanceDenominator,
  calculateAttendancePct,
  calculateBudgetPacing,
  calculateEvidenceOfParticipatingPct,
  calculateEvidencePct,
  calculateParticipationPct,
  calculateRateMoM,
  calculateWeightedUtilizationPct,
  getPreviousMonth,
  MONTHS_ORDERED,
  roundTo,
} from '../../../shared/metrics.js';
import {
  buildRiskDriverExplanation,
  classifyRiskPct,
  classifyRiskRatio,
} from '../../../shared/riskRules.js';
import type {
  EvidenceMediaItem,
  GrantFinanceLine,
  GrantFinanceResponse,
  GrantPerformanceRow,
  GrantSummary,
  RiskStatus,
} from '../../../shared/types.js';

export function listGrants(db: SqliteDb): GrantSummary[] {
  const grants = db
    .prepare(
      `SELECT g.grant_id, g.donor, g.grant_name, g.period_start, g.period_end,
              g.covered_districts_raw,
              (SELECT COUNT(*) FROM schools s
               JOIN grant_districts gd ON gd.district = s.district
               WHERE gd.grant_id = g.grant_id) AS school_count
       FROM grants g
       ORDER BY g.grant_id`
    )
    .all() as unknown as Array<{
    grant_id: string;
    donor: string;
    grant_name: string;
    period_start: string;
    period_end: string;
    covered_districts_raw: string;
    school_count: number;
  }>;

  return grants.map((g) => {
    const months = (
      db
        .prepare(
          `SELECT reporting_month FROM grant_performance
           WHERE grant_id = ? ORDER BY reporting_month`
        )
        .all(g.grant_id) as unknown as Array<{ reporting_month: string }>
    ).map((m) => m.reporting_month);

    const latestMonth = months[months.length - 1] ?? '2025-09';
    const latestPerf = db
      .prepare(
        `SELECT reported_attendance_rate, reported_risk_status
         FROM grant_performance
         WHERE grant_id = ? AND reporting_month = ?`
      )
      .get(g.grant_id, latestMonth) as
      | { reported_attendance_rate: number; reported_risk_status: RiskStatus }
      | undefined;

    const latestFin = db
      .prepare(
        `SELECT SUM(approved_budget_units) AS app,
                SUM(reported_cumulative_utilized_units) AS cum
         FROM grant_finance
         WHERE grant_id = ? AND reporting_month = ?`
      )
      .get(g.grant_id, latestMonth) as { app: number | null; cum: number | null } | undefined;

    return {
      grantId: g.grant_id,
      donor: g.donor,
      grantName: g.grant_name,
      periodStart: g.period_start,
      periodEnd: g.period_end,
      coveredDistricts: g.covered_districts_raw
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean),
      schoolCount: g.school_count,
      availableMonths: months,
      latestMonth,
      latestRiskStatus: latestPerf?.reported_risk_status ?? null,
      latestAttendancePct: latestPerf
        ? roundTo(latestPerf.reported_attendance_rate * 100, 2)
        : null,
      latestUtilizationPct:
        latestFin && latestFin.app
          ? calculateWeightedUtilizationPct(latestFin.cum ?? 0, latestFin.app)
          : null,
    };
  });
}

function getRecomputedGrantAgg(
  db: SqliteDb,
  grantId: string,
  month: string
): {
  sampledSchoolRecords: number;
  schoolsCompletedPbl: number;
  schoolsWithEvidence: number;
  totalEnrollment: number;
  totalAttendance: number;
} {
  const row = db
    .prepare(
      `SELECT
         COUNT(mr.school_code) AS n,
         SUM(mr.conducted) AS comp,
         SUM(mr.evidence_submitted) AS evid,
         SUM(mr.reported_total_enrollment) AS enr,
         SUM(mr.reported_total_attendance) AS att
       FROM grant_districts gd
       JOIN schools s ON s.district = gd.district
       JOIN monthly_responses mr
         ON mr.school_code = s.school_code
        AND mr.reporting_month = ?
       WHERE gd.grant_id = ?`
    )
    .get(month, grantId) as {
    n: number;
    comp: number | null;
    evid: number | null;
    enr: number | null;
    att: number | null;
  };

  return {
    sampledSchoolRecords: row.n ?? 0,
    schoolsCompletedPbl: row.comp ?? 0,
    schoolsWithEvidence: row.evid ?? 0,
    totalEnrollment: row.enr ?? 0,
    totalAttendance: row.att ?? 0,
  };
}

export function getGrantPerformance(
  db: SqliteDb,
  grantId: string,
  month?: string
): GrantPerformanceRow[] {
  const whereMonth = month ? 'AND gp.reporting_month = ?' : '';
  const params = month ? [grantId, month] : [grantId];

  const rows = db
    .prepare(
      `SELECT gp.*, g.donor, g.grant_name, g.covered_districts_raw
       FROM grant_performance gp
       JOIN grants g ON g.grant_id = gp.grant_id
       WHERE gp.grant_id = ? ${whereMonth}
       ORDER BY gp.reporting_month`
    )
    .all(...params) as unknown as Array<{
    grant_id: string;
    donor: string;
    grant_name: string;
    covered_districts_raw: string;
    reporting_month: string;
    period_end_date: string;
    report_due_date: string;
    report_status: string;
    reported_sampled_school_records: number;
    reported_schools_completed_pbl: number;
    reported_pbl_completion_rate: number;
    reported_schools_with_evidence: number;
    reported_evidence_submission_rate: number;
    reported_total_enrollment: number;
    reported_total_attendance: number;
    reported_attendance_rate: number;
    reported_risk_status: RiskStatus;
    milestone_summary: string;
    draft_report_text: string;
  }>;

  return rows.map((r) => {
    const recomp = getRecomputedGrantAgg(db, r.grant_id, r.reporting_month);
    const recompCompPct = calculateParticipationPct(
      recomp.schoolsCompletedPbl,
      recomp.sampledSchoolRecords
    );
    const recompEvidPct = calculateEvidencePct(
      recomp.schoolsWithEvidence,
      recomp.sampledSchoolRecords
    );
    const recompAttDenom = calculateAttendanceDenominator(recomp.totalEnrollment, 'all');
    const recompAttPct = calculateAttendancePct(
      recomp.totalAttendance,
      recomp.totalEnrollment,
      'all'
    );
    const recompRisk = classifyRiskRatio(recomp.totalAttendance, recompAttDenom);

    const reconciled =
      recomp.sampledSchoolRecords === r.reported_sampled_school_records &&
      recomp.schoolsCompletedPbl === r.reported_schools_completed_pbl &&
      recomp.schoolsWithEvidence === r.reported_schools_with_evidence &&
      recomp.totalEnrollment === r.reported_total_enrollment &&
      recomp.totalAttendance === r.reported_total_attendance &&
      recompRisk === r.reported_risk_status;

    // MoM movement vs previous month (recomputed from primary PBL)
    const prevMonth = getPreviousMonth(r.reporting_month);
    let compMoM: number | null = null;
    let evidMoM: number | null = null;
    let attMoM: number | null = null;
    if (prevMonth) {
      const prev = getRecomputedGrantAgg(db, r.grant_id, prevMonth);
      compMoM = calculateRateMoM(
        recompCompPct,
        calculateParticipationPct(prev.schoolsCompletedPbl, prev.sampledSchoolRecords)
      ).deltaPp;
      evidMoM = calculateRateMoM(
        recompEvidPct,
        calculateEvidencePct(prev.schoolsWithEvidence, prev.sampledSchoolRecords)
      ).deltaPp;
      attMoM = calculateRateMoM(
        recompAttPct,
        calculateAttendancePct(prev.totalAttendance, prev.totalEnrollment, 'all')
      ).deltaPp;
    }

    const hasDraftContradiction =
      r.reported_risk_status !== 'On Track' &&
      r.draft_report_text.toLowerCase().includes('core indicators are on track');

    return {
      scope: 'grant_reporting',
      grantId: r.grant_id,
      donor: r.donor,
      grantName: r.grant_name,
      reportingMonth: r.reporting_month,
      periodEndDate: r.period_end_date,
      reportDueDate: r.report_due_date,
      reportStatus: r.report_status,
      coveredDistricts: r.covered_districts_raw
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean),
      milestoneSummary: r.milestone_summary,
      sourceDraftReportText: r.draft_report_text,
      sourceDraftTextWarning: hasDraftContradiction
        ? `Static CSV draft_report_text states "Core indicators are on track", which contradicts overall risk "${r.reported_risk_status}" (attendance ${recompAttPct?.toFixed(2)}%). Do not echo verbatim without correction.`
        : null,
      reported: {
        sampledSchoolRecords: r.reported_sampled_school_records,
        schoolsCompletedPbl: r.reported_schools_completed_pbl,
        pblCompletionPct: roundTo(r.reported_pbl_completion_rate * 100, 2),
        schoolsWithEvidence: r.reported_schools_with_evidence,
        evidenceSubmissionPct: roundTo(r.reported_evidence_submission_rate * 100, 2),
        totalEnrollment: r.reported_total_enrollment,
        totalAttendance: r.reported_total_attendance,
        attendancePct: roundTo(r.reported_attendance_rate * 100, 2),
        riskStatus: r.reported_risk_status,
      },
      recomputedFromPbl: {
        sampledSchoolRecords: recomp.sampledSchoolRecords,
        schoolsCompletedPbl: recomp.schoolsCompletedPbl,
        pblCompletionPct: recompCompPct,
        schoolsWithEvidence: recomp.schoolsWithEvidence,
        evidenceSubmissionPct: recompEvidPct,
        evidenceOfParticipatingPct: calculateEvidenceOfParticipatingPct(
          recomp.schoolsWithEvidence,
          recomp.schoolsCompletedPbl
        ),
        totalEnrollment: recomp.totalEnrollment,
        totalAttendance: recomp.totalAttendance,
        attendanceDenominator: recompAttDenom,
        attendancePct: recompAttPct,
        riskStatus: recompRisk,
      },
      reconciled,
      indicatorRisks: {
        completion: classifyRiskPct(recompCompPct),
        evidence: classifyRiskPct(recompEvidPct),
        attendance: recompRisk,
      },
      riskDriver: buildRiskDriverExplanation({
        participationPct: recompCompPct,
        evidencePct: recompEvidPct,
        attendancePct: recompAttPct,
        overallRisk: recompRisk,
      }),
      mom: {
        previousMonth: prevMonth,
        completionPp: compMoM,
        evidencePp: evidMoM,
        attendancePp: attMoM,
      },
    };
  });
}

export function getGrantFinance(
  db: SqliteDb,
  grantId: string,
  month?: string
): GrantFinanceResponse[] {
  const grant = db
    .prepare(
      `SELECT grant_id, donor, grant_name, period_start, period_end
       FROM grants WHERE grant_id = ?`
    )
    .get(grantId) as
    | {
        grant_id: string;
        donor: string;
        grant_name: string;
        period_start: string;
        period_end: string;
      }
    | undefined;

  if (!grant) return [];

  const targetMonths = month
    ? [month]
    : (
        db
          .prepare(
            `SELECT DISTINCT reporting_month FROM grant_finance
             WHERE grant_id = ? ORDER BY reporting_month`
          )
          .all(grantId) as unknown as Array<{ reporting_month: string }>
      ).map((r) => r.reporting_month);

  return targetMonths
    .map((m) => {
      const rows = db
        .prepare(
          `SELECT * FROM grant_finance
           WHERE grant_id = ? AND reporting_month = ?
           ORDER BY budget_line`
        )
        .all(grantId, m) as unknown as Array<{
        budget_line: string;
        approved_budget_units: number;
        monthly_utilized_units: number;
        reported_cumulative_utilized_units: number;
        recomputed_cumulative_utilized_units: number;
        cumulative_unit_diff: number;
        reported_cumulative_utilization_rate: number;
        recomputed_cumulative_utilization_rate: number | null;
        rate_rounding_diff: number | null;
        has_unit_drift: number;
        has_rate_rounding_drift: number;
        finance_note: string;
      }>;

      if (rows.length === 0) return null;

      const lines: GrantFinanceLine[] = rows.map((r) => ({
        budgetLine: r.budget_line,
        approvedBudgetUnits: r.approved_budget_units,
        monthlyUtilizedUnits: r.monthly_utilized_units,
        reportedCumulativeUtilizedUnits: r.reported_cumulative_utilized_units,
        recomputedCumulativeUtilizedUnits: r.recomputed_cumulative_utilized_units,
        cumulativeUnitDiff: r.cumulative_unit_diff,
        reportedCumulativeUtilizationPct: roundTo(
          r.reported_cumulative_utilization_rate * 100,
          2
        ),
        recomputedCumulativeUtilizationPct:
          r.recomputed_cumulative_utilization_rate !== null
            ? roundTo(r.recomputed_cumulative_utilization_rate * 100, 2)
            : null,
        rateRoundingDiffPp:
          r.rate_rounding_diff !== null ? roundTo(r.rate_rounding_diff * 100, 2) : null,
        hasUnitDrift: r.has_unit_drift === 1,
        hasRateRoundingDrift: r.has_rate_rounding_drift === 1,
        financeNote: r.finance_note,
      }));

      const approvedTotal = lines.reduce((s, l) => s + l.approvedBudgetUnits, 0);
      const monthlyTotal = lines.reduce((s, l) => s + l.monthlyUtilizedUnits, 0);
      const reportedCumTotal = lines.reduce(
        (s, l) => s + l.reportedCumulativeUtilizedUnits,
        0
      );
      const recomputedCumTotal = lines.reduce(
        (s, l) => s + l.recomputedCumulativeUtilizedUnits,
        0
      );
      const weightedUtilPct = calculateWeightedUtilizationPct(
        reportedCumTotal,
        approvedTotal
      );
      const unweightedAvgLinePct =
        lines.length > 0
          ? roundTo(
              lines.reduce((s, l) => s + l.reportedCumulativeUtilizationPct, 0) /
                lines.length,
              2
            )
          : null;

      const idx = MONTHS_ORDERED.indexOf(m as (typeof MONTHS_ORDERED)[number]);
      const monthIndex = idx >= 0 ? idx + 1 : 1;

      return {
        scope: 'grant_reporting' as const,
        grantId: grant.grant_id,
        donor: grant.donor,
        grantName: grant.grant_name,
        reportingMonth: m,
        periodStart: grant.period_start,
        periodEnd: grant.period_end,
        totals: {
          approvedBudgetUnits: approvedTotal,
          monthlyUtilizedUnits: monthlyTotal,
          reportedCumulativeUtilizedUnits: reportedCumTotal,
          recomputedCumulativeUtilizedUnits: recomputedCumTotal,
          remainingUnits: approvedTotal - reportedCumTotal,
          weightedUtilizationPct: weightedUtilPct,
          unweightedAvgLinePct,
          unitDriftLineCount: lines.filter((l) => l.hasUnitDrift).length,
          rateRoundingDriftLineCount: lines.filter((l) => l.hasRateRoundingDrift).length,
        },
        pacing: calculateBudgetPacing(monthIndex, MONTHS_ORDERED.length, weightedUtilPct),
        lines,
      };
    })
    .filter((item): item is GrantFinanceResponse => item !== null);
}

export function getGrantEvidence(
  db: SqliteDb,
  options: { grantId?: string; month?: string }
): {
  scope: 'grant_reporting';
  count: number;
  emptyMonthMessage: string | null;
  items: EvidenceMediaItem[];
} {
  const clauses: string[] = [];
  const params: string[] = [];

  if (options.grantId) {
    clauses.push('grant_id = ?');
    params.push(options.grantId);
  }
  if (options.month) {
    clauses.push('reporting_month = ?');
    params.push(options.month);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT * FROM evidence_media
       ${whereSql}
       ORDER BY grant_id, reporting_month, record_id`
    )
    .all(...params) as unknown as Array<{
    record_id: string;
    record_type: string;
    grant_id: string;
    donor: string;
    reporting_month: string;
    district: string;
    scope_level: 'district' | 'grant_group';
    title: string;
    summary_or_caption: string;
    file_name: string;
    relative_path: string;
    usage_note: string;
    asset_exists: number;
    file_size_bytes: number;
  }>;

  const items: EvidenceMediaItem[] = rows.map((r) => ({
    recordId: r.record_id,
    recordType: r.record_type,
    grantId: r.grant_id,
    donor: r.donor,
    reportingMonth: r.reporting_month,
    district: r.district,
    scopeLevel: r.scope_level,
    schoolMappingNote:
      r.scope_level === 'grant_group'
        ? 'Grant-wide synthetic asset ("District Group"); not linked to any individual district or school.'
        : `Linked to ${r.district} at grant-month level; not mapped to an individual school_code.`,
    title: r.title,
    summaryOrCaption: r.summary_or_caption,
    fileName: r.file_name,
    relativePath: r.relative_path,
    imageUrl: r.asset_exists === 1 ? `/api/evidence/files/${encodeURIComponent(r.file_name)}` : null,
    assetExists: r.asset_exists === 1,
    fileSizeBytes: r.file_size_bytes,
    usageNote: r.usage_note,
    isSynthetic: true,
  }));

  const emptyMonthMessage =
    items.length === 0
      ? 'No evidence or media assets are indexed for the selected grant and reporting month. No synthetic assets have been fabricated.'
      : null;

  return {
    scope: 'grant_reporting',
    count: items.length,
    emptyMonthMessage,
    items,
  };
}
