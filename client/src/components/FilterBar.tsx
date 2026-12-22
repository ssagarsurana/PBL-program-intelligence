import { Filter, RotateCcw } from 'lucide-react';
import type {
  DashboardFilters,
  FilterMetadataResponse,
  GradeFilter,
  SessionSubject,
  SubjectTaughtFilter,
} from '../types';
import { fmtMonth } from '../utils/format';

export function FilterBar({
  meta,
  filters,
  onChange,
  onReset,
  showBlock = true,
}: {
  meta: FilterMetadataResponse;
  filters: DashboardFilters;
  onChange: (next: DashboardFilters) => void;
  onReset: () => void;
  showBlock?: boolean;
}) {
  const availableBlocks = filters.district
    ? meta.blocksByDistrict[filters.district] ?? []
    : [];

  const isFiltered =
    Boolean(filters.district) ||
    Boolean(filters.block) ||
    filters.grade !== 'all' ||
    filters.subjectTaught !== 'all' ||
    filters.sessionSubject !== 'all';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs no-print">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Filter className="h-3.5 w-3.5 text-teal-600" />
          Program Review Filters
        </div>
        {isFiltered && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
          >
            <RotateCcw className="h-3 w-3" />
            Reset filters
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">Reporting Month</span>
          <select
            value={filters.month}
            onChange={(e) => onChange({ ...filters, month: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            {meta.months.map((m) => (
              <option key={m} value={m}>
                {fmtMonth(m)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">District</span>
          <select
            value={filters.district ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                district: e.target.value || undefined,
                block: undefined,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            <option value="">All Districts ({meta.districts.length})</option>
            {meta.districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        {showBlock && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-600">Block</span>
            <select
              value={filters.block ?? ''}
              disabled={!filters.district}
              onChange={(e) =>
                onChange({
                  ...filters,
                  block: e.target.value || undefined,
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            >
              <option value="">
                {filters.district
                  ? `All Blocks (${availableBlocks.length})`
                  : 'Select district first'}
              </option>
              {availableBlocks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">Grade (Class)</span>
          <select
            value={filters.grade}
            onChange={(e) =>
              onChange({ ...filters, grade: e.target.value as GradeFilter })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            {meta.grades.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">
            Session Slice (Denominator)
          </span>
          <select
            value={filters.sessionSubject}
            onChange={(e) =>
              onChange({
                ...filters,
                sessionSubject: e.target.value as SessionSubject,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            {meta.sessionSubjects.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-600">
            Survey Subject (keeps 2×)
          </span>
          <select
            value={filters.subjectTaught}
            onChange={(e) =>
              onChange({
                ...filters,
                subjectTaught: e.target.value as SubjectTaughtFilter,
              })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          >
            <option value="all">All Responses</option>
            {meta.subjectsTaught.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
