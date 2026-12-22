import type { SqliteDb } from '../db/client.js';
import type { DataQualityCheckRow } from '../../../shared/types.js';

export function getDataQualityReport(db: SqliteDb): {
  summary: {
    totalChecks: number;
    passed: number;
    warnings: number;
    info: number;
    lastImportAt: string | null;
    importRunCount: number;
    tableCounts: {
      schools: number;
      monthlyResponses: number;
      grants: number;
      grantDistricts: number;
      grantFinance: number;
      grantPerformance: number;
      evidenceMedia: number;
    };
  };
  checks: DataQualityCheckRow[];
} {
  const rows = db
    .prepare(
      `SELECT check_key, category, severity, title, affected_count, total_count, details
       FROM data_quality_checks
       ORDER BY CASE severity WHEN 'warning' THEN 0 WHEN 'info' THEN 1 ELSE 2 END, category, check_key`
    )
    .all() as unknown as Array<{
    check_key: string;
    category: DataQualityCheckRow['category'];
    severity: DataQualityCheckRow['severity'];
    title: string;
    affected_count: number;
    total_count: number;
    details: string;
  }>;

  const checks: DataQualityCheckRow[] = rows.map((r) => ({
    checkKey: r.check_key,
    category: r.category,
    severity: r.severity,
    title: r.title,
    affectedCount: r.affected_count,
    totalCount: r.total_count,
    details: r.details,
  }));

  const lastRun = db
    .prepare(
      `SELECT completed_at, schools_count, monthly_responses_count, grants_count,
              grant_finance_count, grant_performance_count, evidence_media_count
       FROM import_runs ORDER BY run_id DESC LIMIT 1`
    )
    .get() as
    | {
        completed_at: string;
        schools_count: number;
        monthly_responses_count: number;
        grants_count: number;
        grant_finance_count: number;
        grant_performance_count: number;
        evidence_media_count: number;
      }
    | undefined;

  const importRunCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM import_runs`).get() as { c: number }
  ).c;

  const grantDistrictsCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM grant_districts`).get() as { c: number }
  ).c;

  return {
    summary: {
      totalChecks: checks.length,
      passed: checks.filter((c) => c.severity === 'pass').length,
      warnings: checks.filter((c) => c.severity === 'warning').length,
      info: checks.filter((c) => c.severity === 'info').length,
      lastImportAt: lastRun?.completed_at ?? null,
      importRunCount,
      tableCounts: {
        schools: lastRun?.schools_count ?? 0,
        monthlyResponses: lastRun?.monthly_responses_count ?? 0,
        grants: lastRun?.grants_count ?? 0,
        grantDistricts: grantDistrictsCount,
        grantFinance: lastRun?.grant_finance_count ?? 0,
        grantPerformance: lastRun?.grant_performance_count ?? 0,
        evidenceMedia: lastRun?.evidence_media_count ?? 0,
      },
    },
    checks,
  };
}
