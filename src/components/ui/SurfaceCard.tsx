import React from 'react';

export type SurfaceCardVariant = 'default' | 'mint' | 'blue' | 'cream' | 'muted';

export interface SurfaceCardProps {
  title?: string;
  description?: string;
  variant?: SurfaceCardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
  children: React.ReactNode;
}

const VARIANT_CLASS: Record<SurfaceCardVariant, string> = {
  default: 'bg-surface border-line shadow-[var(--fig-shadow-xs)]',
  mint: 'bg-brand-100/65 border-brand-200',
  blue: 'bg-islamic-blue/75 border-blue-200/80',
  cream: 'bg-islamic-cream border-amber-200/80',
  muted: 'bg-surface-muted border-line',
};

const PADDING_CLASS: Record<NonNullable<SurfaceCardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

/**
 * Reusable single-elevation container aligned with Fresh Islamic Green tokens.
 */
export function SurfaceCard({
  title,
  description,
  variant = 'default',
  padding = 'md',
  className = '',
  children,
}: SurfaceCardProps) {
  return (
    <section
      className={`rounded-[var(--fig-radius-xl)] border ${VARIANT_CLASS[variant]} ${PADDING_CLASS[padding]} ${className}`}
    >
      {(title || description) && (
        <div className="mb-3 sm:mb-4">
          {title && <h2 className="text-base font-bold text-ink">{title}</h2>}
          {description && (
            <p className="mt-1 text-sm text-ink-muted leading-relaxed">{description}</p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
