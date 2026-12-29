import { useRef } from 'react';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
}

export function SearchBox({ value, onChange, placeholder, ariaLabel }: SearchBoxProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleClear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div className="group relative flex items-center w-full h-11 min-h-[2.75rem] rounded-[0.75rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-[var(--border-strong)] focus-within:border-[var(--tone-teal)] focus-within:ring-2 focus-within:ring-[var(--tone-teal)]/25">
      <span
        aria-hidden="true"
        className="material-symbols-outlined text-[1.125rem] text-[var(--text-muted)] group-focus-within:text-[var(--tone-teal)] transition-colors duration-150 absolute left-3.5 pointer-events-none"
      >
        search
      </span>

      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="search-box-input w-full h-full bg-transparent pl-10 pr-10 font-body text-[1rem] sm:text-[0.9375rem] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2 w-7 h-7 rounded-[0.5rem] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[1rem]">
            close
          </span>
        </button>
      )}
    </div>
  );
}
