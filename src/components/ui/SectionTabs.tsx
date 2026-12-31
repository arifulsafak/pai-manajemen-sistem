import React, { useRef } from 'react';

export interface SectionTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
}

export interface SectionTabsProps<T extends string> {
  items: SectionTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Accessible segmented tab control with roving tabIndex and keyboard navigation
 * (ArrowLeft, ArrowRight, Home, End).
 */
export function SectionTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel = 'Navigasi sub-halaman',
  className = '',
}: SectionTabsProps<T>) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function focusAndSelect(targetIdx: number) {
    const item = items[targetIdx];
    if (!item || item.disabled) return;
    tabRefs.current[targetIdx]?.focus();
    onChange(item.id);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const pos = enabledIndices.indexOf(currentIdx);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusAndSelect(enabledIndices[(pos + 1) % enabledIndices.length]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusAndSelect(
        enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length]
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusAndSelect(enabledIndices[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusAndSelect(enabledIndices[enabledIndices.length - 1]);
    }
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[var(--fig-radius-lg)] border border-line bg-surface-muted p-1 ${className}`}
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center gap-1.5 rounded-[var(--fig-radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-brand-600 ${
              isActive
                ? 'bg-surface text-brand-700 shadow-[var(--fig-shadow-xs)] ring-1 ring-line'
                : 'text-ink-muted hover:text-ink hover:bg-surface/70'
            }`}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`tabular-nums text-[11px] font-medium ${
                  isActive ? 'text-brand-600' : 'text-ink-muted'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
