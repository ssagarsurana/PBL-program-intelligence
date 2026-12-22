import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, type SqliteDb } from '../src/db/client.js';
import { runSeed } from '../src/db/seed.js';
import {
  getGrantEvidence,
  getGrantFinance,
  getGrantPerformance,
  listGrants,
} from '../src/services/grantService.js';
import { getDataQualityReport } from '../src/services/dataQualityService.js';
import { getDashboardOverview } from '../src/services/analyticsService.js';

describe('Idempotent CSV imports, reconciliation, and data-quality audits', () => {
  let db: SqliteDb;

  before(() => {
    db = openDatabase(':memory:');
  });

  after(() => {
    db.close();
  });

  it('imports all 6 original CSVs and produces zero duplicates when run twice', () => {
    const first = runSeed(db);
    assert.equal(first.schoolsCount, 2300);
    assert.equal(first.monthlyResponsesCount, 6900);
    assert.equal(first.grantsCount, 3);
    assert.equal(first.grantDistrictsCount, 12);
    assert.equal(first.grantFinanceCount, 45);
    assert.equal(first.grantPerformanceCount, 9);
    assert.equal(first.evidenceMediaCount, 9);
    assert.equal(first.importRunsCount, 1);

    // Second run must keep identical row counts (only import_runs increments)
    const second = runSeed(db);
    assert.equal(second.schoolsCount, 2300);
    assert.equal(second.monthlyResponsesCount, 6900);
    assert.equal(second.grantsCount, 3);
    assert.equal(second.grantDistrictsCount, 12);
    assert.equal(second.grantFinanceCount, 45);
    assert.equal(second.grantPerformanceCount, 9);
    assert.equal(second.evidenceMediaCount, 9);
    assert.equal(second.importRunsCount, 2);
  });

  it('reconciles all 9 grant-month performance rows 100% against primary PBL data', () => {
    const grants = listGrants(db);
    assert.equal(grants.length, 3);
    let checked = 0;
    for (const g of grants) {
      const perfRows = getGrantPerformance(db, g.grantId);
      assert.equal(perfRows.length, 3);
      for (const row of perfRows) {
        checked += 1;
        assert.equal(
          row.reconciled,
          true,
          `Reconciliation failed for ${row.grantId} ${row.reportingMonth}`
        );
        assert.equal(row.reported.sampledSchoolRecords, row.recomputedFromPbl.sampledSchoolRecords);
        assert.equal(row.reported.schoolsCompletedPbl, row.recomputedFromPbl.schoolsCompletedPbl);
        assert.equal(row.reported.schoolsWithEvidence, row.recomputedFromPbl.schoolsWithEvidence);
        assert.equal(row.reported.totalEnrollment, row.recomputedFromPbl.totalEnrollment);
        assert.equal(row.reported.totalAttendance, row.recomputedFromPbl.totalAttendance);
        assert.equal(row.reported.riskStatus, row.recomputedFromPbl.riskStatus);
      }
    }
    assert.equal(checked, 9);
  });

  it('flags the 2 contradictory source draft_report_text rows cleanly', () => {
    const bbSep = getGrantPerformance(db, 'GRANT_BB_2025', '2025-09')[0];
    const ccSep = getGrantPerformance(db, 'GRANT_CC_2025', '2025-09')[0];
    const aaSep = getGrantPerformance(db, 'GRANT_AA_2025', '2025-09')[0];
    assert.ok(bbSep.sourceDraftTextWarning !== null);
    assert.ok(ccSep.sourceDraftTextWarning !== null);
    assert.equal(aaSep.sourceDraftTextWarning, null);
  });

  it('preserves reported grant finance values and flags unit & rate rounding drift', () => {
    const aa = getGrantFinance(db, 'GRANT_AA_2025');
    assert.equal(aa.length, 3);
    assert.equal(aa[0].totals.approvedBudgetUnits, 425);
    assert.equal(aa[0].totals.reportedCumulativeUtilizedUnits, 130);
    assert.equal(aa[0].totals.weightedUtilizationPct, 30.59);
    assert.equal(aa[0].pacing.pacingStatus, 'On pace');
    assert.equal(aa[2].totals.reportedCumulativeUtilizedUnits, 341);
    assert.equal(aa[2].totals.weightedUtilizationPct, 80.24);

    const allUnitDrift = ['GRANT_AA_2025', 'GRANT_BB_2025', 'GRANT_CC_2025'].reduce(
      (sum, gid) =>
        sum + getGrantFinance(db, gid).reduce((s, m) => s + m.totals.unitDriftLineCount, 0),
      0
    );
    const allRateDrift = ['GRANT_AA_2025', 'GRANT_BB_2025', 'GRANT_CC_2025'].reduce(
      (sum, gid) =>
        sum +
        getGrantFinance(db, gid).reduce((s, m) => s + m.totals.rateRoundingDriftLineCount, 0),
      0
    );
    assert.equal(allUnitDrift, 4);
    assert.equal(allRateDrift, 39);
  });

  it('maps evidence images without school FKs and handles empty months gracefully', () => {
    const julyAa = getGrantEvidence(db, { grantId: 'GRANT_AA_2025', month: '2025-07' });
    assert.equal(julyAa.count, 0);
    assert.ok(julyAa.emptyMonthMessage !== null);

    const sepAa = getGrantEvidence(db, { grantId: 'GRANT_AA_2025', month: '2025-09' });
    assert.equal(sepAa.count, 2);
    assert.ok(sepAa.items.every((i) => i.scopeLevel === 'grant_group' && i.assetExists));

    const augAa = getGrantEvidence(db, { grantId: 'GRANT_AA_2025', month: '2025-08' });
    assert.equal(augAa.count, 1);
    assert.equal(augAa.items[0].scopeLevel, 'district');
    assert.equal(augAa.items[0].district, 'District T');
  });

  it('exposes validated data-quality findings accurately', () => {
    const dq = getDataQualityReport(db);
    const byKey = new Map(dq.checks.map((c) => [c.checkKey, c]));
    assert.equal(byKey.get('empty_cells')?.affectedCount, 0);
    assert.equal(byKey.get('derived_formulas_pbl')?.affectedCount, 0);
    assert.equal(byKey.get('classes_conducted_vs_attendance')?.affectedCount, 1858);
    assert.equal(byKey.get('subject_taught_vs_attendance')?.affectedCount, 1669);
    assert.equal(byKey.get('subject_changes_across_months')?.affectedCount, 1010);
    assert.equal(byKey.get('zero_enrollment_grades')?.affectedCount, 8);
    assert.equal(byKey.get('single_school_blocks')?.affectedCount, 82);
    assert.equal(byKey.get('unmapped_non_grant_districts')?.affectedCount, 26);
    assert.equal(byKey.get('grant_pbl_reconciliation')?.affectedCount, 0);
    assert.equal(byKey.get('grant_finance_unit_drift')?.affectedCount, 4);
    assert.equal(byKey.get('grant_finance_rate_rounding')?.affectedCount, 39);
    assert.equal(byKey.get('grant_draft_text_contradiction')?.affectedCount, 2);
    assert.equal(byKey.get('evidence_assets_missing_on_disk')?.affectedCount, 0);
    assert.equal(byKey.get('grant_months_without_media')?.affectedCount, 4);
  });

  it('distinguishes subjectTaught filter (2x) from sessionSubject slice (1x) and handles zero-enr grade', () => {
    // Filtering by survey field "Science" keeps 2x denominator
    const surveySci = getDashboardOverview(db, {
      month: '2025-09',
      grade: 'all',
      subjectTaught: 'Science',
      sessionSubject: 'all',
    });
    assert.equal(surveySci.kpis.sessionsPerGrade, 2);
    assert.equal(surveySci.kpis.totalSchools, 389);
    assert.equal(
      surveySci.kpis.attendanceDenominator,
      surveySci.kpis.totalEnrollment * 2
    );

    // Slicing by sessionSubject "science" uses 1x denominator across all 2,300 schools
    const sessionSci = getDashboardOverview(db, {
      month: '2025-09',
      grade: '6',
      subjectTaught: 'all',
      sessionSubject: 'science',
    });
    assert.equal(sessionSci.kpis.sessionsPerGrade, 1);
    assert.equal(sessionSci.kpis.totalEnrollment, 142699);
    assert.equal(sessionSci.kpis.attendanceDenominator, 142699);
    assert.equal(sessionSci.kpis.attendanceRate.valuePct, 58.61);

    // Real zero-enrollment school in Class 6 (SYN-1131-ABRM) returns null safely
    const zeroRow = db
      .prepare(`SELECT school_code, district, block FROM schools WHERE school_code = 'SYN-1131-ABRM'`)
      .get() as { school_code: string; district: string; block: string };
    // Even if narrowed to Class 6 on a single block with 0 enrollment, API never produces NaN
    const grade6 = getDashboardOverview(db, {
      month: '2025-09',
      district: zeroRow.district,
      block: zeroRow.block,
      grade: '6',
      subjectTaught: 'all',
      sessionSubject: 'all',
    });
    assert.ok(
      grade6.kpis.attendanceRate.valuePct === null ||
        Number.isFinite(grade6.kpis.attendanceRate.valuePct)
    );
  });
});
