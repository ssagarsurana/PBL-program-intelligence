import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolve workspace root cleanly whether running via tsx (server/src/config.ts)
 * or compiled JS (dist/server/src/config.js).
 */
function resolveWorkspaceRoot(): string {
  const normalized = __dirname.replace(/\\/g, '/');
  if (normalized.includes('/dist/server/src')) {
    return path.resolve(__dirname, '..', '..', '..');
  }
  return path.resolve(__dirname, '..', '..');
}

export const WORKSPACE_ROOT = resolveWorkspaceRoot();

export const ORIGINAL_DATA_PATHS = {
  pblMonthlyCsvs: [
    {
      month: '2025-07',
      path: path.join(
        WORKSPACE_ROOT,
        '02_Primary_PBL_Data',
        'csv_exports',
        'PBL_School_Response_Data_July_2025.csv'
      ),
    },
    {
      month: '2025-08',
      path: path.join(
        WORKSPACE_ROOT,
        '02_Primary_PBL_Data',
        'csv_exports',
        'PBL_School_Response_Data_August_2025.csv'
      ),
    },
    {
      month: '2025-09',
      path: path.join(
        WORKSPACE_ROOT,
        '02_Primary_PBL_Data',
        'csv_exports',
        'PBL_School_Response_Data_September_2025.csv'
      ),
    },
  ],
  grantFinanceCsv: path.join(
    WORKSPACE_ROOT,
    '03_Grant_Reporting_Evidence',
    'csv',
    '01_Grant_Profile_and_Finance.csv'
  ),
  grantPerformanceCsv: path.join(
    WORKSPACE_ROOT,
    '03_Grant_Reporting_Evidence',
    'csv',
    '02_Grant_Performance_and_Report_Material.csv'
  ),
  evidenceMediaIndexCsv: path.join(
    WORKSPACE_ROOT,
    '03_Grant_Reporting_Evidence',
    'csv',
    '03_Evidence_and_Media_Index.csv'
  ),
  evidenceBaseDir: path.join(WORKSPACE_ROOT, '03_Grant_Reporting_Evidence'),
  evidenceImagesDir: path.join(WORKSPACE_ROOT, '03_Grant_Reporting_Evidence', 'images'),
} as const;

export const SERVER_CONFIG = {
  port: Number(process.env.PORT ?? 4000),
  dbPath:
    process.env.SQLITE_DB_PATH ??
    path.join(WORKSPACE_ROOT, 'server', 'data', 'pbl.sqlite'),
  schemaPath: path.join(WORKSPACE_ROOT, 'server', 'src', 'db', 'schema.sql'),
  /** Built React screens (client/dist). Served by Express when present, so one deployment runs the whole app. */
  clientDistDir: process.env.CLIENT_DIST_DIR ?? path.join(WORKSPACE_ROOT, 'client', 'dist'),
  ai: {
    provider: 'deterministic_only' as const,
    serverAiEnabled: false as const,
    mode: 'deterministic' as const,
    message:
      'Deterministic calculations and rule-based logic only. No LLM is integrated.',
  },
  syntheticDataNotice:
    'All data, school codes, district/block labels, grant profiles, finance units, writeups, and evidence images are synthetic and for assessment use only.',
} as const;
