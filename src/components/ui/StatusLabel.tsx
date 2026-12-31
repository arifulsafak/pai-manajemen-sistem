import React from 'react';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusLabelProps {
  tone?: StatusTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASS: Record<StatusTone, string> = {
  success: 'text-[var(--fig-status-success-fg)]',
  warning: 'text-[var(--fig-status-warning-fg)]',
  danger: 'text-[var(--fig-status-danger-fg)]',
  info: 'text-[var(--fig-status-info-fg)]',
  neutral: 'text-[var(--fig-status-neutral-fg)]',
};

/**
 * Quiet unboxed text status label using centralized Fresh Islamic Green semantic tokens.
 * Always convey state with explicit text (and optional icon), never color alone.
 */
export function StatusLabel({
  tone = 'neutral',
  icon,
  children,
  className = '',
}: StatusLabelProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
    >
      {icon && (
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
