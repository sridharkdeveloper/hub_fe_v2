interface FABProps {
  onClick: () => void;
  label?: string;
}

export function FAB({ onClick, label = 'Create Team' }: FABProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="lg:hidden fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 h-14 w-14 min-[480px]:w-auto min-[480px]:px-5 rounded-full bg-brand hover:bg-brand-hover active:scale-[0.98] text-brand-on shadow-lg flex items-center justify-center gap-2 font-label text-label-lg font-semibold transition-all duration-150"
    >
      <span className="material-symbols-outlined text-[24px] shrink-0">add</span>
      <span className="hidden min-[480px]:inline whitespace-nowrap">{label}</span>
    </button>
  );
}
