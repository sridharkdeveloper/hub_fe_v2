interface BackToStagesButtonProps {
  onClick: () => void;
}

export function BackToStagesButton({ onClick }: BackToStagesButtonProps) {
  return (
    <div className="hidden lg:flex justify-end pt-6 pb-2">
      <button
        type="button"
        onClick={onClick}
        aria-label="Close panel and go back to Project Stages"
        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-brand/40 bg-surface text-brand-ink hover:bg-brand-tint font-label text-label-md font-semibold transition-colors whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-body-lg">arrow_upward</span>
        <span>Back to Project Stages</span>
      </button>
    </div>
  );
}
