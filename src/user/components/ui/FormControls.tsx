import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

const CONTROL_BASE_CLASSES =
  'w-full min-h-[2.75rem] sm:min-h-[3.125rem] py-2.5 rounded-md sm:rounded-[0.75rem] border bg-light-surface text-light-on-surface placeholder:text-light-on-surface-variant/65 font-body text-[1rem] sm:text-[1rem] transition-[border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] sm:hover:border-light-outline focus:outline-none focus:border-cyan-primary focus:ring-4 focus:ring-cyan-primary/20';

const LABEL_CLASSES =
  'font-body text-[0.875rem] sm:text-[0.9375rem] font-medium sm:font-semibold text-light-on-surface';

const HINT_CLASSES =
  'font-body text-[0.8125rem] sm:text-[0.875rem] text-light-on-surface-variant';

const ERROR_CLASSES =
  'font-body text-[0.8125rem] sm:text-[0.875rem] text-light-error inline-flex items-center gap-1.5';

interface SharedFieldProps {
  label?: string;
  hint?: string;
  error?: string;
  rightLabelAction?: ReactNode;
  wrapperClassName?: string;
}

interface InputProps
  extends SharedFieldProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  leadingIcon?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    hint,
    error,
    rightLabelAction,
    leadingIcon,
    wrapperClassName = '',
    className = '',
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`auth-field-group flex flex-col gap-1.5 sm:gap-2 min-w-0 ${wrapperClassName}`.trim()}>
      {(label || rightLabelAction) && (
        <div className="auth-field-label-row flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          {label && (
            <label htmlFor={inputId} className={LABEL_CLASSES}>
              {label}
            </label>
          )}
          {rightLabelAction}
        </div>
      )}

      <div className="auth-field-control relative flex items-center min-w-0">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[1.125rem] text-light-on-surface-variant absolute left-3 sm:left-3.5 pointer-events-none"
          >
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
          className={`auth-control ${CONTROL_BASE_CLASSES} ${
            leadingIcon ? 'pl-9 pr-3.5 sm:pl-10 sm:pr-4' : 'px-3.5 sm:px-4'
          } ${error ? 'border-light-error' : 'border-light-outline-variant'} ${className}`.trim()}
          {...props}
        />
      </div>

      {hint && (
        <span id={hintId} className={`auth-field-hint ${HINT_CLASSES}`}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className={`auth-field-error ${ERROR_CLASSES}`}>
          <span
            aria-hidden="true"
            className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
          >
            error
          </span>
          <span>{error}</span>
        </span>
      )}
    </div>
  );
});

interface PasswordInputProps
  extends SharedFieldProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  toggleAriaLabelHide?: string;
  toggleAriaLabelShow?: string;
  belowContent?: ReactNode;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  {
    id,
    label,
    hint,
    error,
    rightLabelAction,
    belowContent,
    toggleAriaLabelHide = 'Hide password',
    toggleAriaLabelShow = 'Show password',
    wrapperClassName = '',
    className = '',
    ...props
  },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const [animating, setAnimating] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const handleToggle = () => {
    setVisible((prev) => !prev);
    setAnimating(false);
    requestAnimationFrame(() => {
      setAnimating(true);
    });
  };

  return (
    <div className={`auth-field-group flex flex-col gap-1.5 sm:gap-2 min-w-0 ${wrapperClassName}`.trim()}>
      {(label || rightLabelAction) && (
        <div className="auth-field-label-row flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          {label && (
            <label htmlFor={inputId} className={LABEL_CLASSES}>
              {label}
            </label>
          )}
          {rightLabelAction}
        </div>
      )}

      <div
        className="auth-field-control relative flex items-center min-w-0"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setVisible(false);
          }
        }}
      >
        <input
          ref={ref}
          id={inputId}
          type={visible ? 'text' : 'password'}
          aria-describedby={describedBy}
          aria-invalid={Boolean(error)}
          className={`auth-control auth-password-control ${CONTROL_BASE_CLASSES} pl-3.5 pr-12 sm:pl-4 sm:pr-12 ${
            error ? 'border-light-error' : 'border-light-outline-variant'
          } ${className}`.trim()}
          {...props}
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleToggle}
          onAnimationEnd={() => setAnimating(false)}
          aria-label={visible ? toggleAriaLabelHide : toggleAriaLabelShow}
          aria-pressed={visible}
          className={`absolute right-1 inline-flex items-center justify-center min-w-[2.75rem] min-h-[2.75rem] rounded-[0.5rem] sm:rounded-[0.625rem] text-light-on-surface-variant hover:text-cyan-link hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-primary/30 transition-[transform,color,background-color] duration-toggle-bounce ease-[var(--ease-toggle-bounce)] ${
            animating ? 'animate-toggle-bounce' : ''
          }`}
        >
          <span className="material-symbols-outlined text-[1.25rem]">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>

      {hint && (
        <span id={hintId} className={`auth-field-hint ${HINT_CLASSES}`}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className={`auth-field-error ${ERROR_CLASSES}`}>
          <span
            aria-hidden="true"
            className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
          >
            error
          </span>
          <span>{error}</span>
        </span>
      )}
      {belowContent}
    </div>
  );
});

interface SelectProps extends SharedFieldProps, SelectHTMLAttributes<HTMLSelectElement> {
  children: ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, hint, error, rightLabelAction, wrapperClassName = '', className = '', children, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = hint ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`auth-field-group flex flex-col gap-1.5 sm:gap-2 min-w-0 ${wrapperClassName}`.trim()}>
      {(label || rightLabelAction) && (
        <div className="auth-field-label-row flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          {label && (
            <label htmlFor={selectId} className={LABEL_CLASSES}>
              {label}
            </label>
          )}
          {rightLabelAction}
        </div>
      )}

      <select
        ref={ref}
        id={selectId}
        aria-describedby={describedBy}
        aria-invalid={Boolean(error)}
        className={`auth-control ${CONTROL_BASE_CLASSES} px-3.5 sm:px-4 ${
          error ? 'border-light-error' : 'border-light-outline-variant'
        } ${className}`.trim()}
        {...props}
      >
        {children}
      </select>

      {hint && (
        <span id={hintId} className={`auth-field-hint ${HINT_CLASSES}`}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className={`auth-field-error ${ERROR_CLASSES}`}>
          <span
            aria-hidden="true"
            className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
          >
            error
          </span>
          <span>{error}</span>
        </span>
      )}
    </div>
  );
});

interface TextareaProps extends SharedFieldProps, TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, hint, error, rightLabelAction, wrapperClassName = '', className = '', rows = 4, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = hint ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`auth-field-group flex flex-col gap-1.5 sm:gap-2 min-w-0 ${wrapperClassName}`.trim()}>
      {(label || rightLabelAction) && (
        <div className="auth-field-label-row flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          {label && (
            <label htmlFor={textareaId} className={LABEL_CLASSES}>
              {label}
            </label>
          )}
          {rightLabelAction}
        </div>
      )}

      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-describedby={describedBy}
        aria-invalid={Boolean(error)}
        className={`auth-control auth-textarea w-full min-h-[6.5rem] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-md sm:rounded-[0.75rem] border bg-light-surface text-light-on-surface placeholder:text-light-on-surface-variant/65 font-body text-[1rem] transition-[border-color,box-shadow] duration-state-change ease-[var(--ease-state-change)] sm:hover:border-light-outline focus:outline-none focus:border-cyan-primary focus:ring-4 focus:ring-cyan-primary/20 ${
          error ? 'border-light-error' : 'border-light-outline-variant'
        } ${className}`.trim()}
        {...props}
      />

      {hint && (
        <span id={hintId} className={`auth-field-hint ${HINT_CLASSES}`}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} role="alert" className={`auth-field-error ${ERROR_CLASSES}`}>
          <span
            aria-hidden="true"
            className="hidden sm:inline-block material-symbols-outlined text-[1rem] shrink-0"
          >
            error
          </span>
          <span>{error}</span>
        </span>
      )}
    </div>
  );
});
