import type { SqliteDb } from '../db/client.js';
import { SERVER_CONFIG } from '../config.js';
import { RISK_THRESHOLDS } from '../../../shared/riskRules.js';
import type { AiStatusInfo } from '../../../shared/types.js';
import { listGrants } from './grantService.js';

export function getFilterMetadata(db: SqliteDb): {
  months: string[];
  districts: string[];
  blocksByDistrict: Record<string, string[]>;
  grades: Array<{ value: 'all' | '6' | '7' | '8'; label: string }>;
  subjectsTaught: string[];
  sessionSubjects: Array<{ value: 'all' | 'science' | 'math'; label: string; denominatorMultiplier: 1 | 2 }>;
  riskThresholds: typeof RISK_THRESHOLDS;
  grants: Array<{ grantId: string; donor: string; grantName: string; coveredDistricts: string[]; schoolCount: number }>;
  aiStatus: AiStatusInfo;
  syntheticDataNotice: string;
} {
  const months = (
    db
      .prepare(`SELECT DISTINCT reporting_month FROM monthly_responses ORDER BY reporting_month`)
      .all() as unknown as Array<{ reporting_month: string }>
  ).map((r) => r.reporting_month);

  const distBlockRows = db
    .prepare(
      `SELECT DISTINCT district, block FROM schools ORDER BY district, block`
    )
    .all() as unknown as Array<{ district: string; block: string }>;

  const blocksByDistrict: Record<string, string[]> = {};
  for (const r of distBlockRows) {
    if (!blocksByDistrict[r.district]) blocksByDistrict[r.district] = [];
    blocksByDistrict[r.district].push(r.block);
  }
  const districts = Object.keys(blocksByDistrict).sort();

  const subjectsTaught = (
    db
      .prepare(`SELECT DISTINCT subject_taught FROM monthly_responses ORDER BY subject_taught`)
      .all() as unknown as Array<{ subject_taught: string }>
  ).map((r) => r.subject_taught);

  const grants = listGrants(db).map((g) => ({
    grantId: g.grantId,
    donor: g.donor,
    grantName: g.grantName,
    coveredDistricts: g.coveredDistricts,
    schoolCount: g.schoolCount,
  }));

  return {
    months,
    districts,
    blocksByDistrict,
    grades: [
      { value: 'all', label: 'All Classes (6–8)' },
      { value: '6', label: 'Class 6' },
      { value: '7', label: 'Class 7' },
      { value: '8', label: 'Class 8' },
    ],
    subjectsTaught,
    sessionSubjects: [
      { value: 'all', label: 'Combined Science & Math (2× denominator)', denominatorMultiplier: 2 },
      { value: 'science', label: 'Science session only (1× denominator)', denominatorMultiplier: 1 },
      { value: 'math', label: 'Math session only (1× denominator)', denominatorMultiplier: 1 },
    ],
    riskThresholds: RISK_THRESHOLDS,
    grants,
    aiStatus: { ...SERVER_CONFIG.ai },
    syntheticDataNotice: SERVER_CONFIG.syntheticDataNotice,
  };
}
