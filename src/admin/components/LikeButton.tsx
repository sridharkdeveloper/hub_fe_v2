interface LikeButtonProps {
  liked: boolean;
  count: number;
  labelContext: string;
  onToggle?: () => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  title?: string;
}

export function LikeButton({
  liked,
  count,
  labelContext,
  onToggle,
  size = 'sm',
  disabled = false,
  title,
}: LikeButtonProps) {
  const paddingClass = size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1.5 min-h-[38px]';
  const isDisabled = disabled || !onToggle;
  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={liked}
      aria-label={`${liked ? 'Liked' : 'Likes'} ${labelContext} (${count})`}
      title={
        title ??
        (isDisabled
          ? `${count} ${count === 1 ? 'like' : 'likes'}`
          : liked
            ? 'Liked — click to remove like'
            : 'Like')
      }
      onClick={(e) => {
        e.stopPropagation();
        if (!isDisabled && onToggle) {
          onToggle();
        }
      }}
      className={`inline-flex items-center gap-1.5 ${paddingClass} rounded-lg border font-label text-[12px] leading-[16px] tabular-nums transition-colors whitespace-nowrap shrink-0 disabled:cursor-default disabled:opacity-90 ${
        liked
          ? 'border-brand/60 bg-brand-tint text-brand-tint-ink font-semibold hover:bg-brand/20 disabled:hover:bg-brand-tint'
          : 'border-line bg-surface text-ink-muted font-medium hover:border-brand/50 hover:text-ink disabled:hover:border-line disabled:hover:text-ink-muted'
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
