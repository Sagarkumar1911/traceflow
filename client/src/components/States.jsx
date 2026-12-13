import { errorMessage } from '../api/client';

export function Spinner({ className = 'h-5 w-5' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600 ${className}`}
      aria-hidden="true"
    />
  );
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div
      className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500"
      role="status"
    >
      <Spinner /> {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div
      className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"
      role="alert"
    >
      <p className="font-medium">Could not load this data.</p>
      <p className="mt-1">{errorMessage(error)}</p>
      {onRetry && (
        <button type="button" className="btn-secondary btn-sm mt-3" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="rounded-md border border-dashed border-slate-300 px-6 py-10 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

/** Shows loading / error / empty states, or the children when there is data. */
export function AsyncContent({ loading, error, data, isEmpty, empty, onRetry, children }) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (loading && !data) return <LoadingState />;
  if (data && isEmpty?.(data)) return empty;
  return data ? children(data) : null;
}
