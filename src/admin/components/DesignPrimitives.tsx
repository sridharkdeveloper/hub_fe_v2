import React from 'react';
import { StageDefinition, StageId } from '../types';
import { ThemeMode } from '../utils/theme';
import { getInitials } from '../utils/workflow';

export type StatusTone = 'track' | 'risk' | 'breached' | 'hold' | 'done' | 'brand' | 'neutral';

const DOT_TONE_CLASSES: Record<StatusTone, string> = {
  track: 'bg-track-dot',
  risk: 'bg-risk-dot',
  breached: 'bg-breached-dot',
  hold: 'bg-hold-dot',
  done: 'bg-done-dot',
  brand: 'bg-brand',
  neutral: 'bg-neutral-brand',
};

const CHIP_TONE_CLASSES: Record<StatusTone, string> = {
  track: 'bg-track-bg border-track-border text-track-ink',
  risk: 'bg-risk-bg border-risk-border text-risk-ink',
  breached: 'bg-breached-bg border-breached-border text-breached-ink',
  hold: 'bg-hold-bg border-hold-border text-hold-ink',
  done: 'bg-done-bg border-done-border text-done-ink',
  brand: 'bg-brand-tint border-brand/35 text-brand-tint-ink',
  neutral: 'bg-surface-subtle border-line text-ink-muted',
};

const PROGRESS_TONE_CLASSES: Record<StatusTone, string> = {
  track: 'bg-track-dot',
  risk: 'bg-risk-dot',
  breached: 'bg-breached-dot',
  hold: 'bg-hold-dot',
  done: 'bg-done-dot',
  brand: 'bg-brand',
  neutral: 'bg-neutral-brand',
};

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onToggle, compact = false }: ThemeToggleProps) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink transition-colors duration-150 shrink-0 ${
        compact ? 'w-9 h-9' : 'h-8 px-2.5'
      }`}
    >
      <span className="material-symbols-outlined text-[18px] text-brand-ink" aria-hidden="true">
        {isDark ? 'light_mode' : 'dark_mode'}
      </span>
      {!compact && (
        <span className="font-label text-[12px] font-medium whitespace-nowrap">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
}

interface HealthDotProps {
  tone: StatusTone;
  size?: 'sm' | 'md';
  label?: string;
}

export function HealthDot({ tone, size = 'md', label }: HealthDotProps) {
  const dim = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5';
  return (
    <span
      className={`inline-block rounded-full shrink-0 ${dim} ${DOT_TONE_CLASSES[tone]}`}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

interface StatusChipProps {
  tone: StatusTone;
  label: string;
  icon?: string;
  showDot?: boolean;
  size?: 'sm' | 'md';
}

export function StatusChip({
  tone,
  label,
  icon,
  showDot = false,
  size = 'sm',
}: StatusChipProps) {
  const padClass = size === 'sm' ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-1 text-[12px] leading-4';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-label font-semibold whitespace-nowrap tabular-nums shrink-0 ${padClass} ${CHIP_TONE_CLASSES[tone]}`}
    >
      {icon ? (
        <span className="material-symbols-outlined text-[13px] shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : (
        (showDot || !icon) && <HealthDot tone={tone} size="sm" />
      )}
      <span>{label}</span>
    </span>
  );
}

interface AvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  accent?: 'captain' | 'admin' | 'neutral' | 'risk';
}

const AVATAR_SIZE_CLASSES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-9 h-9 text-[12px]',
  lg: 'w-10 h-10 text-[13px]',
};

const AVATAR_ACCENT_CLASSES = {
  captain: 'bg-brand-tint text-brand-tint-ink border-brand/40',
  admin: 'bg-brand text-brand-on border-brand',
  neutral: 'bg-surface-subtle text-ink border-line',
  risk: 'bg-breached-bg text-breached-ink border-breached-border',
};

export function Avatar({ name, size = 'md', accent = 'neutral' }: AvatarProps) {
  return (
    <div
      className={`rounded-full border flex items-center justify-center font-headline font-bold shrink-0 select-none ${AVATAR_SIZE_CLASSES[size]} ${AVATAR_ACCENT_CLASSES[accent]}`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: StatusTone;
  height?: 'xs' | 'sm' | 'md';
  ariaLabel?: string;
}

export function ProgressBar({
  value,
  max = 100,
  tone = 'brand',
  height = 'sm',
  ariaLabel,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));
  const hClass = height === 'xs' ? 'h-1' : height === 'sm' ? 'h-1.5' : 'h-2';

  return (
    <div
      role={ariaLabel ? 'progressbar' : undefined}
      aria-label={ariaLabel}
      aria-valuenow={ariaLabel ? value : undefined}
      aria-valuemin={ariaLabel ? 0 : undefined}
      aria-valuemax={ariaLabel ? safeMax : undefined}
      className={`w-full rounded-full bg-surface-subtle overflow-hidden ${hClass}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-200 ${PROGRESS_TONE_CLASSES[tone]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

interface StageStepperProps {
  stages: StageDefinition[];
  currentStageId: StageId;
}

export function StageStepper({ stages, currentStageId }: StageStepperProps) {
  const currentIdx = Math.max(
    0,
    stages.findIndex((s) => s.id === currentStageId),
  );

  const activeStage = stages[currentIdx];

  return (
    <>
      <div className="md:hidden space-y-2.5">
        <div className="w-full overflow-x-auto no-scrollbar pb-0.5">
          <ol className="flex items-center min-w-[360px] w-full">
            {stages.map((stage, idx) => {
              const isCompleted = idx < currentIdx;
              const isCurrent = idx === currentIdx;

              return (
                <li
                  key={stage.id}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="flex items-center flex-1 last:flex-none min-w-0"
                >
                  <div
                    title={`Stage ${idx + 1}: ${stage.id}`}
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-headline font-bold tabular-nums border transition-colors shrink-0 ${
                      isCurrent
                        ? 'bg-brand text-brand-on border-brand ring-2 ring-brand/30 shadow-xs'
                        : isCompleted
                        ? 'bg-done-bg text-done-ink border-done-border'
                        : 'bg-surface-subtle text-ink-muted border-line'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                        check
                      </span>
                    ) : (
                      idx + 1
                    )}
                  </div>
                  {idx < stages.length - 1 && (
                    <div
                      className={`flex-1 min-w-[8px] h-[2px] mx-1 rounded-full ${
                        isCompleted ? 'bg-done-dot' : 'bg-line'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-subtle border border-line min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-brand-tint text-brand-tint-ink font-label text-[11px] font-bold tabular-nums shrink-0">
              {currentIdx + 1}/{stages.length}
            </span>
            <span className="font-label text-[14px] leading-[1.4] font-semibold text-ink truncate">
              {activeStage ? activeStage.id : currentStageId}
            </span>
          </div>
          <span className="font-label text-[12px] text-ink-muted shrink-0">
            {currentIdx === 0
              ? 'Start'
              : currentIdx === stages.length - 1
              ? 'Final stage'
              : 'Current'}
          </span>
        </div>
      </div>

      <div className="hidden md:block w-full overflow-x-auto no-scrollbar pb-1">
        <ol className="flex items-center min-w-[640px] gap-1">
          {stages.map((stage, idx) => {
            const isCompleted = idx < currentIdx;
            const isCurrent = idx === currentIdx;

            return (
              <li key={stage.id} className="flex-1 flex items-center min-w-0">
                <div
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border min-w-0 w-full transition-colors ${
                    isCurrent
                      ? 'bg-brand-tint border-brand/50 text-brand-tint-ink'
                      : isCompleted
                      ? 'bg-done-bg border-done-border text-done-ink'
                      : 'bg-surface-subtle border-line text-ink-muted'
                  }`}
                  title={`Stage ${idx + 1}: ${stage.id}`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-headline font-bold tabular-nums shrink-0 ${
                      isCurrent
                        ? 'bg-brand text-brand-on'
                        : isCompleted
                        ? 'bg-done-ink text-surface'
                        : 'bg-surface text-ink-muted border border-line'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                        check
                      </span>
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span className="font-label text-[11px] font-semibold truncate">{stage.id}</span>
                </div>
                {idx < stages.length - 1 && (
                  <div
                    className={`w-2 h-[2px] shrink-0 ${
                      isCompleted ? 'bg-done-dot' : 'bg-line'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </>
  );
}

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`pm-card text-center flex flex-col items-center justify-center gap-2 ${
        compact ? 'p-4' : 'p-8'
      }`}
    >
      <div className="w-10 h-10 rounded-xl bg-surface-subtle border border-line text-ink-muted flex items-center justify-center">
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="space-y-0.5 max-w-sm">
        <p className="font-headline text-title-md text-ink">{title}</p>
        <p className="font-body text-body-sm text-ink-muted">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-brand-on font-label text-label-sm font-semibold transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-lg bg-surface-subtle animate-pulse border border-line/50 ${className}`}
    />
  );
}
