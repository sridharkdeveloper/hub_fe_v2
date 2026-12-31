import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  secondaryText?: string;
  tertiaryText?: string;
  avatarName?: string;
  avatarMuted?: boolean;
  keywords?: string;
  disabled?: boolean;
  isPlaceholder?: boolean;
}

export type DropdownSize = 'xs' | 'sm' | 'md' | 'user';

export interface DropdownProps {
  id?: string;
  name?: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  loadingText?: string;
  error?: boolean | string;
  emptyText?: string;
  noMatchesText?: string;
  searchable?: boolean | 'auto';
  searchPlaceholder?: string;
  required?: boolean;
  size?: DropdownSize;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  ariaRequired?: boolean;
  mobileSheetTitle?: string;
}

export interface TriggerRectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface ComputedDropdownPosition {
  placement: 'bottom' | 'top';
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

const PANEL_GAP_PX = 6;
const PANEL_MAX_HEIGHT_PX = 280;
const VIEWPORT_MARGIN_PX = 8;

export function getDropdownInitials(name: string): string {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function findDuplicateDropdownNames(names: readonly string[]): Set<string> {
  const counts = new Map<string, number>();
  for (const raw of names) {
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const [key, count] of counts.entries()) {
    if (count > 1) duplicates.add(key);
  }
  return duplicates;
}

export function shouldShowDropdownSearch(
  searchable: boolean | 'auto' | undefined,
  optionCount: number,
): boolean {
  if (searchable === true) return true;
  if (searchable === false) return false;
  return optionCount > 8;
}

export function filterDropdownOptions(
  options: readonly DropdownOption[],
  query: string,
): DropdownOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...options];
  return options.filter((opt) => {
    const haystack = [opt.label, opt.secondaryText, opt.tertiaryText, opt.keywords]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function computeDropdownPosition(
  triggerRect: TriggerRectLike,
  viewport: { width: number; height: number },
  options?: { minPanelWidth?: number },
): ComputedDropdownPosition {
  const viewportWidth = Math.max(240, viewport.width);
  const viewportHeight = Math.max(240, viewport.height);
  const maxAllowedWidth = Math.max(120, viewportWidth - VIEWPORT_MARGIN_PX * 2);
  const requestedMinWidth = options?.minPanelWidth ?? 0;
  const width = Math.min(maxAllowedWidth, Math.max(triggerRect.width, requestedMinWidth));

  const clampedLeft = Math.min(
    Math.max(VIEWPORT_MARGIN_PX, triggerRect.left),
    Math.max(VIEWPORT_MARGIN_PX, viewportWidth - width - VIEWPORT_MARGIN_PX),
  );

  const spaceBelow = viewportHeight - triggerRect.bottom - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;
  const spaceAbove = triggerRect.top - PANEL_GAP_PX - VIEWPORT_MARGIN_PX;
  const openUpwards = spaceBelow < Math.min(PANEL_MAX_HEIGHT_PX, 180) && spaceAbove > spaceBelow;

  if (openUpwards) {
    return {
      placement: 'top',
      left: clampedLeft,
      width,
      bottom: Math.max(VIEWPORT_MARGIN_PX, viewportHeight - triggerRect.top + PANEL_GAP_PX),
      maxHeight: Math.min(PANEL_MAX_HEIGHT_PX, Math.max(120, spaceAbove)),
    };
  }

  return {
    placement: 'bottom',
    left: clampedLeft,
    width,
    top: Math.max(VIEWPORT_MARGIN_PX, triggerRect.bottom + PANEL_GAP_PX),
    maxHeight: Math.min(PANEL_MAX_HEIGHT_PX, Math.max(120, spaceBelow)),
  };
}

const SIZE_CLASSES: Record<DropdownSize, string> = {
  xs: 'min-h-[44px] md:min-h-[34px] px-2.5 py-1 rounded-lg text-[14px] md:text-[13px] leading-snug',
  sm: 'min-h-[44px] lg:min-h-[36px] px-3 py-1.5 rounded-lg text-[15px] lg:text-[13px] leading-snug',
  md: 'min-h-[44px] lg:min-h-[42px] px-3.5 py-2 rounded-lg text-[16px] lg:text-[14px] leading-snug',
  user: 'min-h-[2.75rem] sm:min-h-[3.125rem] px-3.5 sm:px-4 py-2.5 rounded-md sm:rounded-[0.75rem] text-[1rem] leading-snug',
};

function getNextEnabledIndex(
  options: readonly DropdownOption[],
  startIndex: number,
  step: 1 | -1,
): number {
  if (options.length === 0) return -1;
  let idx = startIndex;
  for (let i = 0; i < options.length; i += 1) {
    idx = (idx + step + options.length) % options.length;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

function getFirstEnabledIndex(options: readonly DropdownOption[]): number {
  return options.findIndex((opt) => !opt.disabled);
}

function getLastEnabledIndex(options: readonly DropdownOption[]): number {
  for (let i = options.length - 1; i >= 0; i -= 1) {
    if (!options[i]?.disabled) return i;
  }
  return -1;
}

export const Dropdown = forwardRef<HTMLButtonElement, DropdownProps>(function Dropdown(
  {
    id,
    name,
    value,
    options,
    onChange,
    placeholder = 'Select an option...',
    disabled = false,
    loading = false,
    loadingText = 'Loading options...',
    error = false,
    emptyText = 'No options available',
    noMatchesText = 'No matching options found',
    searchable = 'auto',
    searchPlaceholder = 'Search...',
    required = false,
    size = 'md',
    className = '',
    triggerClassName = '',
    ariaLabel,
    ariaLabelledBy,
    ariaDescribedBy,
    ariaRequired,
    mobileSheetTitle,
  },
  forwardedRef,
) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const listboxId = `${controlId}-listbox`;
  const searchInputId = `${controlId}-search`;
  const sheetTitleId = `${controlId}-sheet-title`;

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false,
  );
  const [position, setPosition] = useState<ComputedDropdownPosition | null>(null);

  const internalTriggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeAheadRef = useRef<{ buffer: string; timer: number | null }>({
    buffer: '',
    timer: null,
  });

  const setTriggerRef = useCallback(
    (node: HTMLButtonElement | null) => {
      internalTriggerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef],
  );

  const isDisabled = Boolean(disabled || loading);
  const hasError = Boolean(error);
  const errorMessage = typeof error === 'string' && error.trim() ? error.trim() : null;

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const showSearch = useMemo(
    () => shouldShowDropdownSearch(searchable, options.length),
    [searchable, options.length],
  );

  const filteredOptions = useMemo(
    () => (showSearch ? filterDropdownOptions(options, searchQuery) : [...options]),
    [options, searchQuery, showSearch],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  const updateDesktopPosition = useCallback(() => {
    if (typeof window === 'undefined' || !internalTriggerRef.current) return;
    const rect = internalTriggerRef.current.getBoundingClientRect();
    const minPanelWidth = rect.width < 110 ? 148 : 0;
    setPosition(
      computeDropdownPosition(
        rect,
        { width: window.innerWidth, height: window.innerHeight },
        { minPanelWidth },
      ),
    );
  }, []);

  const closeDropdown = useCallback((options?: { restoreFocus?: boolean }) => {
    setIsOpen(false);
    setSearchQuery('');
    if (options?.restoreFocus) {
      window.requestAnimationFrame(() => {
        internalTriggerRef.current?.focus();
      });
    }
  }, []);

  const openDropdown = useCallback(() => {
    if (isDisabled) return;
    setSearchQuery('');
    if (!isMobile) {
      updateDesktopPosition();
    }
    const selectedIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : getFirstEnabledIndex(options));
    setIsOpen(true);
  }, [isDisabled, isMobile, options, updateDesktopPosition, value]);

  const handleSelectOption = useCallback(
    (option: DropdownOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeDropdown({ restoreFocus: true });
    },
    [closeDropdown, onChange],
  );

  // Sync activeIndex when filtered list changes
  useEffect(() => {
    if (!isOpen) return;
    if (filteredOptions.length === 0) {
      setActiveIndex(-1);
      return;
    }
    const selectedFilteredIdx = filteredOptions.findIndex(
      (opt) => opt.value === value && !opt.disabled,
    );
    if (selectedFilteredIdx >= 0) {
      setActiveIndex(selectedFilteredIdx);
    } else {
      setActiveIndex(getFirstEnabledIndex(filteredOptions));
    }
  }, [filteredOptions, isOpen, value]);

  // Focus search input on desktop when searchable opens
  useEffect(() => {
    if (!isOpen) return;
    if (showSearch && !isMobile) {
      const frame = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [isOpen, isMobile, showSearch]);

  // Scroll active option into view
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const activeEl = optionRefs.current[activeIndex];
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, isOpen]);

  // Reposition desktop panel on viewport resize or ancestor scroll
  useEffect(() => {
    if (!isOpen || isMobile) return;
    updateDesktopPosition();

    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === 'scroll' &&
        panelRef.current &&
        e.target instanceof Node &&
        panelRef.current.contains(e.target)
      ) {
        return;
      }
      updateDesktopPosition();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, isMobile, updateDesktopPosition]);

  // Outside click closes dropdown
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (internalTriggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closeDropdown();
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [closeDropdown, isOpen]);

  // Capture Escape globally while open so only the dropdown closes, never parent modals
  useEffect(() => {
    if (!isOpen) return;
    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeDropdown({ restoreFocus: true });
      }
    };
    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [closeDropdown, isOpen]);

  // Clean up typeahead timer
  useEffect(() => {
    return () => {
      if (typeAheadRef.current.timer !== null) {
        window.clearTimeout(typeAheadRef.current.timer);
      }
    };
  }, []);

  const handleNavigationKey = useCallback(
    (e: React.KeyboardEvent, isFromSearchInput = false) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!isOpen) {
          openDropdown();
          return;
        }
        setActiveIndex((prev) =>
          prev < 0 ? getFirstEnabledIndex(filteredOptions) : getNextEnabledIndex(filteredOptions, prev, 1),
        );
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) {
          openDropdown();
          return;
        }
        setActiveIndex((prev) =>
          prev < 0 ? getLastEnabledIndex(filteredOptions) : getNextEnabledIndex(filteredOptions, prev, -1),
        );
        return;
      }

      if (e.key === 'Home' && isOpen && !isFromSearchInput) {
        e.preventDefault();
        setActiveIndex(getFirstEnabledIndex(filteredOptions));
        return;
      }

      if (e.key === 'End' && isOpen && !isFromSearchInput) {
        e.preventDefault();
        setActiveIndex(getLastEnabledIndex(filteredOptions));
        return;
      }

      if (e.key === 'Enter') {
        if (!isOpen) {
          e.preventDefault();
          openDropdown();
          return;
        }
        if (activeIndex >= 0 && filteredOptions[activeIndex] && !filteredOptions[activeIndex].disabled) {
          e.preventDefault();
          handleSelectOption(filteredOptions[activeIndex]);
        }
        return;
      }

      if (e.key === ' ' && !isFromSearchInput) {
        e.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else if (
          activeIndex >= 0 &&
          filteredOptions[activeIndex] &&
          !filteredOptions[activeIndex].disabled
        ) {
          handleSelectOption(filteredOptions[activeIndex]);
        }
        return;
      }

      if (e.key === 'Tab' && isOpen) {
        if (isFromSearchInput) {
          // Move focus back to the trigger right before browser applies default Tab order
          internalTriggerRef.current?.focus();
        }
        closeDropdown();
        return;
      }

      // Single-char type-ahead when panel search is not active
      if (
        !isFromSearchInput &&
        e.key.length === 1 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const char = e.key.toLowerCase();
        const state = typeAheadRef.current;
        state.buffer += char;
        if (state.timer !== null) window.clearTimeout(state.timer);
        state.timer = window.setTimeout(() => {
          state.buffer = '';
        }, 500);

        const matchIdx = filteredOptions.findIndex(
          (opt) => !opt.disabled && opt.label.trim().toLowerCase().startsWith(state.buffer),
        );
        if (matchIdx >= 0) {
          if (isOpen) {
            setActiveIndex(matchIdx);
          } else {
            onChange(filteredOptions[matchIdx].value);
          }
        }
      }
    },
    [activeIndex, closeDropdown, filteredOptions, handleSelectOption, isOpen, onChange, openDropdown],
  );

  const activeOptionDomId =
    isOpen && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${controlId}-option-${activeIndex}`
      : undefined;

  const isPlaceholderDisplay =
    !loading && (!selectedOption || Boolean(selectedOption.isPlaceholder));

  const displayLabel = loading
    ? loadingText
    : selectedOption
      ? selectedOption.label
      : placeholder;

  const borderClasses = hasError
    ? 'border-[var(--token-breached-border,var(--danger-border))] focus-visible:border-[var(--token-breached-border,var(--danger-border))] focus-visible:ring-[var(--token-breached-border,var(--danger-border))]/25'
    : isOpen
      ? 'border-[var(--token-brand,var(--accent))] ring-2 ring-[var(--token-brand,var(--accent))]/25'
      : 'border-[var(--token-line,var(--border))] hover:border-[var(--token-line-strong,var(--border-strong))] focus-visible:border-[var(--token-brand,var(--accent))] focus-visible:ring-2 focus-visible:ring-[var(--token-brand,var(--accent))]/25';

  const sheetHeading =
    mobileSheetTitle || ariaLabel || (placeholder && !loading ? placeholder : 'Select an option');

  const panelBody = (
    <div className="flex flex-col min-h-0 flex-1">
      {showSearch && (
        <div className="p-2 border-b border-[var(--token-line,var(--border))] bg-[var(--token-surface,var(--surface))] shrink-0">
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[var(--token-ink-muted,var(--text-muted))] absolute left-3 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              id={searchInputId}
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={isOpen}
              aria-controls={listboxId}
              aria-activedescendant={activeOptionDomId}
              aria-label={`Search ${sheetHeading}`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => handleNavigationKey(e, true)}
              placeholder={searchPlaceholder}
              className="search-box-input w-full min-h-[40px] sm:min-h-[36px] pl-9 pr-10 sm:pr-8 py-1.5 rounded-lg border border-[var(--token-line,var(--border))] bg-[var(--token-surface-subtle,var(--surface-subtle))] text-[var(--token-ink,var(--text))] placeholder:text-[var(--token-ink-subtle,var(--text-muted))] font-body text-[15px] sm:text-[13px] focus:bg-[var(--token-surface,var(--surface))] focus:border-[var(--token-brand,var(--accent))] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="dropdown-search-clear absolute right-1.5 w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--token-ink-muted,var(--text-muted))] hover:text-[var(--token-ink,var(--text))] hover:bg-[var(--token-surface-hover,var(--surface-hover))]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-3 py-2 border-b border-[var(--token-breached-border,var(--danger-border))] bg-[var(--token-breached-bg,var(--danger-bg))] text-[var(--token-breached-ink,var(--danger-text))] text-[12px] leading-snug shrink-0"
        >
          {errorMessage}
        </div>
      )}

      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel || sheetHeading}
        className="overflow-y-auto overscroll-contain p-1.5 space-y-0.5 flex-1 min-h-0"
        style={
          !isMobile && position
            ? {
                maxHeight: `${Math.max(
                  96,
                  position.maxHeight - (showSearch ? 56 : 0) - (errorMessage ? 40 : 0),
                )}px`,
              }
            : undefined
        }
      >
        {loading ? (
          <div className="min-h-[44px] sm:min-h-[40px] px-3 py-2.5 flex items-center gap-2.5 text-[13px] text-[var(--token-ink-muted,var(--text-muted))]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--token-brand-ink,var(--accent-text))]" aria-hidden="true" />
            <span>{loadingText}</span>
          </div>
        ) : filteredOptions.length === 0 ? (
          <div className="min-h-[44px] sm:min-h-[40px] px-3 py-3 text-center text-[13px] text-[var(--token-ink-muted,var(--text-muted))]">
            {searchQuery.trim() ? noMatchesText : emptyText}
          </div>
        ) : (
          filteredOptions.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            const optId = `${controlId}-option-${idx}`;

            return (
              <button
                key={`${opt.value}-${idx}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                id={optId}
                type="button"
                role="option"
                aria-selected={isSelected}
                aria-disabled={opt.disabled || undefined}
                disabled={opt.disabled}
                onMouseEnter={() => {
                  if (!opt.disabled) setActiveIndex(idx);
                }}
                onClick={() => handleSelectOption(opt)}
                className={`w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors focus:outline-none ${
                  opt.disabled
                    ? 'opacity-45 cursor-not-allowed text-[var(--token-ink-muted,var(--text-muted))]'
                    : isSelected
                      ? 'bg-[var(--token-brand-tint,var(--accent-soft))] text-[var(--token-brand-tint-ink,var(--accent-text))]'
                      : isActive
                        ? 'bg-[var(--token-surface-hover,var(--surface-hover))] text-[var(--token-ink,var(--text))]'
                        : 'text-[var(--token-ink,var(--text))] hover:bg-[var(--token-surface-hover,var(--surface-hover))]'
                }`}
              >
                {opt.avatarName !== undefined && (
                  <span
                    aria-hidden="true"
                    className={`w-7 h-7 rounded-full text-[11px] font-bold inline-flex items-center justify-center shrink-0 border ${
                      opt.avatarMuted
                        ? 'bg-[var(--token-surface-subtle,var(--surface-subtle))] text-[var(--token-ink-muted,var(--text-muted))] border-[var(--token-line,var(--border))]'
                        : isSelected
                          ? 'bg-[var(--token-brand,var(--accent))] text-[var(--token-brand-on,var(--accent-on))] border-transparent'
                          : 'bg-[var(--token-brand-tint,var(--accent-soft))] text-[var(--token-brand-tint-ink,var(--accent-text))] border-[var(--token-brand,var(--accent))]/25'
                    }`}
                  >
                    {getDropdownInitials(opt.avatarName)}
                  </span>
                )}

                <span className="min-w-0 flex-1 flex flex-col">
                  <span
                    className={`font-body text-[14px] leading-snug truncate ${
                      isSelected
                        ? 'font-semibold text-[var(--token-brand-tint-ink,var(--accent-text))]'
                        : opt.isPlaceholder
                          ? 'font-medium text-[var(--token-ink-muted,var(--text-muted))]'
                          : 'font-medium text-[var(--token-ink,var(--text))]'
                    }`}
                  >
                    {opt.label}
                  </span>
                  {opt.secondaryText && (
                    <span className="font-body text-[12px] leading-tight text-[var(--token-ink-muted,var(--text-muted))] truncate mt-0.5 tabular-nums">
                      {opt.secondaryText}
                    </span>
                  )}
                  {opt.tertiaryText && (
                    <span className="font-body text-[11px] leading-tight text-[var(--token-ink-subtle,var(--text-muted))] truncate">
                      {opt.tertiaryText}
                    </span>
                  )}
                </span>

                {isSelected && (
                  <Check
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 text-[var(--token-brand-ink,var(--accent-text))]"
                  />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  const portalContent =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-dropdown-portal="true"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {isMobile ? (
              <div
                className="fixed inset-0 z-[90] bg-[var(--token-backdrop,rgba(15,23,42,0.52))] backdrop-blur-[1px] flex items-end justify-center"
                onClick={() => closeDropdown({ restoreFocus: true })}
              >
                <div
                  ref={panelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={sheetTitleId}
                  onClick={(e) => e.stopPropagation()}
                  className="dropdown-sheet-enter w-full max-w-full rounded-t-2xl border-t border-[var(--token-line,var(--border))] bg-[var(--token-surface,var(--surface))] shadow-[var(--token-shadow-modal,0_-16px_36px_rgba(15,23,42,0.22))] pb-[env(safe-area-inset-bottom)] flex flex-col max-h-[min(78dvh,30rem)] overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--token-line,var(--border))] shrink-0">
                    <span
                      id={sheetTitleId}
                      className="font-label text-[14px] font-semibold text-[var(--token-ink,var(--text))] truncate"
                    >
                      {sheetHeading}
                    </span>
                    <button
                      type="button"
                      onClick={() => closeDropdown({ restoreFocus: true })}
                      aria-label="Close options"
                      className="w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--token-ink-muted,var(--text-muted))] hover:text-[var(--token-ink,var(--text))] hover:bg-[var(--token-surface-hover,var(--surface-hover))] shrink-0"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                  {panelBody}
                </div>
              </div>
            ) : (
              position && (
                <div
                  ref={panelRef}
                  data-placement={position.placement}
                  style={{
                    position: 'fixed',
                    left: `${position.left}px`,
                    width: `${position.width}px`,
                    top: position.top !== undefined ? `${position.top}px` : undefined,
                    bottom: position.bottom !== undefined ? `${position.bottom}px` : undefined,
                    maxHeight: `${position.maxHeight}px`,
                    zIndex: 90,
                  }}
                  className="dropdown-panel-enter flex flex-col overflow-hidden rounded-xl border border-[var(--token-line,var(--border))] bg-[var(--token-surface,var(--surface))] shadow-[var(--token-shadow-lift,0_12px_28px_-6px_rgba(15,23,42,0.18))]"
                >
                  {panelBody}
                </div>
              )
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={`relative min-w-0 ${className}`.trim()}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required={required}
          disabled={isDisabled}
          value={value}
          onChange={() => {}}
          className="absolute inset-x-0 bottom-0 h-px w-full opacity-0 pointer-events-none"
        />
      )}
      <button
        ref={setTriggerRef}
        id={controlId}
        name={name}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={!showSearch ? activeOptionDomId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={hasError || undefined}
        aria-required={ariaRequired ?? (required || undefined)}
        disabled={isDisabled}
        onClick={() => {
          if (isOpen) closeDropdown();
          else openDropdown();
        }}
        onKeyDown={(e) => handleNavigationKey(e, false)}
        className={`w-full min-w-0 inline-flex items-center justify-between gap-2 border font-body text-left transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none ${SIZE_CLASSES[size]} ${borderClasses} ${
          isDisabled
            ? 'bg-[var(--token-surface-subtle,var(--surface-subtle))] opacity-60 cursor-not-allowed'
            : 'bg-[var(--token-surface,var(--surface))] cursor-pointer'
        } ${triggerClassName}`.trim()}
      >
        <span className="min-w-0 flex-1 inline-flex items-center gap-2">
          {!loading && selectedOption?.avatarName !== undefined && size !== 'xs' && (
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded-full text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${
                selectedOption.avatarMuted
                  ? 'bg-[var(--token-surface-subtle,var(--surface-subtle))] text-[var(--token-ink-muted,var(--text-muted))] border border-[var(--token-line,var(--border))]'
                  : 'bg-[var(--token-brand-tint,var(--accent-soft))] text-[var(--token-brand-tint-ink,var(--accent-text))]'
              }`}
            >
              {getDropdownInitials(selectedOption.avatarName)}
            </span>
          )}
          <span
            className={`truncate ${
              loading || isPlaceholderDisplay
                ? 'text-[var(--token-ink-subtle,var(--text-muted))]'
                : 'text-[var(--token-ink,var(--text))]'
            }`}
          >
            {displayLabel}
          </span>
        </span>

        {loading ? (
          <Loader2
            aria-hidden="true"
            className="w-4 h-4 shrink-0 animate-spin text-[var(--token-brand-ink,var(--accent-text))]"
          />
        ) : (
          <ChevronDown
            aria-hidden="true"
            className={`w-4 h-4 shrink-0 text-[var(--token-ink-muted,var(--text-muted))] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[var(--token-brand-ink,var(--accent-text))]' : ''
            }`}
          />
        )}
      </button>

      {portalContent}
    </div>
  );
});
