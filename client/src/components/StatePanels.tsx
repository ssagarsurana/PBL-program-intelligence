import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function LoadingGrid({ cards = 4 }: { cards?: number }) {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div
            key={i}
            className="h-32 rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-3 w-40 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="h-72 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-rose-900">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div className="flex-1">
          <h3 className="text-sm font-semibold">Unable to load data from backend API</h3>
          <p className="mt-1 text-sm text-rose-700">{message}</p>
          <p className="mt-1 text-xs text-rose-600">
            Make sure the backend server is running (locally: <code className="rounded bg-rose-100 px-1 py-0.5">http://localhost:4000</code>).
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry request
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyPanel({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3 text-slate-400">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
    </div>
  );
}
