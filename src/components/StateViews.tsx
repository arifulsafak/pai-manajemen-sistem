import React from 'react';
import { AlertCircle, Inbox, RotateCcw } from 'lucide-react';

export function LoadingState({ message = 'Memuat data...' }: { message?: string }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-[var(--fig-radius-xl)] border border-line bg-surface px-6 py-12 text-center shadow-[var(--fig-shadow-xs)]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className="h-8 w-8 rounded-full border-2 border-brand-100 border-t-brand-600 animate-spin"
        aria-hidden="true"
      />
      <p className="mt-3 text-sm font-medium text-ink-muted">{message}</p>
    </div>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="divide-y divide-line rounded-[var(--fig-radius-xl)] border border-line bg-surface shadow-[var(--fig-shadow-xs)]"
      role="status"
      aria-busy="true"
      aria-label="Memuat baris data"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse"
        >
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/3 rounded bg-brand-100" />
            <div className="h-3 w-1/2 rounded bg-surface-muted" />
          </div>
          <div className="h-3.5 w-20 rounded bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--fig-radius-xl)] border border-dashed border-line-strong bg-surface-muted px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700 border border-brand-200">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-muted leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-[var(--fig-shadow-xs)] hover:bg-brand-700 disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Gagal memuat data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-[var(--fig-radius-xl)] border border-islamic-coral/50 bg-[var(--fig-status-danger-bg)] px-6 py-10 text-center"
      role="alert"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-islamic-coral/20 text-[var(--fig-status-danger-fg)]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-muted leading-relaxed">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-brand-100 hover:border-brand-300 hover:text-brand-800 disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <RotateCcw className="h-4 w-4" />
          Coba Lagi
        </button>
      )}
    </div>
  );
}
