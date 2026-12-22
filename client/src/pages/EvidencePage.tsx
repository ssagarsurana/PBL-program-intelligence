import { useEffect, useState } from 'react';
import { Image as ImageIcon, Maximize2, Newspaper, X } from 'lucide-react';
import { api } from '../api/client';
import type { EvidenceMediaItem, EvidenceResponse, FilterMetadataResponse } from '../types';
import { EmptyPanel, ErrorPanel, LoadingGrid } from '../components/StatePanels';
import { fmtFileSize, fmtMonth } from '../utils/format';

export function EvidencePage({
  meta,
  initialGrantId = '',
  initialMonth = '',
}: {
  meta: FilterMetadataResponse;
  initialGrantId?: string;
  initialMonth?: string;
}) {
  const [grantId, setGrantId] = useState<string>(initialGrantId);
  const [month, setMonth] = useState<string>(initialMonth);
  const [data, setData] = useState<EvidenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<EvidenceMediaItem | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setGrantId(initialGrantId);
  }, [initialGrantId]);

  useEffect(() => {
    setMonth(initialMonth);
  }, [initialMonth]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getGrantEvidence(grantId || undefined, month || undefined)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [grantId, month, reloadTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
            Grant Reporting Scope · Synthetic Media Assets
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Evidence & Media Index
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Actual PNG assets served from <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">03_Grant_Reporting_Evidence/images/</code> via allow-listed backend endpoint. Assets are mapped at grant-month level, not to individual schools.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            value={grantId}
            onChange={(e) => setGrantId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Grants (3)</option>
            {meta.grants.map((g) => (
              <option key={g.grantId} value={g.grantId}>
                {g.grantName} ({g.donor})
              </option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-xs focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Months</option>
            {meta.months.map((m) => (
              <option key={m} value={m}>
                {fmtMonth(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <ErrorPanel message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading || !data ? (
        <LoadingGrid cards={3} />
      ) : data.count === 0 ? (
        <EmptyPanel
          title="No media assets indexed for this selection"
          description={
            data.emptyMonthMessage ??
            'No evidence records match the selected grant and month. No assets are fabricated.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((item) => (
            <article
              key={item.recordId}
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                {item.imageUrl ? (
                  <>
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                    <button
                      type="button"
                      onClick={() => setLightbox(item)}
                      className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs transition hover:bg-slate-900"
                    >
                      <Maximize2 className="h-3 w-3" />
                      Enlarge
                    </button>
                  </>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Asset missing on disk
                  </div>
                )}
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50/95 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900">
                  Synthetic Asset
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                    {item.recordType === 'news_clipping' ? (
                      <Newspaper className="h-3.5 w-3.5" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" />
                    )}
                    {item.recordId}
                  </span>
                  <span>{fmtMonth(item.reportingMonth)}</span>
                </div>

                <h2 className="mt-1.5 text-sm font-bold text-slate-900">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {item.summaryOrCaption}
                </p>

                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <div className="flex justify-between gap-2">
                    <span>Grant / Donor:</span>
                    <span className="font-medium text-slate-700">{item.grantId} ({item.donor})</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Scope:</span>
                    <span className="font-medium text-slate-700">
                      {item.district} ({item.scopeLevel === 'grant_group' ? 'Grant-wide' : 'District-level'})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>File size:</span>
                    <span className="tabular-nums text-slate-700">{fmtFileSize(item.fileSizeBytes)}</span>
                  </div>
                  <p className="rounded bg-slate-50 px-2 py-1 text-[10px] text-slate-500">
                    {item.schoolMappingNote}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightbox && lightbox.imageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {lightbox.recordId} — {lightbox.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {lightbox.grantId} · {fmtMonth(lightbox.reportingMonth)} · {lightbox.district} · {lightbox.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[70vh] items-center justify-center bg-slate-900 p-4">
              <img
                src={lightbox.imageUrl}
                alt={lightbox.title}
                className="max-h-[65vh] w-auto rounded object-contain"
              />
            </div>
            <div className="border-t border-slate-200 bg-amber-50/60 px-5 py-2.5 text-xs text-amber-900">
              <strong>Disclosure:</strong> {lightbox.usageNote}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
