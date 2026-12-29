import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastOptions {
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<
  ToastTone,
  { icon: string; border: string; iconBg: string; iconColor: string }
> = {
  success: {
    icon: 'check_circle',
    border: 'var(--success-border)',
    iconBg: 'var(--success-bg)',
    iconColor: 'var(--success-text)',
  },
  error: {
    icon: 'error',
    border: 'var(--danger-border)',
    iconBg: 'var(--danger-bg)',
    iconColor: 'var(--danger-text)',
  },
  info: {
    icon: 'info',
    border: 'var(--accent-soft-border)',
    iconBg: 'var(--accent-soft)',
    iconColor: 'var(--accent-text)',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, options?: ToastOptions) => {
      const text = message.trim();
      if (!text) return;

      const tone: ToastTone = options?.tone ?? 'success';
      const durationMs = options?.durationMs ?? (tone === 'error' ? 4500 : 3200);
      const id = nextIdRef.current++;

      setToasts((prev) => [...prev.slice(-2), { id, message: text, tone }]);

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-[60] flex flex-col gap-2 pointer-events-none sm:max-w-[24rem]"
        >
          {toasts.map((toast) => {
            const style = TONE_STYLES[toast.tone];
            return (
              <div
                key={toast.id}
                role={toast.tone === 'error' ? 'alert' : 'status'}
                className="pointer-events-auto rounded-[0.875rem] bg-[var(--surface)] border px-3.5 py-2.5 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.32)] flex items-center gap-2.5 min-w-0 transition-opacity duration-200"
                style={{ borderColor: style.border }}
              >
                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: style.iconBg,
                    color: style.iconColor,
                  }}
                >
                  <span className="material-symbols-outlined text-[1rem]">{style.icon}</span>
                </span>
                <span className="font-body text-[0.875rem] font-medium text-[var(--text)] flex-1 min-w-0 break-words">
                  {toast.message}
                </span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="w-7 h-7 rounded-[0.4375rem] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[0.9375rem]">
                    close
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => {
        // Safe no-op if rendered outside ToastProvider
      },
    };
  }
  return ctx;
}
