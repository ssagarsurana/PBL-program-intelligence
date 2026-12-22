export type RiskStatus = 'On Track' | 'Behind' | 'At Risk' | 'Critical';

export type ReportingMonth = '2025-07' | '2025-08' | '2025-09';

export type GradeFilter = 'all' | '6' | '7' | '8';

export type SessionSubject = 'all' | 'science' | 'math';

export type SubjectTaughtFilter =
  | 'all'
  | 'Math and Science'
  | 'Science'
  | 'Math'
  | 'Not applicable';

export interface DashboardFilters {
  month: string;
  district?: string;
  block?: string;
  grade: GradeFilter;
  /** Filters rows by the survey column "Which subject do you teach?" (keeps 2x denominator). */
  subjectTaught: SubjectTaughtFilter;
  /** Slices attendance columns to Science (1x), Math (1x), or both sessions (2x). */
  sessionSubject: SessionSubject;
}

export interface RateMoM {
  previousPct: number | null;
  deltaPp: number | null;
  direction: 'up' | 'down' | 'flat' | null;
}

export interface CountMoM {
  previous: number | null;
  delta: number | null;
  relativePct: number | null;
  direction: 'up' | 'down' | 'flat' | null;
}

export interface MetricWithRisk {
  valuePct: number | null;
  riskStatus: RiskStatus | null;
  mom: RateMoM;
}

export interface RiskDistribution {
  onTrack: number;
  behind: number;
  atRisk: number;
  critical: number;
  unclassified: number;
}

export interface GradeBreakdownRow {
  grade: '6' | '7' | '8';
  enrollment: number;
  scienceAttendance: number;
  mathAttendance: number;
  combinedAttendance: number;
  scienceRatePct: number | null;
  mathRatePct: number | null;
  combinedRatePct: number | null;
  riskStatus: RiskStatus | null;
}

export interface DashboardKpis {
  totalSchools: number;
  participatingSchools: number;
  participatingSchoolsMoM: CountMoM;
  participationRate: MetricWithRisk;
  evidenceSchools: number;
  evidenceSchoolsMoM: CountMoM;
  /** Primary evidence metric: schools with evidence / total schools */
  evidenceSubmissionRate: MetricWithRisk;
  /** Secondary contextual metric: schools with evidence / participating schools */
  evidenceOfParticipatingPct: number | null;
  totalEnrollment: number;
  totalAttendance: number;
  totalAttendanceMoM: CountMoM;
  sessionsPerGrade: 1 | 2;
  attendanceDenominator: number;
  attendanceRate: MetricWithRisk;
  /** Overall risk strictly follows deterministic risk(attendance_rate) */
  overallRiskStatus: RiskStatus | null;
  riskDriver: string;
  riskDistribution: RiskDistribution;
}

export interface DashboardOverviewResponse {
  scope: 'overall_program';
  syntheticDataNotice: string;
  filtersApplied: DashboardFilters;
  previousMonth: string | null;
  kpis: DashboardKpis;
  gradeBreakdown: GradeBreakdownRow[];
  formulaNotes: {
    attendanceDenominatorRule: string;
    evidenceDenominatorRule: string;
    subjectFilterNote: string;
  };
}

export interface MonthlyTrendPoint {
  month: string;
  totalSchools: number;
  participatingSchools: number;
  participationPct: number | null;
  participationMoMPp: number | null;
  evidenceSchools: number;
  evidencePct: number | null;
  evidenceOfParticipatingPct: number | null;
  evidenceMoMPp: number | null;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceDenominator: number;
  attendancePct: number | null;
  attendanceMoMPp: number | null;
  overallRiskStatus: RiskStatus | null;
  riskDistribution: RiskDistribution;
}

export interface GeographyPerformanceRow {
  level: 'district' | 'block';
  district: string;
  block: string | null;
  schoolCount: number;
  isSmallSample: boolean;
  participatingSchools: number;
  participationPct: number | null;
  participationRisk: RiskStatus | null;
  evidenceSchools: number;
  evidencePct: number | null;
  evidenceOfParticipatingPct: number | null;
  evidenceRisk: RiskStatus | null;
  totalEnrollment: number;
  totalAttendance: number;
  attendanceDenominator: number;
  attendancePct: number | null;
  attendanceRisk: RiskStatus | null;
  attendanceMoMPp: number | null;
  participationMoMPp: number | null;
  evidenceMoMPp: number | null;
  overallRiskStatus: RiskStatus | null;
  gapToOnTrackPp: number | null;
  riskReason: string;
  isGrantCovered: boolean;
  grantId: string | null;
}

export interface SchoolDrilldownRow {
  schoolCode: string;
  schoolName: string;
  district: string;
  block: string;
  reportingMonth: string;
  conducted: boolean;
  evidenceSubmitted: boolean;
  classesConducted: string;
  subjectTaught: string;
  enrollment: number;
  attendance: number;
  attendanceDenominator: number;
  attendancePct: number | null;
  riskStatus: RiskStatus | null;
  reportedAttendancePct: number;
  reportedRiskStatus: RiskStatus;
  flagClassesMismatch: boolean;
  flagSubjectMismatch: boolean;
  flagZeroEnrollmentGrade: boolean;
}

export interface GrantSummary {
  grantId: string;
  donor: string;
  grantName: string;
  periodStart: string;
  periodEnd: string;
  coveredDistricts: string[];
  schoolCount: number;
  availableMonths: string[];
  latestMonth: string;
  latestRiskStatus: RiskStatus | null;
  latestAttendancePct: number | null;
  latestUtilizationPct: number | null;
}

export interface GrantPerformanceRow {
  scope: 'grant_reporting';
  grantId: string;
  donor: string;
  grantName: string;
  reportingMonth: string;
  periodEndDate: string;
  reportDueDate: string;
  reportStatus: string;
  coveredDistricts: string[];
  milestoneSummary: string;
  /** Preserved verbatim from CSV, flagged if wording contradicts indicator risk */
  sourceDraftReportText: string;
  sourceDraftTextWarning: string | null;
  reported: {
    sampledSchoolRecords: number;
    schoolsCompletedPbl: number;
    pblCompletionPct: number;
    schoolsWithEvidence: number;
    evidenceSubmissionPct: number;
    totalEnrollment: number;
    totalAttendance: number;
    attendancePct: number;
    riskStatus: RiskStatus;
  };
  recomputedFromPbl: {
    sampledSchoolRecords: number;
    schoolsCompletedPbl: number;
    pblCompletionPct: number | null;
    schoolsWithEvidence: number;
    evidenceSubmissionPct: number | null;
    evidenceOfParticipatingPct: number | null;
    totalEnrollment: number;
    totalAttendance: number;
    attendanceDenominator: number;
    attendancePct: number | null;
    riskStatus: RiskStatus | null;
  };
  reconciled: boolean;
  indicatorRisks: {
    completion: RiskStatus | null;
    evidence: RiskStatus | null;
    attendance: RiskStatus | null;
  };
  riskDriver: string;
  mom: {
    previousMonth: string | null;
    completionPp: number | null;
    evidencePp: number | null;
    attendancePp: number | null;
  };
}

export type PacingStatus =
  | 'Ahead of pace'
  | 'On pace'
  | 'Slightly behind pace'
  | 'Under-utilized';

export interface GrantFinanceLine {
  budgetLine: string;
  approvedBudgetUnits: number;
  monthlyUtilizedUnits: number;
  reportedCumulativeUtilizedUnits: number;
  recomputedCumulativeUtilizedUnits: number;
  cumulativeUnitDiff: number;
  reportedCumulativeUtilizationPct: number;
  recomputedCumulativeUtilizationPct: number | null;
  rateRoundingDiffPp: number | null;
  hasUnitDrift: boolean;
  hasRateRoundingDrift: boolean;
  financeNote: string;
}

export interface GrantFinanceResponse {
  scope: 'grant_reporting';
  grantId: string;
  donor: string;
  grantName: string;
  reportingMonth: string;
  periodStart: string;
  periodEnd: string;
  totals: {
    approvedBudgetUnits: number;
    monthlyUtilizedUnits: number;
    reportedCumulativeUtilizedUnits: number;
    recomputedCumulativeUtilizedUnits: number;
    remainingUnits: number;
    /** Weighted total: SUM(cumulative_utilized) / SUM(approved) * 100 */
    weightedUtilizationPct: number | null;
    /** Provided strictly for transparency comparison — NOT used as primary KPI */
    unweightedAvgLinePct: number | null;
    unitDriftLineCount: number;
    rateRoundingDriftLineCount: number;
  };
  pacing: {
    monthIndex: number;
    totalMonths: number;
    expectedBenchmarkPct: number;
    variancePp: number | null;
    pacingStatus: PacingStatus | null;
    note: string;
  };
  lines: GrantFinanceLine[];
}

export interface EvidenceMediaItem {
  recordId: string;
  recordType: 'image' | 'news_clipping' | string;
  grantId: string;
  donor: string;
  reportingMonth: string;
  district: string;
  scopeLevel: 'district' | 'grant_group';
  schoolMappingNote: string;
  title: string;
  summaryOrCaption: string;
  fileName: string;
  relativePath: string;
  imageUrl: string | null;
  assetExists: boolean;
  fileSizeBytes: number;
  usageNote: string;
  isSynthetic: true;
}

export interface DataQualityCheckRow {
  checkKey: string;
  category:
    | 'completeness'
    | 'duplicates'
    | 'formula_consistency'
    | 'cross_field'
    | 'sample_size'
    | 'grant_reconciliation'
    | 'media_coverage';
  severity: 'info' | 'warning' | 'pass';
  title: string;
  affectedCount: number;
  totalCount: number;
  details: string;
}

export interface AiStatusInfo {
  provider: 'deterministic_only';
  serverAiEnabled: false;
  mode: 'deterministic';
  message: string;
}

// ---------------------------------------------------------------------------
// Monthly Review Summary (Tier 2 enhancement)
// Built only from deterministic calculations; no AI involved.
// ---------------------------------------------------------------------------

/** One number used to write a summary line, with where it came from. */
export interface ReviewFact {
  label: string;
  value: string;
  source: string;
}

/** One line of the summary, plus the facts it was written from. */
export interface ReviewItem {
  text: string;
  facts: ReviewFact[];
}

export interface ReviewPriorityGeography {
  level: 'district' | 'block';
  district: string;
  block: string | null;
  schoolCount: number;
  attendancePct: number | null;
  participationPct: number | null;
  evidencePct: number | null;
  riskStatus: RiskStatus | null;
  gapToOnTrackPp: number | null;
  attendanceMoMPp: number | null;
  reason: string;
}

export interface MonthlyReviewSummaryResponse {
  scope: 'overall_program';
  generatedBy: 'deterministic_rules';
  month: string;
  previousMonth: string | null;
  scopeLabel: string;
  filtersApplied: DashboardFilters;
  overallRiskStatus: RiskStatus | null;
  headline: ReviewItem;
  achievements: ReviewItem[];
  changes: ReviewItem[];
  risks: ReviewItem[];
  priorityLevel: 'district' | 'block' | null;
  priorityMinSchools: number | null;
  priorityGeographies: ReviewPriorityGeography[];
  discussionPoints: ReviewItem[];
  methodNotes: string[];
  markdown: string;
}
