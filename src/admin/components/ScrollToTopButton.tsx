import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

interface ScrollToTopButtonProps {
  scrollContainerRef: RefObject<HTMLElement | null>;
  resetKey: string;
  hasMobileFab?: boolean;
}

const SCROLL_THRESHOLD = 120;

export function ScrollToTopButton({
  scrollContainerRef,
  resetKey,
  hasMobileFab = false,
}: ScrollToTopButtonProps) {
  const [isVisible, setIsVisible] = useState(false);
  const scrolledChildrenRef = useRef<Set<HTMLElement>>(new Set());

  const evaluateVisibility = useCallback(() => {
    const windowScrolled = window.scrollY > SCROLL_THRESHOLD;
    const container = scrollContainerRef.current;
    const mainScrolled = Boolean(container && container.scrollTop > SCROLL_THRESHOLD);

    let innerScrolled = false;
    for (const el of Array.from(scrolledChildrenRef.current)) {
      if (!el.isConnected || el.scrollTop <= SCROLL_THRESHOLD) {
        scrolledChildrenRef.current.delete(el);
      } else {
        innerScrolled = true;
      }
    }

    setIsVisible(windowScrolled || mainScrolled || innerScrolled);
  }, [scrollContainerRef]);

  useEffect(() => {
    const container = scrollContainerRef.current;

    const handleWindowScroll = () => {
      evaluateVisibility();
    };

    const handleContainerScrollCapture = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLElement && target !== container) {
        if (target.closest('[role="dialog"]')) return;
        if (target.scrollTop > SCROLL_THRESHOLD) {
          scrolledChildrenRef.current.add(target);
        } else {
          scrolledChildrenRef.current.delete(target);
        }
      }
      evaluateVisibility();
    };

    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    container?.addEventListener('scroll', handleContainerScrollCapture, {
      capture: true,
      passive: true,
    });

    const rafId = window.requestAnimationFrame(evaluateVisibility);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleWindowScroll);
      container?.removeEventListener('scroll', handleContainerScrollCapture, {
        capture: true,
      });
    };
  }, [scrollContainerRef, evaluateVisibility, resetKey]);

  const handleScrollToTop = () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior });
    }

    const container = scrollContainerRef.current;
    if (container && container.scrollTop > 0) {
      container.scrollTo({ top: 0, behavior });
    }

    for (const el of Array.from(scrolledChildrenRef.current)) {
      if (el.isConnected && el.scrollTop > 0) {
        el.scrollTo({ top: 0, behavior });
      }
    }
  };

  const mobileBottomClass = hasMobileFab
    ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-[1.375rem] min-[480px]:right-4'
    : 'bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4';

  return (
    <button
      type="button"
      onClick={handleScrollToTop}
      aria-label="Scroll to top"
      aria-hidden={!isVisible}
      tabIndex={isVisible ? 0 : -1}
      title="Scroll to top"
      className={`fixed ${mobileBottomClass} lg:right-6 lg:bottom-6 z-30 h-11 w-11 rounded-full bg-surface-elevated text-ink border border-line-strong shadow-md hover:border-brand hover:bg-brand-tint hover:text-brand-ink active:scale-95 flex items-center justify-center transition-all duration-150 ${
        isVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
        arrow_upward
      </span>
    </button>
  );
}
