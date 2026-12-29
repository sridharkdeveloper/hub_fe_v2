import type { CSSProperties, ReactNode } from 'react';
import { getInitials } from '../workspaceUtils';

const AUTHOR_AVATAR_TONES = [
  'var(--tone-teal)',
  'var(--tone-violet)',
  'var(--tone-blue)',
  'var(--tone-cyan)',
  'var(--tone-amber)',
  'var(--tone-green)',
] as const;

function getAuthorAvatarTone(name: string): string {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return AUTHOR_AVATAR_TONES[hash % AUTHOR_AVATAR_TONES.length];
}

interface ContentCardProps {
  accentColor: string;
  onClick: () => void;
  topMeta: ReactNode;
  title: string;
  description: string;
  coverImageUrl?: string;
  coverImageAlt?: string;
  extra?: ReactNode;
  authorName: string;
  likesCount: number;
  likedByMe: boolean;
  likeDisabled?: boolean;
  likeJumping?: boolean;
  onLikeAnimationEnd?: () => void;
  onToggleLike: () => void;
  showLike?: boolean;
  commentCount?: number;
  onOpenComments?: () => void;
  ctaLabel: string;
  index?: number;
}

export function ContentCard({
  accentColor,
  onClick,
  topMeta,
  title,
  description,
  coverImageUrl,
  coverImageAlt,
  extra,
  authorName,
  likesCount,
  likedByMe,
  likeDisabled = false,
  likeJumping = false,
  onLikeAnimationEnd,
  onToggleLike,
  showLike = true,
  commentCount,
  onOpenComments,
  ctaLabel,
  index = 0,
}: ContentCardProps) {
  const staggerMs = Math.min(index, 8) * 35;
  const avatarTone = getAuthorAvatarTone(authorName);
  const cardStyle = {
    animationDelay: `${staggerMs}ms`,
    '--card-accent': accentColor,
  } as CSSProperties;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      style={cardStyle}
      className="content-card card-fade-in group relative cursor-pointer rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col text-left min-w-0 h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--page-bg)]"
    >
      {/* Thin 3px top accent bar colored by status or topic */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full shrink-0"
        style={{ backgroundColor: accentColor }}
      />

      {coverImageUrl && (
        <div className="w-full h-36 overflow-hidden bg-[var(--surface-subtle)] border-b border-[var(--border)] shrink-0">
          <img
            src={coverImageUrl}
            alt={coverImageAlt ?? title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="p-4 sm:p-5 flex flex-col flex-1 gap-4 min-w-0">
        <div className="flex flex-col gap-2 min-w-0 w-full">
          <div className="flex items-center gap-2 flex-wrap min-w-0">{topMeta}</div>

          <h2 className="font-headline text-[1.0625rem] leading-[1.35] font-bold text-[var(--text)] line-clamp-2 break-words">
            {title}
          </h2>

          <p className="font-body text-[0.875rem] leading-[1.55] text-[var(--text-muted)] line-clamp-3 break-words">
            {description}
          </p>

          {extra && <div className="flex flex-col gap-2 pt-1 min-w-0">{extra}</div>}
        </div>

        {/* Footer always pinned to bottom for equal-height alignment */}
        <div className="mt-auto pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[0.8125rem] text-[var(--text-muted)] min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-full border text-[0.6875rem] font-bold inline-flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `color-mix(in srgb, ${avatarTone} 16%, transparent)`,
                borderColor: `color-mix(in srgb, ${avatarTone} 36%, transparent)`,
                color: avatarTone,
              }}
            >
              {getInitials(authorName)}
            </span>
            <span className="truncate font-medium text-[var(--text)]">{authorName}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
            {showLike && (
              <button
                type="button"
                disabled={likeDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLike();
                }}
                aria-pressed={likedByMe}
                aria-label={
                  likedByMe
                    ? `Unlike ${title} (${likesCount})`
                    : `Like ${title} (${likesCount})`
                }
                style={
                  likedByMe
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--tone-teal) 15%, transparent)',
                        color: 'var(--tone-teal)',
                      }
                    : undefined
                }
                className={`inline-flex items-center gap-1 min-h-[2rem] h-8 px-2 rounded-[0.5rem] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-teal)] disabled:opacity-60 disabled:pointer-events-none ${
                  likedByMe
                    ? 'font-semibold hover:brightness-95'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--tone-teal)]'
                }`}
              >
                <span
                  onAnimationEnd={onLikeAnimationEnd}
                  className={`material-symbols-outlined text-[0.95rem] ${
                    likeJumping ? 'animate-like-jump' : ''
                  }`}
                  style={likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
                >
                  thumb_up
                </span>
                <span>{likesCount}</span>
              </button>
            )}

            {typeof commentCount === 'number' && onOpenComments && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenComments();
                }}
                aria-label={`View comments on ${title} (${commentCount})`}
                className="inline-flex items-center gap-1 min-h-[2rem] h-8 px-2 rounded-[0.5rem] text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--tone-blue)_14%,transparent)] hover:text-[var(--tone-blue)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tone-blue)]"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[0.95rem]">
                  chat_bubble
                </span>
                <span>{commentCount}</span>
              </button>
            )}

            <span className="inline-flex items-center gap-0.5 pl-1 font-semibold text-[var(--tone-teal)]">
              <span>{ctaLabel}</span>
              <span
                aria-hidden="true"
                className="material-symbols-outlined text-[0.95rem] transition-transform duration-[180ms] ease-[var(--ease-state-change)] group-hover:translate-x-1"
              >
                arrow_forward
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContentCardSkeleton({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`skeleton-${idx}`}
          aria-hidden="true"
          className="rounded-[1rem] bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden flex flex-col animate-pulse min-w-0 h-full"
        >
          <div className="h-[3px] w-full bg-[var(--border)]" />
          <div className="p-4 sm:p-5 flex flex-col flex-1 gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <div className="h-5 w-24 bg-[var(--surface-subtle)] rounded-full" />
                <div className="h-3.5 w-16 bg-[var(--surface-subtle)] rounded" />
              </div>
              <div className="h-5 w-4/5 bg-[var(--surface-subtle)] rounded" />
              <div className="h-4 w-full bg-[var(--surface-subtle)] rounded" />
              <div className="h-4 w-full bg-[var(--surface-subtle)] rounded" />
              <div className="h-4 w-2/3 bg-[var(--surface-subtle)] rounded" />
            </div>
            <div className="mt-auto pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[var(--surface-subtle)]" />
                <div className="h-3.5 w-24 bg-[var(--surface-subtle)] rounded" />
              </div>
              <div className="h-7 w-20 bg-[var(--surface-subtle)] rounded-[0.5rem]" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
