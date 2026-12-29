interface StatCardProps {
  label: string;
  shortLabel: string;
  value: number;
  helperText: string;
  isActive: boolean;
  icon: string;
  iconBoxClassName: string;
  onClick: () => void;
}

export function StatCard({
  label,
  shortLabel,
  value,
  helperText,
  isActive,
  icon,
  iconBoxClassName,
  onClick,
}: StatCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={isActive}
      aria-label={`${label}: ${value}. ${isActive ? 'Hide tracker' : helperText}`}
      className={`pm-card pm-card-interactive text-left p-3 lg:p-5 min-h-[44px] min-w-0 max-[359px]:min-w-[116px] max-[359px]:shrink-0 snap-start flex flex-col-reverse items-start gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-0 ${
        isActive ? 'border-brand ring-2 ring-brand/30' : ''
      }`}
    >
      <div className="min-w-0 w-full lg:w-auto">
        <p className="hidden lg:block font-label text-label-md text-ink-muted">{label}</p>
        <p className="font-headline text-[22px] leading-[28px] font-bold lg:text-headline-lg text-ink tabular-nums lg:mt-1">
          {value}
        </p>
        <p className="lg:hidden font-label text-[12px] leading-[16px] font-medium text-ink-muted truncate mt-0.5">
          {shortLabel}
        </p>
        <p className="hidden lg:block font-label text-label-sm text-brand-ink font-semibold mt-1">
          {isActive ? 'Hide tracker' : helperText}
        </p>
      </div>
      <div
        className={`w-9 h-9 lg:w-11 lg:h-11 rounded-lg flex items-center justify-center shrink-0 ${iconBoxClassName}`}
      >
        <span className="material-symbols-outlined text-[20px] lg:text-headline-md">{icon}</span>
      </div>
    </button>
  );
}
