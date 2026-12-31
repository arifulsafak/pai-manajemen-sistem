import React from 'react';

export type StatCardTone = 'default' | 'brand' | 'info' | 'warning' | 'danger';

export interface StatCardProps {
  label: string;
  value: string | number;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: StatCardTone;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

const ICON_TONE_CLASS: Record<StatCardTone, string> = {
  default: 'bg-surface-muted text-ink-muted',
  brand: 'bg-brand-100 text-brand-700',
  info: 'bg-islamic-blue text-[var(--fig-status-info-fg)]',
  warning: 'bg-islamic-cream text-[var(--fig-status-warning-fg)]',
  danger: 'bg-[var(--fig-status-danger-bg)] text-[var(--fig-status-danger-fg)]',
};

const VALUE_TONE_CLASS: Record<StatCardTone, string> = {
  default: 'text-ink',
  brand: 'text-brand-800',
  info: 'text-ink',
  warning: 'text-ink',
  danger: 'text-[var(--fig-status-danger-fg)]',
};

/**
 * Reusable metric summary card aligned with Fresh Islamic Green design tokens.
 * Single-elevation bordered container with monospace tabular-nums alignment.
 */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  compact = false,
  onClick,
  className = '',
}: StatCardProps) {
  const interactive = typeof onClick === 'function';
  const content = (
    <>
      <div className="flex items-start justify-between gap-2.5">
        <p className="text-xs font-medium text-ink-muted leading-snug">{label}</p>
        {icon && (
          <span
            aria-hidden="true"
            className={`inline-flex shrink-0 items-center justify-center rounded-[var(--fig-radius-sm)] ${
              compact ? 'h-7 w-7' : 'h-8 w-8'
            } ${ICON_TONE_CLASS[tone]}`}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={`${
          compact ? 'mt-2 text-lg sm:text-xl' : 'mt-2.5 text-2xl sm:text-[1.625rem]'
        } font-display font-bold font-mono tabular-nums tracking-tight leading-none ${
          VALUE_TONE_CLASS[tone]
        }`}
      >
        {value}
      </p>
      {hint && (
        <div className="mt-2 text-xs text-ink-muted leading-snug">{hint}</div>
      )}
    </>
  );

  const baseClass = `rounded-[var(--fig-radius-xl)] border border-line bg-surface shadow-[var(--fig-shadow-xs)] text-left ${
    compact ? 'p-3.5' : 'p-4 sm:p-5'
  } ${
    interactive
      ? 'w-full transition-colors hover:border-brand-300 hover:bg-brand-50/35 focus-visible:outline-2 focus-visible:outline-brand-600'
      : ''
  } ${className}`;

  if (interactive) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
