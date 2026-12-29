import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export interface FilterTabItem<T extends string = string> {
  key: T;
  label: string;
  icon: string;
  count?: number | null;
  accentColor?: string;
}

interface FilterTabsProps<T extends string> {
  tabs: readonly FilterTabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  ariaLabel: string;
}

export function FilterTabs<T extends string>({
  tabs,
  activeKey,
  onChange,
  ariaLabel,
}: FilterTabsProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeTab = tabs.find((tab) => tab.key === activeKey);
  const activeAccent = activeTab?.accentColor ?? 'var(--tone-teal)';

  const measureThumb = useCallback(() => {
    const activeEl = tabRefs.current[activeKey];
    if (!activeEl) {
      setThumb((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    setThumb({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    measureThumb();
  }, [measureThumb, tabs]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const handleResize = () => measureThumb();
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureThumb());
      observer.observe(track);
      Object.values(tabRefs.current).forEach((el) => {
        if (el) observer?.observe(el);
      });
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [measureThumb, tabs]);

  const thumbStyle = {
    transform: `translateX(${thumb.left}px)`,
    width: `${thumb.width}px`,
    opacity: thumb.ready ? 1 : 0,
    '--thumb-accent': activeAccent,
  } as CSSProperties;

  return (
    <div className="w-full min-w-0">
      {/* Mobile (< 768px): compact 2-column grid showing every status at once with zero scrolling */}
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="grid md:hidden grid-cols-2 gap-1.5 p-1.5 rounded-[0.875rem] bg-[var(--surface-subtle)] border border-[var(--border)] w-full min-w-0"
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.key === activeKey;
          const accent = tab.accentColor ?? 'var(--tone-teal)';
          const spanFull = tabs.length % 2 === 1 && idx === tabs.length - 1;
          const tileStyle = isActive
            ? ({ '--thumb-accent': accent, color: accent } as CSSProperties)
            : undefined;

          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              style={tileStyle}
              className={`min-h-[2.75rem] w-full px-2 py-1.5 rounded-[0.625rem] inline-flex items-center justify-between gap-1.5 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-subtle)] min-w-0 ${
                spanFull ? 'col-span-2' : ''
              } ${
                isActive
                  ? 'segmented-thumb font-semibold'
                  : 'bg-[var(--surface)]/55 border border-transparent text-[var(--text-muted)] font-medium hover:bg-[var(--surface)]/80 hover:text-[var(--text)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0 flex-1">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-[0.4375rem] inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
                    color: accent,
                  }}
                >
                  <span className="material-symbols-outlined text-[0.9375rem]">{tab.icon}</span>
                </span>
                <span className="text-[0.75rem] leading-[1.2] break-words min-w-0">
                  {tab.label}
                </span>
              </span>

              {tab.count !== null && tab.count !== undefined && (
                <span
                  className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums shrink-0 ${
                    isActive
                      ? ''
                      : 'bg-[var(--surface)]/80 text-[var(--text-muted)] border-[var(--border)]'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
                          color: accent,
                          borderColor: `color-mix(in srgb, ${accent} 36%, transparent)`,
                        }
                      : undefined
                  }
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tablet & Desktop (768px+): existing single-row sliding segmented tabs unchanged */}
      <div
        ref={trackRef}
        role="tablist"
        aria-label={ariaLabel}
        className="relative hidden md:inline-flex items-center h-[2.75rem] max-w-full p-[4px] rounded-[0.875rem] bg-[var(--surface-subtle)] border border-[var(--border)] overflow-x-auto flex-nowrap scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Sliding raised active pill with accent border, 2px underline, and dark-mode glow */}
        <span
          aria-hidden="true"
          className="segmented-thumb pointer-events-none absolute top-[4px] bottom-[4px] left-0 rounded-[0.625rem] transition-[transform,width,border-color,box-shadow,opacity] duration-200 ease-[var(--ease-state-change)] motion-reduce:transition-none"
          style={thumbStyle}
        />

        {tabs.map((tab) => {
          const isActive = tab.key === activeKey;
          const accent = tab.accentColor ?? 'var(--tone-teal)';
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={(e) => {
                onChange(tab.key);
                const prefersReduced =
                  typeof window !== 'undefined' &&
                  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                e.currentTarget.scrollIntoView({
                  behavior: prefersReduced ? 'auto' : 'smooth',
                  inline: 'nearest',
                  block: 'nearest',
                });
              }}
              style={isActive ? { color: accent } : undefined}
              className={`relative z-10 inline-flex items-center gap-2 h-full pl-1.5 pr-3 rounded-[0.625rem] text-[0.8125rem] leading-none whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--surface-subtle)] ${
                isActive
                  ? 'font-semibold'
                  : 'text-[var(--text-muted)] font-medium hover:text-[var(--text)]'
              }`}
            >
              {/* 28px rounded icon tile with 16% tint of the tab's color */}
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
                  color: accent,
                }}
              >
                <span className="material-symbols-outlined text-[1rem]">{tab.icon}</span>
              </span>

              <span>{tab.label}</span>

              {tab.count !== null && tab.count !== undefined && (
                <span
                  className={`inline-flex items-center justify-center min-w-[1.25rem] h-[1.1875rem] px-1.5 rounded-[0.375rem] text-[0.6875rem] font-semibold leading-none border tabular-nums ${
                    isActive ? '' : 'bg-[var(--surface)]/75 text-[var(--text-muted)] border-[var(--border)]'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: `color-mix(in srgb, ${accent} 16%, transparent)`,
                          color: accent,
                          borderColor: `color-mix(in srgb, ${accent} 36%, transparent)`,
                        }
                      : undefined
                  }
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
