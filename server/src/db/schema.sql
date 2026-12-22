-- Mantra4Change PBL Program Intelligence & Grant Reporting Assistant
-- Normalized SQLite Schema
-- Foreign keys enforced at connection time via PRAGMA foreign_keys = ON.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schools (
  school_code TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  district TEXT NOT NULL,
  block TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_schools_district ON schools(district);
CREATE INDEX IF NOT EXISTS idx_schools_district_block ON schools(district, block);

CREATE TABLE IF NOT EXISTS monthly_responses (
  school_code TEXT NOT NULL,
  reporting_month TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  conducted INTEGER NOT NULL CHECK (conducted IN (0, 1)),
  evidence_submitted INTEGER NOT NULL CHECK (evidence_submitted IN (0, 1)),
  classes_conducted TEXT NOT NULL,
  subject_taught TEXT NOT NULL,
  enr_6 INTEGER NOT NULL CHECK (enr_6 >= 0),
  att_6_sci INTEGER NOT NULL CHECK (att_6_sci >= 0),
  att_6_math INTEGER NOT NULL CHECK (att_6_math >= 0),
  enr_7 INTEGER NOT NULL CHECK (enr_7 >= 0),
  att_7_sci INTEGER NOT NULL CHECK (att_7_sci >= 0),
  att_7_math INTEGER NOT NULL CHECK (att_7_math >= 0),
  enr_8 INTEGER NOT NULL CHECK (enr_8 >= 0),
  att_8_sci INTEGER NOT NULL CHECK (att_8_sci >= 0),
  att_8_math INTEGER NOT NULL CHECK (att_8_math >= 0),
  reported_total_enrollment INTEGER NOT NULL CHECK (reported_total_enrollment >= 0),
  reported_total_attendance INTEGER NOT NULL CHECK (reported_total_attendance >= 0),
  reported_attendance_rate REAL NOT NULL CHECK (reported_attendance_rate >= 0),
  reported_risk_status TEXT NOT NULL,
  flag_classes_mismatch INTEGER NOT NULL DEFAULT 0 CHECK (flag_classes_mismatch IN (0, 1)),
  flag_subject_mismatch INTEGER NOT NULL DEFAULT 0 CHECK (flag_subject_mismatch IN (0, 1)),
  flag_zero_enrollment_grade INTEGER NOT NULL DEFAULT 0 CHECK (flag_zero_enrollment_grade IN (0, 1)),
  PRIMARY KEY (school_code, reporting_month),
  FOREIGN KEY (school_code) REFERENCES schools(school_code) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mr_month ON monthly_responses(reporting_month);
CREATE INDEX IF NOT EXISTS idx_mr_month_subject ON monthly_responses(reporting_month, subject_taught);
CREATE INDEX IF NOT EXISTS idx_mr_month_risk ON monthly_responses(reporting_month, reported_risk_status);

CREATE TABLE IF NOT EXISTS grants (
  grant_id TEXT PRIMARY KEY,
  donor TEXT NOT NULL,
  grant_name TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  covered_districts_raw TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS grant_districts (
  grant_id TEXT NOT NULL,
  district TEXT NOT NULL,
  PRIMARY KEY (grant_id, district),
  UNIQUE (district),
  FOREIGN KEY (grant_id) REFERENCES grants(grant_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS grant_finance (
  grant_id TEXT NOT NULL,
  reporting_month TEXT NOT NULL,
  budget_line TEXT NOT NULL,
  approved_budget_units INTEGER NOT NULL CHECK (approved_budget_units >= 0),
  monthly_utilized_units INTEGER NOT NULL CHECK (monthly_utilized_units >= 0),
  reported_cumulative_utilized_units INTEGER NOT NULL CHECK (reported_cumulative_utilized_units >= 0),
  recomputed_cumulative_utilized_units INTEGER NOT NULL CHECK (recomputed_cumulative_utilized_units >= 0),
  cumulative_unit_diff INTEGER NOT NULL DEFAULT 0,
  reported_cumulative_utilization_rate REAL NOT NULL,
  recomputed_cumulative_utilization_rate REAL,
  rate_rounding_diff REAL,
  has_unit_drift INTEGER NOT NULL DEFAULT 0 CHECK (has_unit_drift IN (0, 1)),
  has_rate_rounding_drift INTEGER NOT NULL DEFAULT 0 CHECK (has_rate_rounding_drift IN (0, 1)),
  finance_note TEXT NOT NULL,
  PRIMARY KEY (grant_id, reporting_month, budget_line),
  FOREIGN KEY (grant_id) REFERENCES grants(grant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gf_grant_month ON grant_finance(grant_id, reporting_month);

CREATE TABLE IF NOT EXISTS grant_performance (
  grant_id TEXT NOT NULL,
  reporting_month TEXT NOT NULL,
  period_end_date TEXT NOT NULL,
  report_due_date TEXT NOT NULL,
  report_status TEXT NOT NULL,
  reported_sampled_school_records INTEGER NOT NULL,
  reported_schools_completed_pbl INTEGER NOT NULL,
  reported_pbl_completion_rate REAL NOT NULL,
  reported_schools_with_evidence INTEGER NOT NULL,
  reported_evidence_submission_rate REAL NOT NULL,
  reported_total_enrollment INTEGER NOT NULL,
  reported_total_attendance INTEGER NOT NULL,
  reported_attendance_rate REAL NOT NULL,
  reported_risk_status TEXT NOT NULL,
  milestone_summary TEXT NOT NULL,
  draft_report_text TEXT NOT NULL,
  PRIMARY KEY (grant_id, reporting_month),
  FOREIGN KEY (grant_id) REFERENCES grants(grant_id) ON DELETE CASCADE
);

-- NOTE: evidence_media has NO school_code FK (assets are not school-level)
-- and NO FK from district to schools/grant_districts because 6 Sep cards
-- use the grant-wide descriptor "District Group".
CREATE TABLE IF NOT EXISTS evidence_media (
  record_id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL,
  grant_id TEXT NOT NULL,
  donor TEXT NOT NULL,
  reporting_month TEXT NOT NULL,
  district TEXT NOT NULL,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('district', 'grant_group')),
  title TEXT NOT NULL,
  summary_or_caption TEXT NOT NULL,
  file_name TEXT NOT NULL,
  relative_path TEXT NOT NULL,
  usage_note TEXT NOT NULL,
  asset_exists INTEGER NOT NULL DEFAULT 0 CHECK (asset_exists IN (0, 1)),
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (grant_id) REFERENCES grants(grant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_em_grant_month ON evidence_media(grant_id, reporting_month);

CREATE TABLE IF NOT EXISTS data_quality_checks (
  check_key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'pass')),
  title TEXT NOT NULL,
  affected_count INTEGER NOT NULL,
  total_count INTEGER NOT NULL,
  details TEXT NOT NULL,
  evaluated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_runs (
  run_id INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  schools_count INTEGER NOT NULL,
  monthly_responses_count INTEGER NOT NULL,
  grants_count INTEGER NOT NULL,
  grant_finance_count INTEGER NOT NULL,
  grant_performance_count INTEGER NOT NULL,
  evidence_media_count INTEGER NOT NULL,
  status TEXT NOT NULL
);
