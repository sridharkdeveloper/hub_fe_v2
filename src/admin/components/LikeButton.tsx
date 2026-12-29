interface LikeButtonProps {
  liked: boolean;
  count: number;
  labelContext: string;
  onToggle: () => void;
  size?: 'sm' | 'md';
}

export function LikeButton({
  liked,
  count,
  labelContext,
  onToggle,
  size = 'sm',
}: LikeButtonProps) {
  const paddingClass = size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1.5 min-h-[38px]';
  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={`${liked ? 'Unlike' : 'Like'} ${labelContext} (${count})`}
      title={liked ? 'Liked — click to remove like' : 'Like'}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`inline-flex items-center gap-1.5 ${paddingClass} rounded-lg border font-label text-[12px] leading-[16px] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
        liked
          ? 'border-brand/60 bg-brand-tint text-brand-tint-ink font-semibold hover:bg-brand/20'
          : 'border-line bg-surface text-ink-muted font-medium hover:border-brand/50 hover:text-ink'
      }`}
    >
      <span
        className={`material-symbols-outlined text-[16px] ${
          liked ? 'material-symbols-filled text-brand-ink' : 'text-ink-muted'
        }`}
        aria-hidden="true"
      >
        thumb_up
      </span>
      <span className={liked ? 'text-brand-tint-ink' : 'text-ink-muted'}>{count}</span>
    </button>
  );
}
