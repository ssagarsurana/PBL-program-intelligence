import { useEffect, useState } from 'react';
import {
  BarChart3,
  BotOff,
  ClipboardList,
  FileSpreadsheet,
  Image as ImageIcon,
  LayoutDashboard,
  ListChecks,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from './api/client';
import type { DashboardFilters, FilterMetadataResponse } from './types';
import { ErrorPanel, LoadingGrid } from './components/StatePanels';
import { OverviewPage } from './pages/OverviewPage';
import { GeographyPage } from './pages/GeographyPage';
import { GrantReportingPage } from './pages/GrantReportingPage';
import { EvidencePage } from './pages/EvidencePage';
import { ActionCentrePage } from './pages/ActionCentrePage';
import { DataQualityPage } from './pages/DataQualityPage';
import { MonthlyReviewPage } from './pages/MonthlyReviewPage';

type PageKey =
  | 'overview'
  | 'geography'
  | 'review'
  | 'grants'
  | 'evidence'
  | 'actions'
  | 'quality';

const DEFAULT_FILTERS: DashboardFilters = {
  month: '2025-09',
  district: undefined,
  block: undefined,
  grade: 'all',
  subjectTaught: 'all',
  sessionSubject: 'all',
};

const NAV_ITEMS: Array<{
  key: PageKey;
  label: string;
  group: 'program' | 'grant' | 'audit';
  icon: typeof LayoutDashboard;
}> = [
  { key: 'overview', label: 'Dashboard Overview', group: 'program', icon: LayoutDashboard },
  { key: 'geography', label: 'District & Block Perf.', group: 'program', icon: BarChart3 },
  { key: 'review', label: 'Monthly Review Summary', group: 'program', icon: ClipboardList },
  { key: 'grants', label: 'Grant Perf. & Finance', group: 'grant', icon: FileSpreadsheet },
  { key: 'evidence', label: 'Evidence & Media', group: 'grant', icon: ImageIcon },
  { key: 'actions', label: 'Action Centre', group: 'audit', icon: ListChecks },
  { key: 'quality', label: 'Data Quality', group: 'audit', icon: ShieldCheck },
];

export default function App() {
  const [page, setPage] = useState<PageKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [meta, setMeta] = useState<FilterMetadataResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [metaReload, setMetaReload] = useState(0);

  const [filters, setFilters] = useState<DashboardFilters>(DEFAULT_FILTERS);
  const [evidenceFilter, setEvidenceFilter] = useState<{ grantId: string; month: string }>({
    grantId: '',
    month: '',
  });

  useEffect(() => {
    let active = true;
    setMetaError(null);
    api
      .getMetaFilters()
      .then((res) => {
        if (!active) return;
        setMeta(res);
        if (res.months.length > 0 && !res.months.includes(filters.month)) {
          setFilters((prev) => ({
            ...prev,
            month: res.months[res.months.length - 1],
          }));
        }
      })
      .catch((err: Error) => {
        if (!active) return;
        setMetaError(err.message);
      });
    return () => {
      active = false;
    };
  }, [metaReload]);

  const navigateEvidence = (grantId: string, month: string) => {
    setEvidenceFilter({ grantId, month });
    setPage('evidence');
  };

  const renderGroup = (group: 'program' | 'grant' | 'audit', title: string) => (
    <div className="space-y-1">
      <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </div>
      {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
        const Icon = item.icon;
        const active = page === item.key;
        const activeStyle =
          group === 'grant'
            ? 'bg-indigo-600/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/30'
            : 'bg-teal-600/20 text-teal-200 ring-1 ring-inset ring-teal-400/30';
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              if (item.key !== 'evidence') {
                setPage(item.key);
              } else {
                setEvidenceFilter({ grantId: '', month: '' });
                setPage('evidence');
              }
              setMobileNavOpen(false);
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
              active
                ? activeStyle
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="border-b border-slate-800 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-teal-400">
              Mantra4Change
            </div>
            <div className="mt-0.5 text-sm font-bold leading-tight text-white">
              PBL Program Intelligence
            </div>
            <div className="text-[11px] text-slate-400">
              &amp; Grant Reporting Assistant
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {renderGroup('program', 'Overall Program (38 Districts)')}
        {renderGroup('grant', 'Grant Reporting (12 Districts)')}
        {renderGroup('audit', 'Governance & Actions')}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-[11px] text-slate-200">
          <BotOff className="h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <div className="font-semibold text-white">AI Mode: Off</div>
            <div className="text-[10px] text-slate-400">Deterministic / Mock Only</div>
          </div>
        </div>
        <div className="text-[10px] leading-relaxed text-slate-500">
          Synthetic assessment package · Jul–Sep 2025 · Exact 75/60/35 risk thresholds.
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/60 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside className="h-full w-64 shrink-0" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Banner */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-amber-200/80 bg-amber-50/90 px-4 py-2 text-[11px] text-amber-900 backdrop-blur-xs lg:px-8 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-amber-300 bg-white p-1.5 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate">
              <strong>Synthetic Assessment Data:</strong> All metrics, school codes, grants, finance units, and media assets are synthetic.
            </span>
          </div>
          <span className="hidden shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 sm:inline-flex">
            {meta ? `Backend Connected · ${meta.aiStatus.mode}` : 'Connecting to API…'}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-8">
          {metaError ? (
            <ErrorPanel
              message={metaError}
              onRetry={() => setMetaReload((r) => r + 1)}
            />
          ) : !meta ? (
            <LoadingGrid cards={4} />
          ) : page === 'overview' ? (
            <OverviewPage
              meta={meta}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() =>
                setFilters({ ...DEFAULT_FILTERS, month: filters.month })
              }
            />
          ) : page === 'geography' ? (
            <GeographyPage
              meta={meta}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() =>
                setFilters({ ...DEFAULT_FILTERS, month: filters.month })
              }
            />
          ) : page === 'review' ? (
            <MonthlyReviewPage
              meta={meta}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() =>
                setFilters({ ...DEFAULT_FILTERS, month: filters.month })
              }
            />
          ) : page === 'grants' ? (
            <GrantReportingPage
              months={meta.months}
              onNavigateEvidence={navigateEvidence}
            />
          ) : page === 'evidence' ? (
            <EvidencePage
              meta={meta}
              initialGrantId={evidenceFilter.grantId}
              initialMonth={evidenceFilter.month}
            />
          ) : page === 'actions' ? (
            <ActionCentrePage meta={meta} />
          ) : (
            <DataQualityPage />
          )}
        </main>
      </div>
    </div>
  );
}
