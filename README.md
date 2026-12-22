# PBL Program Intelligence & Grant Reporting Assistant

> **Synthetic Assessment Data Disclaimer:** All school records, school codes, district and block labels, grant profiles, donor names, budget units, writeups, news clippings, recognition graphics, and classroom photographs included in this repository are **synthetic and for assessment use only**. They must not be treated as real monitoring, donor, finance, field, or media records.

---

## 1. Project Title

**PBL Program Intelligence & Grant Reporting Assistant**  
Full-Stack Product Engineering Assessment for **Mantra4Change**.

---

## 2. Project Overview

The **PBL Program Intelligence & Grant Reporting Assistant** is a full-stack analytics and reporting application designed to convert three months of school-level Project-Based Learning (PBL) implementation data (**July, August, and September 2025**) into clear, explainable, review-ready decisions and reconciled grant reporting sections.

The application is built around a **deterministic-first architecture**:
- Every KPI, month-over-month (MoM) change, risk classification, geography ranking, grant reconciliation, budget utilization figure, and data-quality flag is calculated using pure, tested TypeScript code and SQL queries.
- **No LLM is currently integrated.** Report narratives are generated deterministically using rule-based templates strictly populated from verified backend API facts.
- **Overall program reporting** (all 38 districts / 2,300 schools) and **grant-level reporting** (3 grants covering 12 non-overlapping districts / 1,617 schools) are strictly separated across API responses, database queries, and UI navigation.

---

## 3. Problem Statement

Education program teams routinely receive monthly survey CSV exports alongside separate donor finance sheets, milestone summaries, and scattered media files. Working directly from raw spreadsheets creates common operational bottlenecks:
1. Monthly files are disconnected, making month-over-month progress and risk shifts hard to track reliably.
2. Attendance formulas can be miscalculated when each grade has multiple PBL sessions (Science and Math).
3. Small-sample districts or blocks can distort top/bottom performance rankings without cohort-size context.
4. Grant reports risk citing inaccurate numbers, outdated narrative wording, or unverified claims unless tied directly to reconciled program data and indexed evidence assets.
5. Cross-field survey inconsistencies and rounding differences often remain hidden instead of being flagged transparently.

This project solves these challenges through a single, transparent, auditable web application.

---

## 4. Project Objectives

- Combine July, August, and September 2025 school CSVs plus three grant-reporting CSVs into a normalized, relational **SQLite** database via an **idempotent** import script.
- Compute accurate, code-based metrics (`participation %`, `evidence submission %`, `weighted attendance %`, `MoM` percentage-point deltas, and `weighted grant utilization`).
- Apply exact, deterministic **75% / 60% / 35%** risk thresholds to indicators, geographies, and grants, with plain-English explanations of why each status was assigned.
- Keep **overall program metrics** separate from **grant-specific metrics** while proving exact `9/9` reconciliation where they overlap.
- Surface all data-quality findings, rounding drifts, contradictory static texts, and empty media months openly instead of hiding them.
- Provide a clean, responsive dashboard for leadership reviews, geography drill-down, grant report drafting, evidence browsing, and gap-linked action tracking—**working 100% with AI disabled**.

---

## 5. Key Features

- **Idempotent CSV Ingestion & Audit:** Imports all 6 original CSVs into SQLite using `INSERT ... ON CONFLICT DO UPDATE` (`UPSERT`). Re-running `npm run seed` never creates duplicate records.
- **Interactive Program Filters:** Filter overall dashboards by reporting month, district, cascading block, grade (`Class 6`, `Class 7`, `Class 8`, or all), **session slice** (`Combined 2×`, `Science 1×`, or `Math 1×`), and **survey subject** (`subjectTaught`, which preserves the `2×` denominator).
- **Deterministic Risk & Gap Engine:** Applies exact `75% / 60% / 35%` thresholds with integer-safe rational comparison to prevent floating-point boundary errors, plus human-readable risk-driver explanations.
- **District & Block Performance + School Drill-Down:** Toggle between 38 districts and 395 blocks, apply minimum school count (`Min schools`) filtering, inspect Top 5 vs. Bottom 5 performers, and click any row to inspect paginated school-level records and mismatch flags.
- **Reconciled Grant Reporting & Finance Analysis:** View all 3 grants (`GRANT_AA_2025`, `GRANT_BB_2025`, `GRANT_CC_2025`), compare reported vs. PBL-recomputed metrics (`9/9` reconciled), inspect weighted budget utilization and linear time-elapsed pacing benchmarks, and see flagged `±1` unit or rounding drifts.
- **Monthly Review Summary (Tier 2):** A meeting-ready summary for any month and filter combination: headline, achievements, month-over-month changes, risks and gaps, priority districts (or blocks inside a selected district) and discussion points. Every line is produced by fixed rules from computed numbers and can show its source numbers on screen. Copy, `.md` download and Print / PDF. Works with AI off.
- **Rule-Based Grant Report Builder:** Generates a copy-ready and downloadable `.md` grant section strictly from verified API facts, with citation tags (`[KPI]`, `[FIN]`, `[MILESTONE]`, `[MEDIA]`) and synthetic-data disclaimers.
- **Safe Evidence & Media Viewer:** Serves all 9 actual PNG assets via an allow-listed Express endpoint (`/api/evidence/files/:fileName`) that blocks path traversal and unindexed files. Includes a lightbox modal, synthetic-asset badges, and honest empty states for months without media.
- **Live Gap-Linked Action Centre:** Derives prioritized follow-up actions directly from live API gaps (lowest district with `n ≥ 10`, lowest grade, at-risk grant, contradictory draft wording, budget unit drift, and survey cross-field audit), with local browser status tracking (`Open`, `In Progress`, `Done`).
- **Transparent Data Quality Dashboard:** Displays 17 automated audit checks (6 passed, 4 warnings, 7 informational notes), SQLite table counts, import run count, and methodology cards.
- **Automated Test Suite:** 35 unit and integration tests across 8 suites verifying formulas, risk boundaries, zero-enrollment safety, MoM logic, idempotent imports, grant reconciliation, data-quality counts, API responses, and secure image serving.

---

## 6. Technology Stack

### Backend (`server/` & `shared/`)
- **Runtime:** Node.js (`>= 22.5.0`; verified on `v24.11.1`)
- **Language:** TypeScript `^5.7.3` (strict mode, `NodeNext` ESM)
- **Framework:** Express `^5.1.0` with `cors`
- **Database:** SQLite via Node's built-in `node:sqlite` (`DatabaseSync` — zero native C++ compilation required on Windows)
- **CSV Parsing:** `csv-parse` `^5.6.0`
- **Validation:** `zod` `^3.24.2`
- **Dev & Test Runner:** `tsx` `^4.19.3` + Node's built-in `node:test` and `node:assert/strict`

### Frontend (`client/`)
- **Library:** React `^18.3.1` + TypeScript `^5.7.3`
- **Build Tool:** Vite `^6.2.0` (with `/api` dev & preview proxy to `http://localhost:4000`)
- **Styling:** Tailwind CSS `^4.0.9` (`@tailwindcss/vite`)
- **Charts:** Recharts `^2.15.1`
- **Icons:** `lucide-react` `^0.475.0`

---

## 7. System Architecture

```mermaid
flowchart LR
  subgraph Data["Original Synthetic Package (Read-Only)"]
    PBL["3 Monthly PBL CSVs<br/>(Jul, Aug, Sep 2025)"]
    GR["3 Grant CSVs<br/>(Finance, Perf, Media Index)"]
    IMG["9 Evidence PNG Images"]
  end

  subgraph Backend["Node.js + Express + TypeScript (:4000)"]
    SEED["Idempotent Seed Script<br/>(server/src/db/seed.ts)"]
    DB[("SQLite Database<br/>(server/data/pbl.sqlite)")]
    SHARED["Shared Deterministic Logic<br/>(metrics.ts, riskRules.ts)"]
    SVC["Backend Services<br/>(Analytics, Geography, Grant, DQ)"]
    API["REST API + Allow-Listed<br/>PNG Endpoint (/api/*)"]
  end

  subgraph Frontend["React + Vite + Tailwind (:5173)"]
    UI["6 Pages (Overview, Geography,<br/>Grants, Evidence, Actions, DQ)"]
    RPT["Deterministic Rule-Based<br/>Grant Report Builder (.md)"]
  end

  PBL --> SEED
  GR --> SEED
  IMG -.->|"Verify existence & size"| SEED
  SEED --> DB
  DB --> SVC
  SHARED --> SVC
  SVC --> API
  IMG --> API
  API -->|"Vite /api proxy"| UI
  UI --> RPT
```

**Architectural Principles:**
1. **Single source of truth for formulas & thresholds:** `shared/metrics.ts` and `shared/riskRules.ts` govern all calculations used in both seeding, API services, and unit tests.
2. **Strict scope isolation:** Overall program endpoints tag responses with `scope: "overall_program"`; grant endpoints tag responses with `scope: "grant_reporting"`.
3. **Read-only original assets:** Source CSVs, PDFs, and PNGs remain completely unmodified inside their original folders.
4. **No runtime AI dependency:** Every workflow works deterministically with zero external API keys or network calls.

---

## 8. Project Folder Structure

```text
Mantra4Change_PBL_AI_Prework_Candidate_Package/
├── 00_START_HERE.pdf                        # Original package overview (read-only)
├── 01_Assignment_Brief/                     # Original assignment brief PDF (read-only)
├── 02_Primary_PBL_Data/                     # Original README PDF & 3 monthly PBL CSVs (read-only)
│   └── csv_exports/
│       ├── PBL_School_Response_Data_July_2025.csv
│       ├── PBL_School_Response_Data_August_2025.csv
│       └── PBL_School_Response_Data_September_2025.csv
├── 03_Grant_Reporting_Evidence/             # Original README PDF, 3 grant CSVs & 9 PNGs (read-only)
│   ├── csv/
│   │   ├── 01_Grant_Profile_and_Finance.csv
│   │   ├── 02_Grant_Performance_and_Report_Material.csv
│   │   └── 03_Evidence_and_Media_Index.csv
│   └── images/                              # 3 synthetic classroom photos + 6 synthetic cards
├── shared/
│   ├── types.ts                             # Shared TypeScript DTOs & filter types
│   ├── riskRules.ts                         # Exact 75 / 60 / 35 thresholds & risk-driver text
│   └── metrics.ts                           # Pure formulas (2x/1x attendance, MoM, pacing)
├── server/
│   ├── data/
│   │   └── pbl.sqlite                       # Generated SQLite database (gitignored)
│   ├── src/
│   │   ├── config.ts                        # File paths, port, deterministic AI config
│   │   ├── app.ts                           # Express app factory & allow-listed PNG route
│   │   ├── index.ts                         # Auto-seed check & HTTP server entrypoint
│   │   ├── db/
│   │   │   ├── schema.sql                   # Relational SQLite schema & indexes
│   │   │   ├── client.ts                    # node:sqlite DatabaseSync & transaction helpers
│   │   │   └── seed.ts                      # Idempotent CSV importer & data-quality auditor
│   │   ├── services/
│   │   │   ├── filterHelper.ts              # SQL WHERE & grade/session expression builder
│   │   │   ├── analyticsService.ts          # Overview KPIs, MoM, grade breakdown, trends
│   │   │   ├── geographyService.ts          # District/block rankings & school drill-down
│   │   │   ├── grantService.ts              # Grants, performance, finance, evidence services
│   │   │   ├── dataQualityService.ts        # Audit summary & 17 checks reader
│   │   │   └── metaService.ts               # Filter options, thresholds, AI status
│   │   └── routes/
│   │       ├── meta.ts
│   │       ├── dashboard.ts
│   │       ├── geography.ts
│   │       ├── grants.ts
│   │       └── dataQuality.ts
│   └── tests/
│       ├── metricsAndRisk.test.ts           # Unit tests for formulas & risk boundaries
│       ├── importAndGrants.test.ts          # Seed idempotency, reconciliation & DQ tests
│       └── api.test.ts                      # Express API & image serving integration tests
├── client/
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── vite.config.ts                       # /api proxy to http://localhost:4000
│   └── src/
│       ├── index.css                        # Tailwind v4 theme & print rules
│       ├── main.tsx
│       ├── App.tsx                          # Sidebar layout, banners & page routing
│       ├── types.ts                         # Frontend API response types
│       ├── api/client.ts                    # Typed fetch helpers
│       ├── utils/format.ts                  # %, number, pp, date & file-size formatters
│       ├── components/
│       │   ├── FilterBar.tsx
│       │   ├── KpiCard.tsx
│       │   ├── RiskBadge.tsx
│       │   └── StatePanels.tsx
│       └── pages/
│           ├── OverviewPage.tsx
│           ├── GeographyPage.tsx
│           ├── GrantReportingPage.tsx
│           ├── EvidencePage.tsx
│           ├── ActionCentrePage.tsx
│           └── DataQualityPage.tsx
├── .gitignore
├── package.json                             # Backend scripts (seed, dev, build, start, test)
├── package-lock.json
├── tsconfig.json
└── README.md
```

---

## 9. Database Design and Tables

The SQLite database (`server/data/pbl.sqlite`) enables `PRAGMA foreign_keys = ON` and uses WAL journal mode on disk. It contains **9 tables**:

| Table | Primary Key | Rows | Foreign Keys / Constraints | Purpose |
|---|---|---:|---|---|
| `schools` | `school_code` | 2,300 | — | Static school master (`school_name`, `district`, `block`). Indexed on `district` and `(district, block)`. |
| `monthly_responses` | `(school_code, reporting_month)` | 6,900 | `school_code → schools` | Monthly survey responses, grade-level enrollment and Science/Math session attendance (`enr_6/7/8`, `att_6/7/8_sci/math`), preserved reported derived columns, and 3 quality flags (`flag_classes_mismatch`, `flag_subject_mismatch`, `flag_zero_enrollment_grade`). |
| `grants` | `grant_id` | 3 | — | Grant header metadata (`donor`, `grant_name`, `period_start`, `period_end`, `covered_districts_raw`). |
| `grant_districts` | `(grant_id, district)` | 12 | `grant_id → grants`, `UNIQUE(district)` | Relational join table mapping each grant to its 4 non-overlapping covered districts. |
| `grant_finance` | `(grant_id, reporting_month, budget_line)` | 45 | `grant_id → grants` | Approved, monthly, reported cumulative, and recomputed cumulative units & rates, plus drift flags (`has_unit_drift`, `has_rate_rounding_drift`) and `finance_note`. |
| `grant_performance` | `(grant_id, reporting_month)` | 9 | `grant_id → grants` | Reporting dates, status, reported outcomes, `reported_risk_status`, `milestone_summary`, and verbatim `draft_report_text`. |
| `evidence_media` | `record_id` | 9 | `grant_id → grants` *(no school FK; no district FK)* | Indexed PNG metadata, `scope_level` (`district` or `grant_group`), `relative_path`, `usage_note`, `asset_exists`, and `file_size_bytes`. |
| `data_quality_checks` | `check_key` | 17 | — | Persisted audit findings (`category`, `severity`, `title`, `affected_count`, `total_count`, `details`, `evaluated_at`). |
| `import_runs` | `run_id` (autoincrement) | Increments per seed | — | Audit log recording timestamps and row counts of every `seed` execution. |

**Design notes:**
- `evidence_media` intentionally has **no `school_code` foreign key** because the index CSV does not link media to individual schools.
- `evidence_media.district` intentionally has **no foreign key** to `schools` or `grant_districts` because 6 September 2025 cards use the grant-wide descriptor `"District Group"`.

---

## 10. Dataset Description

All original files are **synthetic** assessment data:

### Primary PBL School CSVs (23 identical columns each, UTF-8 without BOM)
| File | Month | Rows | Key Columns |
|---|---|---:|---|
| `PBL_School_Response_Data_July_2025.csv` | `2025-07` | 2,300 | `Reporting Month`, `Timestamp`, school name/code, district, `Block Details`, PBL conducted, evidence submitted, classes conducted, subject taught, Class 6–8 enrollment & Science/Math avg. attendance, and 4 `Derived:` columns. |
| `PBL_School_Response_Data_August_2025.csv` | `2025-08` | 2,300 | Identical schema; exact same 2,300 school codes, 38 districts, and 395 blocks. |
| `PBL_School_Response_Data_September_2025.csv` | `2025-09` | 2,300 | Identical schema; exact same 2,300 school codes, 38 districts, and 395 blocks. |

### Grant Reporting CSVs (UTF-8 without BOM)
| File | Rows | Cols | Description |
|---|---:|---:|---|
| `01_Grant_Profile_and_Finance.csv` | 45 | 13 | 3 grants × 3 months × 5 budget lines (`Facilitator orientation`, `Learning material kits`, `Field mentoring visits`, `Monitoring and reporting`, `Program coordination`). |
| `02_Grant_Performance_and_Report_Material.csv` | 9 | 19 | 3 grants × 3 months with due dates, statuses, outcome counts/rates, risk status, milestones, and static `draft_report_text`. |
| `03_Evidence_and_Media_Index.csv` | 9 | 11 | 3 synthetic assets per grant (`MEDIA_*`, `NEWS_*`, `RECOG_*`), referencing PNG files under `images/` via `relative_path`. |

### Grant-to-District Coverage (Zero Overlap)
- **`GRANT_AA_2025` (Donor AA — Learning Support Grant AA):** `District T`, `District G`, `District AK`, `District S` → **661 schools**
- **`GRANT_BB_2025` (Donor BB — Learning Support Grant BB):** `District K`, `District AB`, `District O`, `District L` → **479 schools**
- **`GRANT_CC_2025` (Donor CC — Learning Support Grant CC):** `District J`, `District E`, `District I`, `District F` → **477 schools**
- **26 remaining districts (683 schools)** are not mapped to any grant and appear only in the overall program reporting scope.

### Evidence & Media Assets (9 PNG Files)
- **3 AI-generated photo-style classroom scenes (~2.3–2.5 MB each):** `student_project_activity_photo_01.png` (`MEDIA_AA_01`, `2025-08`, `District T`), `student_project_activity_photo_02.png` (`MEDIA_BB_01`, `2025-08`, `District K`), `student_project_activity_photo_03.png` (`MEDIA_CC_01`, `2025-09`, `District J`).
- **3 synthetic news clipping cards (~42 KB each):** `NEWS_AA_01`, `NEWS_BB_01`, `NEWS_CC_01` (`2025-09`, `"District Group"`).
- **3 synthetic student recognition cards (~40 KB each):** `RECOG_AA_01`, `RECOG_BB_01`, `RECOG_CC_01` (`2025-09`, `"District Group"`).

---

## 11. Backend API Endpoints

Base URL in development: `http://localhost:4000` (proxied automatically from `http://localhost:5173/api`).

| Method | Endpoint | Key Query Params | Scope | Description |
|---|---|---|---|---|
| `GET` | `/api/health` | — | System | Health check returning `status: "ok"` and `ai.provider: "deterministic_only"`. |
| `GET` | `/api/meta/filters` | — | Metadata | Available months, 38 districts, `blocksByDistrict`, grades, `subjectsTaught`, `sessionSubjects`, `riskThresholds`, grant list, AI status, and synthetic-data notice. |
| `GET` | `/api/dashboard/overview` | `month`, `district`, `block`, `grade`, `subjectTaught`, `sessionSubject` | `overall_program` | KPIs, MoM deltas, `riskDistribution`, `gradeBreakdown`, `riskDriver`, and formula notes. |
| `GET` | `/api/dashboard/trends` | `district`, `block`, `grade`, `subjectTaught`, `sessionSubject` | `overall_program` | 3-month progression (`2025-07` → `2025-09`) with MoM `pp` deltas and risk distribution. |
| `GET` | `/api/geography/performance` | Filter params + `level` (`district`\|`block`), `minSchools`, `sortBy`, `order`, `limit` | `overall_program` | Geography table, `topPerformers` (5), `bottomPerformers` (5), `isSmallSample`, `gapToOnTrackPp`, `riskReason`, and grant badge. |
| `GET` | `/api/geography/schools` | Filter params + `riskStatus`, `search`, `page`, `pageSize` | `overall_program` | Paginated school-level drill-down with cross-field mismatch and zero-enrollment flags. |
| `GET` | `/api/grants` | — | `grant_reporting` | Summary of all 3 grants with covered districts, school counts, latest risk, and latest weighted utilization. |
| `GET` | `/api/grants/:grantId/performance` | `month` (optional) | `grant_reporting` | Reported vs. PBL-recomputed metrics, `reconciled` flag, indicator risks, MoM `pp`, milestones, and `sourceDraftTextWarning`. |
| `GET` | `/api/grants/:grantId/finance` | `month` (optional) | `grant_reporting` | 5 budget lines, weighted utilization, unweighted line average, linear pacing benchmark, and unit/rate drift flags. |
| `GET` | `/api/grants/:grantId/evidence` | `month` (optional) | `grant_reporting` | Evidence records for the selected grant/month, or `emptyMonthMessage` when none exist. |
| `GET` | `/api/grants/evidence/all` | `grantId`, `month` (optional) | `grant_reporting` | Cross-grant evidence index with optional filtering. |
| `GET` | `/api/evidence/files/:fileName` | — | Assets | Serves indexed PNG files from `03_Grant_Reporting_Evidence/images/`. Rejects path traversal (`400`) and unindexed files (`404`). |
| `GET` | `/api/review/summary` | `month`, `district`, `block`, `grade`, `subjectTaught`, `sessionSubject` | `overall_program` | Monthly Review Summary: headline, achievements, changes, risks, priority geographies, discussion points, method notes and copy-ready `markdown`. Each line carries the `facts` it was written from. |
| `GET` | `/api/data-quality` | — | Audit | Summary counts, SQLite table row counts, import run count, and all 17 audit checks. |

Invalid query parameters are validated with `zod` and return `HTTP 400`. Unknown `/api/*` routes return `HTTP 404`.

---

## 12. Dashboard Pages and Their Functionality

The sidebar cleanly groups the **7 pages** by reporting scope:

1. **Dashboard Overview** (`Overall Program · 38 Districts`)
   - Interactive `FilterBar` for reporting month, district, cascading block, grade, session slice (`1×` / `2×`), and survey subject (`subjectTaught`).
   - KPI cards for total/participating schools, participation %, evidence submission % (with secondary "of participating" context), and weighted attendance % (with exact denominator shown).
   - Deterministic risk-driver banner explaining which indicator drives overall risk.
   - Jul–Sep Recharts line chart with `75%`, `60%`, and `35%` threshold reference lines, school risk distribution chart, and Class 6/7/8 Science vs. Math vs. Combined breakdown chart & table.
2. **District & Block Performance** (`Overall Program · 38 Districts`)
   - Toggle between `Districts` (38) and `Blocks` (395), filter by `Min schools` (`1`, `3`, `5`, `10`, `20`), and sort any KPI column.
   - Side-by-side **Top 5** and **Bottom 5** horizontal bar charts with school counts (`n`) and small-sample amber flags (`n ≤ 3`).
   - Click any row to open the **School Drill-Down Drawer** with search, risk-tier filtering, pagination, and mismatch flag chips.
3. **Monthly Review Summary** (`Overall Program · 38 Districts`)
   - Uses the same filters as the Overview. Produces a headline with the overall status, **Achievements**, **Changes since last month**, **Risks and gaps**, a **Priority districts / blocks** table and numbered **Discussion points** for the review meeting.
   - Priority list: geographies below On Track, lowest attendance first, at least 10 schools (districts) or 5 schools (blocks), so very small samples do not dominate. Shows districts for the whole program, blocks when a district is selected, and no list for a single block.
   - **Show source numbers** reveals, under every line, the exact values and formulas it was written from.
   - **Copy text**, **Download .md** and **Print / PDF**. July shows a clear "first month, nothing to compare" message instead of an invented change.
   - Logic: `server/src/services/reviewService.ts`; rules are named constants at the top of that file (`REVIEW_MIN_SCHOOLS`, `REVIEW_DECLINE_PP`, `REVIEW_SUBJECT_GAP_PP`).
4. **Grant Performance & Finance** (`Grant Reporting · 12 Districts`)
   - Select between the 3 grants and 3 reporting months with a top summary strip.
   - Displays period dates, due date, report status, milestones, `Reconciled w/ PBL CSVs` badge, and warning banner when static CSV `draft_report_text` contradicts risk status.
   - Outcome KPI cards with MoM `pp`, plus Finance KPIs (`Approved`, `Cumulative Utilized`, `Remaining`, `Weighted Utilization`), linear pacing bar, Approved vs. Utilized bar chart, and budget-line audit table with drift badges.
   - Linked evidence preview and **Rule-Based Grant Report Section** builder with Copy and `.md` download plus citation tags.
5. **Evidence & Media** (`Grant Reporting · 12 Districts`)
   - Filter by grant and month to browse all 9 actual PNG assets served from the backend.
   - Features lazy loading, click-to-enlarge lightbox modal, `Synthetic Asset` badges, file size, scope disclosures (`District T` vs. `"District Group"`), and honest empty states for July 2025 and Grant CC August 2025.
6. **Action Centre** (`Governance & Actions`)
   - Deterministically generates prioritized follow-up actions live from backend API gaps (lowest district with `n ≥ 10`, lowest grade, lowest-attendance grant, contradictory draft texts, `±1` unit finance drift, and cross-field survey audit).
   - Filter by month, scope, and priority. Changing status (`Open`, `In Progress`, `Done`) persists locally in browser `localStorage`.
7. **Data Quality** (`Governance & Actions`)
   - Summary KPI strip (`17` checks: `6` passed, `4` warnings, `7` info), SQLite row counts for the 7 data tables, and total import run count.
   - Filter checks by severity (`All`, `Warnings`, `Info`, `Passed`), inspect progress bars and explanations, and review methodology reference cards.

Every page includes **loading skeletons**, **empty states**, and **API error panels with Retry buttons**.

---

## 13. Data Processing and Calculation Methodology

All formulas live in `shared/metrics.ts` and are verified by automated tests.

| Metric | Validated Formula | Notes |
|---|---|---|
| **Total Schools** | `COUNT(rows in filtered slice)` | `2,300` per month overall. |
| **Participating Schools** | `COUNT(conducted = 1)` | Identical across all 6,900 rows to `classes != "Not conducted"`, `subject != "Not applicable"`, and `total_attendance > 0`. |
| **Participation %** | `(participating_schools / total_schools) × 100` | Jul: `73.35%`, Aug: `82.57%`, Sep: `92.13%`. |
| **Evidence Submission %** | **Primary:** `(evidence_schools / total_schools) × 100` | Matches `02_Grant_Performance_and_Report_Material.csv` (`9/9`). Jul: `46.70%`, Aug: `60.65%`, Sep: `75.39%`. Secondary context shows `% of participating` (`63.66%` / `73.46%` / `81.83%`). |
| **Total Enrollment** | `SUM(selected grade enrollment columns)` | `402,142` total (`Class 6`: `142,699`, `Class 7`: `134,407`, `Class 8`: `125,036`). |
| **Combined Attendance % (`2×`)** | `SUM(Science + Math attendance) / (2 × SUM(enrollment)) × 100` | **0 mismatches across all 6,900 rows.** Required because each grade has **2 sessions** (Science and Math). Jul: `43.46%`, Aug: `52.05%`, Sep: `60.59%`. |
| **Single-Session Slice (`1×`)** | `SUM(Science OR Math attendance) / (1 × SUM(enrollment)) × 100` | Used only when `sessionSubject` is explicitly set to `science` or `math`. Example (Sep Class 6): Science `58.61%`, Math `57.51%`. |
| **Survey Subject Filter (`subjectTaught`)** | `WHERE subject_taught = ?` + **`2×` denominator** | Single-subject survey responses (`1,669` rows) still contain non-zero attendance in both Science and Math sessions, so the `2×` denominator is preserved. |
| **Zero-Enrollment Guard** | If `enrollment == 0`, return `null` (displayed as `N/A`) | Prevents `NaN` or `Infinity` (8 schools have `0` enrollment in one or more grades). |
| **Month-over-Month (MoM)** | Rates: `current_% − previous_%` (in **percentage points, `pp`**). Counts: `current − previous` and relative `%` (`null` if previous is `0`). | July (`2025-07`) returns `null` (`N/A` baseline month). Rate deltas are computed from displayed 2-decimal percentages so `current − previous === deltaPp` exactly on screen. |

---

## 14. Risk Classification (75%, 60%, 35% Thresholds)

Implemented strictly in code inside `shared/riskRules.ts` (never delegated to AI):

| Rate Range | Classification |
|---|---|
| **`≥ 75%`** | **On Track** |
| **`60%` to `< 75%`** | **Behind** |
| **`35%` to `< 60%`** | **At Risk** |
| **`< 35%`** | **Critical** |
| `null` (zero enrollment / no rows) | **`N/A`** (unclassified) |

- **Exact rational boundary checks:** `classifyRiskRatio(numerator, denominator)` evaluates `numerator * 100 >= threshold * denominator` to avoid IEEE-754 floating-point boundary errors (`0.6000 → Behind`, `0.7500 → On Track`, `0.3499 → Critical`).
- **Indicator vs. Overall Risk:** Participation %, Evidence %, and Attendance % each receive their own badge. Overall row/geography/grant risk strictly follows `risk(attendance_rate)`, matching all **6,900** PBL records and all **9** grant-month records.
- **Verified overall school distribution by month:**
  - `2025-07`: On Track `232` | Behind `761` | At Risk `661` | Critical `646` (Overall: `At Risk`)
  - `2025-08`: On Track `517` | Behind `838` | At Risk `512` | Critical `433` (Overall: `At Risk`)
  - `2025-09`: On Track `760` | Behind `879` | At Risk `450` | Critical `211` (Overall: `Behind`)

---

## 15. District and Block-Level Analysis

- Covers **38 districts** and **395 blocks** (every block name is globally unique and belongs to exactly one district).
- Every row shows school count (`n`), participation %, evidence %, attendance %, attendance MoM `pp`, gap to the `75%` On Track threshold, grant coverage tag (if inside one of the 12 grant districts), and risk badge.
- **Small-sample protection:** `3` districts have `≤ 3` schools (`District Q`, `District AF`, `District AG`) and `82` blocks have only `1` school. The UI flags `n ≤ 3` rows with a `small n` badge and provides a `Min schools` dropdown (`n ≥ 1, 3, 5, 10, 20`) to prevent tiny units from distorting Top 5 / Bottom 5 comparisons.
- **School-level drill-down:** Clicking any district or block opens a paginated modal listing individual schools, their survey attributes, attendance %, risk status, and cross-field mismatch flags.

---

## 16. Grant Finance and Utilization Analysis

- **Weighted Utilization Formula (Primary):**  
  `Weighted Utilization % = SUM(reported_cumulative_utilized_units) / SUM(approved_budget_units) × 100`  
  *(Unweighted average of budget-line percentages is displayed only for transparency comparison.)*
- **Linear Time-Elapsed Pacing Benchmark:**  
  Grant spend is **not** evaluated with the `75/60/35` performance risk thresholds, which would falsely mark normal Month 1 spending (~31%) as `Critical`. Instead, cumulative utilization is compared against elapsed period share on the 3-month grant:
  - Month 1 (`2025-07`): `33.33%` benchmark
  - Month 2 (`2025-08`): `66.67%` benchmark
  - Month 3 (`2025-09`): `100.00%` benchmark
  - Variance bands: `> +10 pp` = **Ahead of pace** | `-10 to +10 pp` = **On pace** | `-25 to -10 pp` = **Slightly behind pace** | `< -25 pp` = **Under-utilized**.
- **Verified September 2025 Totals:**
  - `GRANT_AA_2025`: `341 / 425` units (**`80.24%`**, `Slightly behind pace`)
  - `GRANT_BB_2025`: `291 / 359` units (**`81.06%`**, `Slightly behind pace`)
  - `GRANT_CC_2025`: `251 / 316` units (**`79.43%`**, `Slightly behind pace`)
- **Drift Transparency:** Reported CSV values are always preserved alongside recomputed values. `4 / 45` lines have a `±1` unit difference between `SUM(monthly_utilized_units)` and reported `cumulative_utilized_units`, and `39 / 45` lines have `> 0.05 pp` rounding drift vs. `cumulative / approved`.
- **Reconciliation & Static Text Warning:** All **9/9** grant-month performance records reconcile 100% with the primary PBL CSVs. Two static CSV `draft_report_text` rows (`GRANT_BB_2025` & `GRANT_CC_2025`, `2025-09`) say *"Core indicators are on track"* despite `Behind` risk status and are flagged openly.

---

## 17. Evidence Tracking

- Assets are loaded via `03_Evidence_and_Media_Index.csv` and verified on disk (`9 / 9` PNGs exist).
- Served strictly through `GET /api/evidence/files/:fileName`, which verifies the filename exists in SQLite's `evidence_media` table and stays inside `03_Grant_Reporting_Evidence/` (blocking path traversal with `400` and unindexed files with `404`).
- **Scope accuracy:** No assets map to individual schools. The 3 classroom photos map to specific covered districts (`District T`, `District K`, `District J`); the 6 news/recognition cards map to `"District Group"` (grant-wide).
- **Empty-month honesty:** `2025-07` (all 3 grants) and `2025-08` (`GRANT_CC_2025`) have `0` indexed assets. Both the API and UI return a clear empty-state message without fabricating evidence.
- All images display a visible **Synthetic Asset** badge and full disclosure note inside the lightbox modal.

---

## 18. Data Quality Checks

During each seed run, `server/src/db/seed.ts` executes and persists **17 checks**:

### Passed (6)
- Missing or blank cells across all 6 CSVs: `0 / 159,555`
- PBL derived columns match `2×` formula & `75/60/35` risk rules: `0 / 6,900` mismatches
- Session attendance exceeds class enrollment: `0 / 6,900`
- Evidence marked `Yes` when PBL not conducted: `0 / 6,900`
- Grant performance reconciles exactly with primary PBL CSVs: `0 / 9` mismatches (`9/9` exact)
- Evidence index files missing from disk: `0 / 9`

### Warnings (4)
- **Classes conducted vs. non-zero attendance mismatch:** `1,858 / 6,900` rows (schools selected partial classes yet entered attendance in other classes).
- **Subject taught vs. both Science & Math attendance recorded:** `1,669 / 6,900` rows (`subjectTaught` keeps `2×`; `sessionSubject` slice uses `1×`).
- **Grant finance `±1` unit cumulative drift vs. sum of monthly units:** `4 / 45` budget-line rows.
- **Source `draft_report_text` contradicts `Behind` risk status:** `2 / 9` grant-month rows (`GRANT_BB_2025` & `GRANT_CC_2025`, `2025-09`).

### Informational Notes (7)
- Schools changing reported subject across Jul–Sep: `1,010 / 2,300`
- Schools with zero enrollment in one or more grades: `8 / 2,300`
- Small-sample districts (`≤ 3` schools): `3 / 38`
- Single-school blocks (`n = 1`): `82 / 395`
- Districts not mapped to any grant: `26 / 38`
- Grant finance utilization rate rounding difference (`> 0.05 pp`): `39 / 45`
- Grant-month combinations with `0` linked media assets: `4 / 9`

---

## 19. AI and Reporting Approach

- **Current implementation: Deterministic and rule-based only. No LLM is integrated.**
- `GET /api/health` and `GET /api/meta/filters` explicitly expose:
  ```json
  {
    "provider": "deterministic_only",
    "serverAiEnabled": false,
    "mode": "deterministic"
  }
  ```
- **Why this approach:** Ensures zero hallucinated achievements, locations, finance numbers, or evidence; zero API-key setup for reviewers; and instant, repeatable grant report generation.
- **Grant report workflow:** Verified JSON facts are fetched from the backend API → displayed separately in the fact panel → assembled into a structured Markdown section in `GrantReportingPage.tsx` with explicit citation markers (`[KPI]`, `[FIN]`, `[MILESTONE]`, `[MEDIA]`) and synthetic-data disclaimers.
- **Ready for future optional LLM:** The architecture keeps all calculations, risk rules, and finance logic completely outside any narrative layer so an optional LLM adapter can later receive *only* a verified JSON fact packet and fall back to the deterministic template whenever disabled or unavailable.

---

## 20. Installation Requirements

- **Operating System:** Windows 10/11 (also works on macOS/Linux)
- **Shell:** Windows PowerShell 5.1+
- **Node.js:** `>= 22.5.0` (required for built-in `node:sqlite`; tested and verified on **`v24.11.1`**)
- **npm:** Included with Node.js (tested and verified on **`11.6.2`**)
- **External Database:** **None required** (SQLite runs locally in `server/data/pbl.sqlite`)
- **API Keys / `.env`:** **None required**

---

## 21. Step-by-Step Windows Setup Instructions

Open **Windows PowerShell** inside the project root folder:

```powershell
# 1. Verify Node.js and npm versions (Node >= 22.5.0 required)
node -v
npm -v

# 2. Install backend dependencies (root package.json)
npm install

# 3. Install frontend dependencies (client/package.json)
npm --prefix client install

# 4. Seed the SQLite database from all 6 original CSV files (idempotent)
npm run seed

# 5. Build the TypeScript backend and Vite React frontend
npm run typecheck
npm run build
npm --prefix client run build
```

> **Note:** On first backend start, `server/src/index.ts` also checks whether `schools` is empty and automatically runs `runSeed()` if needed.

---

## 22. How to Run the Backend and Frontend

Run the backend and frontend in **two separate Windows PowerShell terminals** from the project root directory.

### Terminal 1 — Backend API (`http://localhost:4000`)
```powershell
# Production build (recommended after running npm run build)
npm start

# OR watch mode during development
npm run dev
```

Verify the backend is healthy by visiting `http://localhost:4000/api/health` or running:
```powershell
Invoke-RestMethod http://localhost:4000/api/health
```

### Terminal 2 — Frontend UI (`http://localhost:5173`)
```powershell
# Development server with Vite proxy (/api -> http://localhost:4000)
npm --prefix client run dev
```

Open **`http://localhost:5173`** in your browser.

*(Optional: to serve the compiled production frontend bundle instead, run `npm --prefix client run preview` and open `http://localhost:4173`.)*

---

## 22a. Deployment (live demo on Render)

The app is deployed as **one Render web service**: Express serves both the API (`/api/*`) and the built React screens (`client/dist`), so there is a single URL and no cross-origin set-up.

- **Why not Vercel:** the backend is a long-running Express server with a SQLite file. Vercel runs short-lived serverless functions, which suit neither.
- **Why no paid disk:** all data is read-only and comes from the CSV files in the repo. On every start the server finds an empty database and rebuilds it from the CSVs (about 2 seconds), so nothing is lost when Render restarts the service.
- **Settings** are in `render.yaml` (Render Blueprint):
  - Build: `npm ci --include=dev && npm run build:all` (server TypeScript build + client install + Vite build)
  - Start: `npm start`
  - Health check: `/api/health`
  - Node version: 22 (`NODE_VERSION` and `.node-version`)
- **Free plan note:** the service sleeps after about 15 minutes without visits; the first visit after that takes up to a minute to wake it.

To run the production set-up locally (one port, like Render):

```powershell
npm run build:all
npm start            # open http://localhost:4000
```

---

## 23. How to Run Tests

From the project root in Windows PowerShell:

```powershell
# Run all 35 backend automated tests across 8 suites
npm test

# Type-check backend TypeScript
npm run typecheck

# Verify frontend TypeScript & production build
npm --prefix client run build

# Verify CSV import idempotency (run twice; table counts remain identical)
npm run seed
npm run seed
```

**What the 35 automated tests cover:**
1. **`metricsAndRisk.test.ts`** — `2×` combined vs. `1×` single-session attendance, zero-enrollment `null` handling, total-schools primary evidence denominator, exact `75 / 60 / 35` boundaries & rational ratios, MoM `pp` & count deltas (including July `null` and zero previous count), weighted grant utilization, and linear pacing benchmarks.
2. **`importAndGrants.test.ts`** — Double-run idempotent import of all 6 CSVs, `9/9` grant-to-PBL reconciliation, `2` contradictory `draft_report_text` flags, `4` unit drifts & `39` rounding drifts, empty-month evidence handling, all `17` data-quality checks, and `subjectTaught` (`2×`) vs. `sessionSubject` (`1×`) semantics.
3. **`api.test.ts`** — Live HTTP checks for `/api/health`, `/api/meta/filters`, `/api/dashboard/overview`, `/api/dashboard/trends`, `/api/geography/performance`, `/api/grants/*`, `/api/data-quality`, allow-listed PNG serving (`200`), path-traversal blocking (`400`), unindexed asset blocking (`404`), and invalid query validation (`400`).
4. **`reviewSummary.test.ts`** — Monthly Review Summary uses the same numbers as the Overview, every line carries source facts, July says "first month" instead of inventing a change, priority districts are below On Track / worst first / meet the minimum school count, the list switches to blocks inside a district and disappears for a single block, `/api/review/summary` returns Markdown, and a malformed month returns `400`.

---

## 24. Known Limitations

- **Synthetic data only:** All datasets, financial units, narratives, and evidence media are synthetic assessment files.
- **No LLM integration yet:** Report sections are generated deterministically via rule-based templates (intentional: the brief requires the app to work fully with AI disabled).
- **Action Centre status persistence:** Action items are derived dynamically from live API gaps, and status updates (`Open`, `In Progress`, `Done`) are saved locally in browser `localStorage` rather than a backend database table.
- **No authentication / RBAC:** Suitable for local review and assessment demos; multi-user roles and login should be added before production deployment.
- **Node 24 `node:sqlite` notice:** Running backend commands prints Node's harmless `ExperimentalWarning: SQLite is an experimental feature`.
- **Minor tooling warnings (non-blocking):**
  - `npm audit` on the root backend reported 2 transitive dependency vulnerabilities (1 moderate, 1 high).
  - `npm --prefix client install` noted `recharts@2.15.4` is deprecated in favor of Recharts v3 (`0` vulnerabilities in `client/`).
  - Vite logs a bundle-size info warning (`> 500 kB` minified JS, primarily due to Recharts).
- **Survey cross-field artifacts:** `1,858` class mismatches and `1,669` subject mismatches exist in the original synthetic CSVs and are intentionally flagged rather than altered.
- **No school-level media mapping & sparse months:** Evidence images cannot be filtered by individual school, and `4` grant-month pairs have no linked assets.

---

## 25. Future Enhancements

- **Database migration to PostgreSQL / Supabase** for concurrent multi-user production deployments.
- **Backend-persisted Action Centre** (`action_items` table + `GET/POST/PATCH /api/actions` endpoints) with owner notifications and audit history.
- **Optional guarded LLM integration** behind a global runtime AI toggle (`AI_ENABLED` env + UI toggle) that passes *only* verified JSON fact packets, validates generated numbers/IDs, and automatically falls back to deterministic templates on error.
- **Program Reporting Assistant page** (district/block narrative drafts) and DOCX export for the Monthly Review Summary.
- **Authentication, RBAC & audit logging** separating leadership, M&E, grant manager, and district-lead views.
- **Frontend optimizations:** Route-level code-splitting (smaller Vite chunks), upgrade to Recharts v3, and responsive image thumbnails for the 2.3–2.5 MB classroom photos.
- **CI/CD pipeline** running `typecheck`, `build`, `seed` idempotency, and `npm test` on every pull request.

---

## 26. Conclusion

The **PBL Program Intelligence & Grant Reporting Assistant** delivers a clean, fully tested, explainable end-to-end solution linking raw monthly PBL survey exports and grant evidence packages to leadership review insights and grant-ready reporting. By prioritizing deterministic calculations, exact reconciliation, transparent data-quality auditing, and strict separation between overall program and grant scopes, the platform gives program teams reliable decision support today—while remaining cleanly architected for future LLM-assisted narratives and production scaling.
