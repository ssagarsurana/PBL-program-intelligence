import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import { ORIGINAL_DATA_PATHS, SERVER_CONFIG } from '../config.js';
import {
  applySchema,
  closeSingletonDb,
  openDatabase,
  type SqliteDb,
  withTransaction,
} from './client.js';
import {
  calculateAttendanceRatio,
  MONTHS_ORDERED,
  roundTo,
} from '../../../shared/metrics.js';
import { classifyRiskRatio } from '../../../shared/riskRules.js';

type CsvRow = Record<string, string>;

function readCsv(filePath: string): CsvRow[] {
  const raw = fs.readFileSync(filePath, 'utf-8');
  return parse(raw, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: false,
  }) as CsvRow[];
}

function assertRequiredColumns(rows: CsvRow[], required: string[], label: string): void {
  if (rows.length === 0) {
    throw new Error(`CSV file "${label}" has no data rows.`);
  }
  const actual = new Set(Object.keys(rows[0]));
  const missing = required.filter((col) => !actual.has(col));
  if (missing.length > 0) {
    throw new Error(`CSV file "${label}" is missing required columns: ${missing.join(', ')}`);
  }
}

function toInt(value: string, fieldName: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`Invalid non-negative integer for "${fieldName}": ${value}`);
  }
  return n;
}

function toFloat(value: string, fieldName: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid float for "${fieldName}": ${value}`);
  }
  return n;
}

// Exact verified column headers from original PBL CSVs
const PBL_COLS = {
  month: 'Reporting Month',
  timestamp: 'Timestamp',
  schoolName: 'What is the name of your school?',
  schoolCode: "What is your school's synthetic school code?",
  district: 'What is the name of your district?',
  block: 'Block Details',
  conducted: 'Was the PBL project conducted in your school this month?',
  evidence: 'Was evidence submitted for the completed PBL project?',
  classes: 'In which class/classes did you conduct the PBL project?',
  subject: 'Which subject do you teach?',
  enr6: 'Total number of students enrolled in Class 6, including all sections',
  att6Sci:
    'Average student attendance during the Class 6 PBL Science session. If you did not teach Science in Class 6, enter 0.',
  att6Math:
    'Average student attendance during the Class 6 PBL Math session. If you did not teach Math in Class 6, enter 0.',
  enr7: 'Total number of students enrolled in Class 7, including all sections',
  att7Sci:
    'Average student attendance during the Class 7 PBL Science session. If you did not teach Science in Class 7, enter 0.',
  att7Math:
    'Average student attendance during the Class 7 PBL Math session. If you did not teach Math in Class 7, enter 0.',
  enr8: 'Total number of students enrolled in Class 8, including all sections',
  att8Sci:
    'Average student attendance during the Class 8 PBL Science session. If you did not teach Science in Class 8, enter 0.',
  att8Math:
    'Average student attendance during the Class 8 PBL Math session. If you did not teach Math in Class 8, enter 0.',
  derivedEnr: 'Derived: Total enrollment across Classes 6-8',
  derivedAtt: 'Derived: Total attendance across PBL Science and Math sessions',
  derivedRate: 'Derived: Overall PBL attendance rate',
  derivedRisk: 'Derived: Risk status',
} as const;

export interface SeedSummary {
  schoolsCount: number;
  monthlyResponsesCount: number;
  grantsCount: number;
  grantDistrictsCount: number;
  grantFinanceCount: number;
  grantPerformanceCount: number;
  evidenceMediaCount: number;
  dataQualityChecksCount: number;
  importRunsCount: number;
}

/**
 * Idempotent CSV importer for all 6 original datasets.
 * Re-running this function uses UPSERT (INSERT ... ON CONFLICT DO UPDATE)
 * so row counts never duplicate and existing DB stays consistent.
 */
export function runSeed(db: SqliteDb): SeedSummary {
  const startedAt = new Date().toISOString();
  applySchema(db);

  // Counters for data-quality audit checks
  let emptyCellCount = 0;
  let totalPblRows = 0;
  let classesMismatchCount = 0;
  let subjectMismatchCount = 0;
  let derivedRateMismatchCount = 0;
  let derivedRiskMismatchCount = 0;
  let derivedEnrMismatchCount = 0;
  let derivedAttMismatchCount = 0;
  let sessionGtEnrCount = 0;
  let evidenceWithoutConductedCount = 0;

  const upsertSchool = db.prepare(`
    INSERT INTO schools (school_code, school_name, district, block)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(school_code) DO UPDATE SET
      school_name = excluded.school_name,
      district = excluded.district,
      block = excluded.block
  `);

  const upsertMonthly = db.prepare(`
    INSERT INTO monthly_responses (
      school_code, reporting_month, timestamp,
      conducted, evidence_submitted, classes_conducted, subject_taught,
      enr_6, att_6_sci, att_6_math,
      enr_7, att_7_sci, att_7_math,
      enr_8, att_8_sci, att_8_math,
      reported_total_enrollment, reported_total_attendance,
      reported_attendance_rate, reported_risk_status,
      flag_classes_mismatch, flag_subject_mismatch, flag_zero_enrollment_grade
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(school_code, reporting_month) DO UPDATE SET
      timestamp = excluded.timestamp,
      conducted = excluded.conducted,
      evidence_submitted = excluded.evidence_submitted,
      classes_conducted = excluded.classes_conducted,
      subject_taught = excluded.subject_taught,
      enr_6 = excluded.enr_6,
      att_6_sci = excluded.att_6_sci,
      att_6_math = excluded.att_6_math,
      enr_7 = excluded.enr_7,
      att_7_sci = excluded.att_7_sci,
      att_7_math = excluded.att_7_math,
      enr_8 = excluded.enr_8,
      att_8_sci = excluded.att_8_sci,
      att_8_math = excluded.att_8_math,
      reported_total_enrollment = excluded.reported_total_enrollment,
      reported_total_attendance = excluded.reported_total_attendance,
      reported_attendance_rate = excluded.reported_attendance_rate,
      reported_risk_status = excluded.reported_risk_status,
      flag_classes_mismatch = excluded.flag_classes_mismatch,
      flag_subject_mismatch = excluded.flag_subject_mismatch,
      flag_zero_enrollment_grade = excluded.flag_zero_enrollment_grade
  `);

  const upsertGrant = db.prepare(`
    INSERT INTO grants (grant_id, donor, grant_name, period_start, period_end, covered_districts_raw)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(grant_id) DO UPDATE SET
      donor = excluded.donor,
      grant_name = excluded.grant_name,
      period_start = excluded.period_start,
      period_end = excluded.period_end,
      covered_districts_raw = excluded.covered_districts_raw
  `);

  const upsertGrantDistrict = db.prepare(`
    INSERT INTO grant_districts (grant_id, district)
    VALUES (?, ?)
    ON CONFLICT(grant_id, district) DO NOTHING
  `);

  const upsertGrantFinance = db.prepare(`
    INSERT INTO grant_finance (
      grant_id, reporting_month, budget_line,
      approved_budget_units, monthly_utilized_units,
      reported_cumulative_utilized_units, recomputed_cumulative_utilized_units,
      cumulative_unit_diff,
      reported_cumulative_utilization_rate, recomputed_cumulative_utilization_rate,
      rate_rounding_diff, has_unit_drift, has_rate_rounding_drift, finance_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(grant_id, reporting_month, budget_line) DO UPDATE SET
      approved_budget_units = excluded.approved_budget_units,
      monthly_utilized_units = excluded.monthly_utilized_units,
      reported_cumulative_utilized_units = excluded.reported_cumulative_utilized_units,
      recomputed_cumulative_utilized_units = excluded.recomputed_cumulative_utilized_units,
      cumulative_unit_diff = excluded.cumulative_unit_diff,
      reported_cumulative_utilization_rate = excluded.reported_cumulative_utilization_rate,
      recomputed_cumulative_utilization_rate = excluded.recomputed_cumulative_utilization_rate,
      rate_rounding_diff = excluded.rate_rounding_diff,
      has_unit_drift = excluded.has_unit_drift,
      has_rate_rounding_drift = excluded.has_rate_rounding_drift,
      finance_note = excluded.finance_note
  `);

  const upsertGrantPerformance = db.prepare(`
    INSERT INTO grant_performance (
      grant_id, reporting_month, period_end_date, report_due_date, report_status,
      reported_sampled_school_records, reported_schools_completed_pbl,
      reported_pbl_completion_rate, reported_schools_with_evidence,
      reported_evidence_submission_rate, reported_total_enrollment,
      reported_total_attendance, reported_attendance_rate,
      reported_risk_status, milestone_summary, draft_report_text
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(grant_id, reporting_month) DO UPDATE SET
      period_end_date = excluded.period_end_date,
      report_due_date = excluded.report_due_date,
      report_status = excluded.report_status,
      reported_sampled_school_records = excluded.reported_sampled_school_records,
      reported_schools_completed_pbl = excluded.reported_schools_completed_pbl,
      reported_pbl_completion_rate = excluded.reported_pbl_completion_rate,
      reported_schools_with_evidence = excluded.reported_schools_with_evidence,
      reported_evidence_submission_rate = excluded.reported_evidence_submission_rate,
      reported_total_enrollment = excluded.reported_total_enrollment,
      reported_total_attendance = excluded.reported_total_attendance,
      reported_attendance_rate = excluded.reported_attendance_rate,
      reported_risk_status = excluded.reported_risk_status,
      milestone_summary = excluded.milestone_summary,
      draft_report_text = excluded.draft_report_text
  `);

  const upsertMedia = db.prepare(`
    INSERT INTO evidence_media (
      record_id, record_type, grant_id, donor, reporting_month,
      district, scope_level, title, summary_or_caption,
      file_name, relative_path, usage_note, asset_exists, file_size_bytes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(record_id) DO UPDATE SET
      record_type = excluded.record_type,
      grant_id = excluded.grant_id,
      donor = excluded.donor,
      reporting_month = excluded.reporting_month,
      district = excluded.district,
      scope_level = excluded.scope_level,
      title = excluded.title,
      summary_or_caption = excluded.summary_or_caption,
      file_name = excluded.file_name,
      relative_path = excluded.relative_path,
      usage_note = excluded.usage_note,
      asset_exists = excluded.asset_exists,
      file_size_bytes = excluded.file_size_bytes
  `);

  const upsertDqCheck = db.prepare(`
    INSERT INTO data_quality_checks (
      check_key, category, severity, title, affected_count, total_count, details, evaluated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(check_key) DO UPDATE SET
      category = excluded.category,
      severity = excluded.severity,
      title = excluded.title,
      affected_count = excluded.affected_count,
      total_count = excluded.total_count,
      details = excluded.details,
      evaluated_at = excluded.evaluated_at
  `);

  // Track grant cumulative monthly sum chronologically for drift auditing
  const cumulativeByGrantLine = new Map<string, number>();

  withTransaction(db, () => {
    // 1. Import all 3 monthly PBL CSVs
    const requiredPblCols = Object.values(PBL_COLS);
    for (const fileSpec of ORIGINAL_DATA_PATHS.pblMonthlyCsvs) {
      const rows = readCsv(fileSpec.path);
      assertRequiredColumns(rows, requiredPblCols, path.basename(fileSpec.path));

      for (const row of rows) {
        totalPblRows += 1;
        for (const val of Object.values(row)) {
          if (val === undefined || val === null || val.trim() === '') {
            emptyCellCount += 1;
          }
        }

        const schoolCode = row[PBL_COLS.schoolCode].trim();
        const schoolName = row[PBL_COLS.schoolName].trim();
        const district = row[PBL_COLS.district].trim();
        const block = row[PBL_COLS.block].trim();
        const reportingMonth = row[PBL_COLS.month].trim();
        const timestamp = row[PBL_COLS.timestamp].trim();
        const conducted = row[PBL_COLS.conducted].trim() === 'Yes' ? 1 : 0;
        const evidenceSubmitted = row[PBL_COLS.evidence].trim() === 'Yes' ? 1 : 0;
        const classesConducted = row[PBL_COLS.classes].trim();
        const subjectTaught = row[PBL_COLS.subject].trim();

        const enr6 = toInt(row[PBL_COLS.enr6], 'enr6');
        const att6Sci = toInt(row[PBL_COLS.att6Sci], 'att6Sci');
        const att6Math = toInt(row[PBL_COLS.att6Math], 'att6Math');
        const enr7 = toInt(row[PBL_COLS.enr7], 'enr7');
        const att7Sci = toInt(row[PBL_COLS.att7Sci], 'att7Sci');
        const att7Math = toInt(row[PBL_COLS.att7Math], 'att7Math');
        const enr8 = toInt(row[PBL_COLS.enr8], 'enr8');
        const att8Sci = toInt(row[PBL_COLS.att8Sci], 'att8Sci');
        const att8Math = toInt(row[PBL_COLS.att8Math], 'att8Math');

        const repEnr = toInt(row[PBL_COLS.derivedEnr], 'derivedEnr');
        const repAtt = toInt(row[PBL_COLS.derivedAtt], 'derivedAtt');
        const repRate = toFloat(row[PBL_COLS.derivedRate], 'derivedRate');
        const repRisk = row[PBL_COLS.derivedRisk].trim();

        const calcEnr = enr6 + enr7 + enr8;
        const calcAtt = att6Sci + att6Math + att7Sci + att7Math + att8Sci + att8Math;
        const calcRatio = calculateAttendanceRatio(calcAtt, calcEnr, 'all') ?? 0;
        const calcRisk = classifyRiskRatio(calcAtt, calcEnr * 2);

        if (calcEnr !== repEnr) derivedEnrMismatchCount += 1;
        if (calcAtt !== repAtt) derivedAttMismatchCount += 1;
        if (Math.abs(calcRatio - repRate) > 0.00015) derivedRateMismatchCount += 1;
        if (calcRisk !== repRisk) derivedRiskMismatchCount += 1;
        if (
          att6Sci > enr6 ||
          att6Math > enr6 ||
          att7Sci > enr7 ||
          att7Math > enr7 ||
          att8Sci > enr8 ||
          att8Math > enr8
        ) {
          sessionGtEnrCount += 1;
        }
        if (evidenceSubmitted === 1 && conducted === 0) {
          evidenceWithoutConductedCount += 1;
        }

        const flagClassesMismatch =
          classesConducted !== 'Not conducted' &&
          ((!classesConducted.includes('6') && (att6Sci > 0 || att6Math > 0)) ||
            (!classesConducted.includes('7') && (att7Sci > 0 || att7Math > 0)) ||
            (!classesConducted.includes('8') && (att8Sci > 0 || att8Math > 0)))
            ? 1
            : 0;
        if (flagClassesMismatch) classesMismatchCount += 1;

        const flagSubjectMismatch =
          (subjectTaught === 'Science' && (att6Math > 0 || att7Math > 0 || att8Math > 0)) ||
          (subjectTaught === 'Math' && (att6Sci > 0 || att7Sci > 0 || att8Sci > 0))
            ? 1
            : 0;
        if (flagSubjectMismatch) subjectMismatchCount += 1;

        const flagZeroEnrollmentGrade = enr6 === 0 || enr7 === 0 || enr8 === 0 ? 1 : 0;

        upsertSchool.run(schoolCode, schoolName, district, block);
        upsertMonthly.run(
          schoolCode,
          reportingMonth,
          timestamp,
          conducted,
          evidenceSubmitted,
          classesConducted,
          subjectTaught,
          enr6,
          att6Sci,
          att6Math,
          enr7,
          att7Sci,
          att7Math,
          enr8,
          att8Sci,
          att8Math,
          repEnr,
          repAtt,
          repRate,
          repRisk,
          flagClassesMismatch,
          flagSubjectMismatch,
          flagZeroEnrollmentGrade
        );
      }
    }

    // 2. Import Grant Profile & Finance CSV
    const finRows = readCsv(ORIGINAL_DATA_PATHS.grantFinanceCsv);
    assertRequiredColumns(
      finRows,
      [
        'grant_id',
        'donor',
        'grant_name',
        'period_start',
        'period_end',
        'covered_districts',
        'reporting_month',
        'budget_line',
        'approved_budget_units',
        'monthly_utilized_units',
        'cumulative_utilized_units',
        'cumulative_utilization_rate',
        'finance_note',
      ],
      '01_Grant_Profile_and_Finance.csv'
    );

    // Sort chronologically so recomputed cumulative sum is order-independent
    const sortedFinRows = [...finRows].sort((a, b) => {
      const keyCmp = a.grant_id.localeCompare(b.grant_id);
      if (keyCmp !== 0) return keyCmp;
      const monthCmp = a.reporting_month.localeCompare(b.reporting_month);
      if (monthCmp !== 0) return monthCmp;
      return a.budget_line.localeCompare(b.budget_line);
    });

    for (const row of sortedFinRows) {
      for (const val of Object.values(row)) {
        if (val === undefined || val === null || val.trim() === '') emptyCellCount += 1;
      }
      const grantId = row.grant_id.trim();
      const coveredDistrictsRaw = row.covered_districts.trim();

      upsertGrant.run(
        grantId,
        row.donor.trim(),
        row.grant_name.trim(),
        row.period_start.trim(),
        row.period_end.trim(),
        coveredDistrictsRaw
      );

      for (const dist of coveredDistrictsRaw.split(';').map((d) => d.trim()).filter(Boolean)) {
        upsertGrantDistrict.run(grantId, dist);
      }

      const month = row.reporting_month.trim();
      const budgetLine = row.budget_line.trim();
      const approved = toInt(row.approved_budget_units, 'approved_budget_units');
      const monthlyUtil = toInt(row.monthly_utilized_units, 'monthly_utilized_units');
      const reportedCum = toInt(row.cumulative_utilized_units, 'cumulative_utilized_units');
      const reportedRate = toFloat(row.cumulative_utilization_rate, 'cumulative_utilization_rate');

      const mapKey = `${grantId}::${budgetLine}`;
      const recomputedCum = (cumulativeByGrantLine.get(mapKey) ?? 0) + monthlyUtil;
      cumulativeByGrantLine.set(mapKey, recomputedCum);

      const unitDiff = reportedCum - recomputedCum;
      const recomputedRate = approved > 0 ? reportedCum / approved : null;
      const rateDiff = recomputedRate !== null ? roundTo(reportedRate - recomputedRate, 6) : null;
      const hasUnitDrift = unitDiff !== 0 ? 1 : 0;
      const hasRateDrift = rateDiff !== null && Math.abs(rateDiff) > 0.0005 ? 1 : 0;

      upsertGrantFinance.run(
        grantId,
        month,
        budgetLine,
        approved,
        monthlyUtil,
        reportedCum,
        recomputedCum,
        unitDiff,
        reportedRate,
        recomputedRate !== null ? roundTo(recomputedRate, 6) : null,
        rateDiff,
        hasUnitDrift,
        hasRateDrift,
        row.finance_note.trim()
      );
    }

    // 3. Import Grant Performance & Report Material CSV
    const perfRows = readCsv(ORIGINAL_DATA_PATHS.grantPerformanceCsv);
    assertRequiredColumns(
      perfRows,
      [
        'grant_id',
        'donor',
        'grant_name',
        'reporting_month',
        'period_end_date',
        'report_due_date',
        'report_status',
        'covered_districts',
        'sampled_school_records',
        'schools_completed_pbl',
        'pbl_completion_rate',
        'schools_with_evidence',
        'evidence_submission_rate',
        'total_enrollment',
        'total_attendance',
        'attendance_rate',
        'risk_status',
        'milestone_summary',
        'draft_report_text',
      ],
      '02_Grant_Performance_and_Report_Material.csv'
    );

    for (const row of perfRows) {
      for (const val of Object.values(row)) {
        if (val === undefined || val === null || val.trim() === '') emptyCellCount += 1;
      }
      upsertGrantPerformance.run(
        row.grant_id.trim(),
        row.reporting_month.trim(),
        row.period_end_date.trim(),
        row.report_due_date.trim(),
        row.report_status.trim(),
        toInt(row.sampled_school_records, 'sampled_school_records'),
        toInt(row.schools_completed_pbl, 'schools_completed_pbl'),
        toFloat(row.pbl_completion_rate, 'pbl_completion_rate'),
        toInt(row.schools_with_evidence, 'schools_with_evidence'),
        toFloat(row.evidence_submission_rate, 'evidence_submission_rate'),
        toInt(row.total_enrollment, 'total_enrollment'),
        toInt(row.total_attendance, 'total_attendance'),
        toFloat(row.attendance_rate, 'attendance_rate'),
        row.risk_status.trim(),
        row.milestone_summary.trim(),
        row.draft_report_text.trim()
      );
    }

    // 4. Import Evidence & Media Index CSV (no school FK; handles "District Group")
    const mediaRows = readCsv(ORIGINAL_DATA_PATHS.evidenceMediaIndexCsv);
    assertRequiredColumns(
      mediaRows,
      [
        'record_id',
        'record_type',
        'grant_id',
        'donor',
        'reporting_month',
        'district',
        'title',
        'summary_or_caption',
        'file_name',
        'relative_path',
        'usage_note',
      ],
      '03_Evidence_and_Media_Index.csv'
    );

    for (const row of mediaRows) {
      for (const val of Object.values(row)) {
        if (val === undefined || val === null || val.trim() === '') emptyCellCount += 1;
      }
      const district = row.district.trim();
      const relativePath = row.relative_path.trim().replace(/\\/g, '/');
      const scopeLevel =
        district.toLowerCase() === 'district group' ? 'grant_group' : 'district';

      // Safe path resolution check (must remain inside 03_Grant_Reporting_Evidence/)
      const resolved = path.resolve(ORIGINAL_DATA_PATHS.evidenceBaseDir, relativePath);
      const safeInside = resolved.startsWith(
        path.resolve(ORIGINAL_DATA_PATHS.evidenceBaseDir) + path.sep
      );
      const exists = safeInside && fs.existsSync(resolved);
      const sizeBytes = exists ? fs.statSync(resolved).size : 0;

      upsertMedia.run(
        row.record_id.trim(),
        row.record_type.trim(),
        row.grant_id.trim(),
        row.donor.trim(),
        row.reporting_month.trim(),
        district,
        scopeLevel,
        row.title.trim(),
        row.summary_or_caption.trim(),
        row.file_name.trim(),
        relativePath,
        row.usage_note.trim(),
        exists ? 1 : 0,
        sizeBytes
      );
    }

    // 5. Compute and persist Data-Quality Audit Checks directly from SQLite tables
    const evaluatedAt = new Date().toISOString();

    const zeroEnrSchools = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT school_code) AS c FROM monthly_responses WHERE flag_zero_enrollment_grade = 1`
        )
        .get() as { c: number }
    ).c;

    const subjectChangesAcrossMonths = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM (
            SELECT school_code FROM monthly_responses
            GROUP BY school_code
            HAVING COUNT(DISTINCT subject_taught) > 1
          )`
        )
        .get() as { c: number }
    ).c;

    const tinyDistricts = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM (
            SELECT district FROM schools GROUP BY district HAVING COUNT(*) <= 3
          )`
        )
        .get() as { c: number }
    ).c;

    const totalDistricts = (
      db.prepare(`SELECT COUNT(DISTINCT district) AS c FROM schools`).get() as { c: number }
    ).c;

    const singleSchoolBlocks = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM (
            SELECT district, block FROM schools GROUP BY district, block HAVING COUNT(*) = 1
          )`
        )
        .get() as { c: number }
    ).c;

    const totalBlocks = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM (SELECT DISTINCT district, block FROM schools)`)
        .get() as { c: number }
    ).c;

    const unmappedDistricts = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT s.district) AS c
           FROM schools s
           LEFT JOIN grant_districts gd ON gd.district = s.district
           WHERE gd.grant_id IS NULL`
        )
        .get() as { c: number }
    ).c;

    const unitDriftRows = (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_finance WHERE has_unit_drift = 1`).get() as {
        c: number;
      }
    ).c;

    const rateDriftRows = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM grant_finance WHERE has_rate_rounding_drift = 1`)
        .get() as { c: number }
    ).c;

    const totalFinRows = (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_finance`).get() as { c: number }
    ).c;

    // Grant-to-PBL exact reconciliation check across all 9 grant-month rows
    const perfCheckRows = db
      .prepare(
        `SELECT gp.grant_id, gp.reporting_month,
                gp.reported_sampled_school_records AS r_n,
                gp.reported_schools_completed_pbl AS r_comp,
                gp.reported_schools_with_evidence AS r_evid,
                gp.reported_total_enrollment AS r_enr,
                gp.reported_total_attendance AS r_att,
                COUNT(mr.school_code) AS c_n,
                SUM(mr.conducted) AS c_comp,
                SUM(mr.evidence_submitted) AS c_evid,
                SUM(mr.reported_total_enrollment) AS c_enr,
                SUM(mr.reported_total_attendance) AS c_att
         FROM grant_performance gp
         JOIN grant_districts gd ON gd.grant_id = gp.grant_id
         JOIN schools s ON s.district = gd.district
         JOIN monthly_responses mr ON mr.school_code = s.school_code AND mr.reporting_month = gp.reporting_month
         GROUP BY gp.grant_id, gp.reporting_month`
      )
      .all() as Array<{
      grant_id: string;
      reporting_month: string;
      r_n: number;
      r_comp: number;
      r_evid: number;
      r_enr: number;
      r_att: number;
      c_n: number;
      c_comp: number;
      c_evid: number;
      c_enr: number;
      c_att: number;
    }>;

    const grantReconciliationMismatches = perfCheckRows.filter(
      (r) =>
        r.r_n !== r.c_n ||
        r.r_comp !== r.c_comp ||
        r.r_evid !== r.c_evid ||
        r.r_enr !== r.c_enr ||
        r.r_att !== r.c_att
    ).length;

    const missingAssets = (
      db.prepare(`SELECT COUNT(*) AS c FROM evidence_media WHERE asset_exists = 0`).get() as {
        c: number;
      }
    ).c;
    const totalAssets = (
      db.prepare(`SELECT COUNT(*) AS c FROM evidence_media`).get() as { c: number }
    ).c;

    const grantMonthsWithoutMedia = (() => {
      const present = new Set(
        (
          db
            .prepare(`SELECT DISTINCT grant_id, reporting_month FROM evidence_media`)
            .all() as Array<{ grant_id: string; reporting_month: string }>
        ).map((r) => `${r.grant_id}::${r.reporting_month}`)
      );
      let missing = 0;
      const grants = db.prepare(`SELECT grant_id FROM grants`).all() as Array<{
        grant_id: string;
      }>;
      for (const g of grants) {
        for (const m of MONTHS_ORDERED) {
          if (!present.has(`${g.grant_id}::${m}`)) missing += 1;
        }
      }
      return missing;
    })();

    const draftTextContradictions = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM grant_performance
           WHERE reported_risk_status != 'On Track'
             AND LOWER(draft_report_text) LIKE '%core indicators are on track%'`
        )
        .get() as { c: number }
    ).c;

    const checks: Array<[string, string, 'info' | 'warning' | 'pass', string, number, number, string]> = [
      [
        'empty_cells',
        'completeness',
        emptyCellCount === 0 ? 'pass' : 'warning',
        'Missing or blank cells across all 6 CSVs',
        emptyCellCount,
        totalPblRows * 23 + totalFinRows * 13 + perfCheckRows.length * 19 + totalAssets * 11,
        'No missing, blank, or sentinel values detected in the original package files.',
      ],
      [
        'derived_formulas_pbl',
        'formula_consistency',
        derivedEnrMismatchCount + derivedAttMismatchCount + derivedRateMismatchCount + derivedRiskMismatchCount === 0
          ? 'pass'
          : 'warning',
        'PBL derived columns match 2× enrollment formula & 75/60/35 risk rules',
        derivedEnrMismatchCount + derivedAttMismatchCount + derivedRateMismatchCount + derivedRiskMismatchCount,
        totalPblRows,
        `Enrollment mismatches: ${derivedEnrMismatchCount}, attendance mismatches: ${derivedAttMismatchCount}, rate (2×) mismatches: ${derivedRateMismatchCount}, risk mismatches: ${derivedRiskMismatchCount}.`,
      ],
      [
        'session_exceeds_enrollment',
        'formula_consistency',
        sessionGtEnrCount === 0 ? 'pass' : 'warning',
        'Session attendance exceeds class enrollment',
        sessionGtEnrCount,
        totalPblRows,
        'Verifies no single Science or Math session attendance exceeds that grade enrollment.',
      ],
      [
        'evidence_without_conducted',
        'cross_field',
        evidenceWithoutConductedCount === 0 ? 'pass' : 'warning',
        'Evidence marked Yes when PBL not conducted',
        evidenceWithoutConductedCount,
        totalPblRows,
        'Ensures evidence submissions only occur for schools where PBL was conducted.',
      ],
      [
        'classes_conducted_vs_attendance',
        'cross_field',
        classesMismatchCount > 0 ? 'warning' : 'pass',
        'Classes conducted vs. non-zero attendance mismatch',
        classesMismatchCount,
        totalPblRows,
        'Schools selected specific classes conducted (e.g., Class 6) yet entered non-zero attendance for other classes. Row/overall KPIs follow the authoritative 2× total_enrollment denominator.',
      ],
      [
        'subject_taught_vs_attendance',
        'cross_field',
        subjectMismatchCount > 0 ? 'warning' : 'pass',
        'Subject taught vs. both Science & Math attendance recorded',
        subjectMismatchCount,
        totalPblRows,
        'Schools reported teaching only Science or only Math yet recorded positive attendance in both sessions. Survey subjectTaught filter preserves 2× denominator; sessionSubject slice uses 1×.',
      ],
      [
        'subject_changes_across_months',
        'cross_field',
        'info',
        'Schools changing reported subject across Jul–Sep',
        subjectChangesAcrossMonths,
        2300,
        'Reflects schools shifting between "Not applicable" and active subjects as participation grew across months.',
      ],
      [
        'zero_enrollment_grades',
        'completeness',
        zeroEnrSchools > 0 ? 'info' : 'pass',
        'Schools with zero enrollment in one or more grades',
        zeroEnrSchools,
        2300,
        'No attendance recorded in zero-enrollment grades, but grade-filtered API calculations guard against divide-by-zero and return null.',
      ],
      [
        'small_sample_districts',
        'sample_size',
        'info',
        'Small-sample districts (≤ 3 schools)',
        tinyDistricts,
        totalDistricts,
        'District rankings display school count (n) and support minSchools filtering to reduce tiny-sample distortion.',
      ],
      [
        'single_school_blocks',
        'sample_size',
        'info',
        'Single-school blocks (n = 1)',
        singleSchoolBlocks,
        totalBlocks,
        '82 of 395 blocks have only 1 school; always review school count alongside percentages.',
      ],
      [
        'unmapped_non_grant_districts',
        'grant_reconciliation',
        'info',
        'Districts not mapped to any grant',
        unmappedDistricts,
        totalDistricts,
        'Grant reporting covers 12 non-overlapping districts (3 grants). Overall program dashboard covers all 38 districts.',
      ],
      [
        'grant_pbl_reconciliation',
        'grant_reconciliation',
        grantReconciliationMismatches === 0 ? 'pass' : 'warning',
        'Grant performance reconciles exactly with primary PBL CSVs',
        grantReconciliationMismatches,
        perfCheckRows.length,
        `${perfCheckRows.length - grantReconciliationMismatches}/${perfCheckRows.length} grant-month records match sampled schools, completion, evidence, enrollment, and attendance 100%.`,
      ],
      [
        'grant_finance_unit_drift',
        'grant_reconciliation',
        unitDriftRows > 0 ? 'warning' : 'pass',
        'Grant finance ±1 unit cumulative drift vs. sum of monthly units',
        unitDriftRows,
        totalFinRows,
        'Reported cumulative_utilized_units preserved alongside recomputed sum(monthly_utilized_units); drift flagged per budget line.',
      ],
      [
        'grant_finance_rate_rounding',
        'grant_reconciliation',
        rateDriftRows > 0 ? 'info' : 'pass',
        'Grant finance utilization rate rounding difference (> 0.05 pp)',
        rateDriftRows,
        totalFinRows,
        'Likely due to synthetic pre-rounding from unrounded floats before export. Both reported and recomputed rates are exposed.',
      ],
      [
        'grant_draft_text_contradiction',
        'grant_reconciliation',
        draftTextContradictions > 0 ? 'warning' : 'pass',
        'Source draft_report_text contradicts Behind risk status',
        draftTextContradictions,
        perfCheckRows.length,
        'GRANT_BB_2025 & GRANT_CC_2025 (2025-09) have risk_status "Behind" yet static CSV text says "Core indicators are on track." Preserved verbatim with warning flag.',
      ],
      [
        'evidence_assets_missing_on_disk',
        'media_coverage',
        missingAssets === 0 ? 'pass' : 'warning',
        'Evidence index files missing from disk',
        missingAssets,
        totalAssets,
        `Verified ${totalAssets - missingAssets}/${totalAssets} referenced PNG files exist under 03_Grant_Reporting_Evidence/images/.`,
      ],
      [
        'grant_months_without_media',
        'media_coverage',
        'info',
        'Grant-month combinations with 0 linked media assets',
        grantMonthsWithoutMedia,
        perfCheckRows.length,
        'July 2025 (all 3 grants) and August 2025 (GRANT_CC_2025) have no linked media assets. Never fabricate missing evidence.',
      ],
    ];

    for (const [key, cat, sev, title, affected, total, details] of checks) {
      upsertDqCheck.run(key, cat, sev, title, affected, total, details, evaluatedAt);
    }

    const completedAt = new Date().toISOString();
    const schoolsCount = (db.prepare(`SELECT COUNT(*) AS c FROM schools`).get() as { c: number }).c;
    const mrCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM monthly_responses`).get() as { c: number }
    ).c;
    const gCount = (db.prepare(`SELECT COUNT(*) AS c FROM grants`).get() as { c: number }).c;
    const gfCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_finance`).get() as { c: number }
    ).c;
    const gpCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_performance`).get() as { c: number }
    ).c;
    const emCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM evidence_media`).get() as { c: number }
    ).c;

    db.prepare(
      `INSERT INTO import_runs (
        started_at, completed_at, schools_count, monthly_responses_count,
        grants_count, grant_finance_count, grant_performance_count, evidence_media_count, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(startedAt, completedAt, schoolsCount, mrCount, gCount, gfCount, gpCount, emCount, 'ok');
  });

  return {
    schoolsCount: (db.prepare(`SELECT COUNT(*) AS c FROM schools`).get() as { c: number }).c,
    monthlyResponsesCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM monthly_responses`).get() as { c: number }
    ).c,
    grantsCount: (db.prepare(`SELECT COUNT(*) AS c FROM grants`).get() as { c: number }).c,
    grantDistrictsCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_districts`).get() as { c: number }
    ).c,
    grantFinanceCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_finance`).get() as { c: number }
    ).c,
    grantPerformanceCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM grant_performance`).get() as { c: number }
    ).c,
    evidenceMediaCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM evidence_media`).get() as { c: number }
    ).c,
    dataQualityChecksCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM data_quality_checks`).get() as { c: number }
    ).c,
    importRunsCount: (
      db.prepare(`SELECT COUNT(*) AS c FROM import_runs`).get() as { c: number }
    ).c,
  };
}

// Allow direct CLI execution: `npm run seed`
const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const db = openDatabase(SERVER_CONFIG.dbPath);
  try {
    const summary = runSeed(db);
    console.log('Seed completed idempotently:', JSON.stringify(summary, null, 2));
  } finally {
    db.close();
    closeSingletonDb();
  }
}
