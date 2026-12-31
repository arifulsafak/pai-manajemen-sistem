import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  href?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: BreadcrumbItem[];
  action?: React.ReactNode;
  className?: string;
}

/**
 * Reusable page header aligned with Fresh Islamic Green design tokens.
 * Supports optional breadcrumb navigation and right-aligned action slot.
 */
export function PageHeader({
  title,
  description,
  breadcrumb,
  action,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1.5">
            <ol className="flex flex-wrap items-center gap-1 text-xs font-medium text-ink-muted">
              {breadcrumb.map((item, idx) => {
                const isLast = idx === breadcrumb.length - 1;
                return (
                  <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && (
                      <ChevronRight
                        className="h-3.5 w-3.5 text-line-strong shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {isLast ? (
                      <span aria-current="page" className="text-brand-700 font-semibold">
                        {item.label}
                      </span>
                    ) : item.onClick ? (
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="hover:text-brand-700 hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 rounded"
                      >
                        {item.label}
                      </button>
                    ) : item.href ? (
                      <a
                        href={item.href}
                        className="hover:text-brand-700 hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 rounded"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <span>{item.label}</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        )}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.625rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-ink-muted leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>
      )}
    </header>
  );
}
