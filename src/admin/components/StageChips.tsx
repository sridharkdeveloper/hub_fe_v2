import type { KeyboardEvent } from 'react';
import type { ProjectStageCardItem } from '../services/projectStagesService';

interface StageChipsProps {
  apiStages: ProjectStageCardItem[] | null;
  stagesLoading?: boolean;
  stagesError?: string | null;
  onRetryStages?: () => void;
  stageCounts?: Record<string, number>;
  allProjectsCount: number;
  selectedStageCode: string | null;
  resultCountLabel: string;
  onSelectAll: () => void;
  onSelectStageItem: (stage: ProjectStageCardItem) => void;
  onOpenAddStage?: () => void;
  onOpenEditStages?: () => void;
}

function handleTabListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
  const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(e.key)) return;

  const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  if (tabs.length === 0) return;

  const currentIdx = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (currentIdx === -1) return;

  e.preventDefault();
  let nextIdx = currentIdx;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    nextIdx = (currentIdx + 1) % tabs.length;
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
  } else if (e.key === 'Home') {
    nextIdx = 0;
  } else if (e.key === 'End') {
    nextIdx = tabs.length - 1;
  }
  tabs[nextIdx]?.focus();
}

export function StageChips({
  apiStages,
  stagesLoading = false,
  stagesError = null,
  onRetryStages,
  stageCounts,
  allProjectsCount,
  selectedStageCode,
  resultCountLabel,
  onSelectAll,
  onSelectStageItem,
  onOpenAddStage,
  onOpenEditStages,
}: StageChipsProps) {
  const activeStage = selectedStageCode
    ? apiStages?.find((s) => s.stageCode === selectedStageCode)
    : undefined;

  return (
    <section aria-label="Project lifecycle stages" className="lg:hidden space-y-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2 className="font-headline text-title-md text-ink truncate">Project Stages</h2>
        <div className="flex items-center gap-2 shrink-0">
          {selectedStageCode !== null && (
            <button
              type="button"
              onClick={onSelectAll}
              className="font-label text-[12px] leading-[16px] text-brand-ink font-semibold hover:underline"
            >
              Show all stages
            </button>
          )}
          <span className="font-label text-[12px] leading-[16px] font-medium text-ink-muted tabular-nums">
            {resultCountLabel}
          </span>
        </div>
      </div>

      {stagesError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-risk-border bg-risk-bg text-risk-ink font-body text-body-sm"
        >
          <span className="min-w-0 truncate">{stagesError}</span>
          {onRetryStages && (
            <button
              type="button"
              onClick={onRetryStages}
              className="px-2.5 py-1 rounded-lg border border-risk-border bg-surface text-ink font-label text-label-sm font-semibold hover:bg-surface-hover shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {stagesLoading && apiStages === null ? (
        <div
          role="status"
          aria-label="Loading project stages"
          className="flex flex-wrap items-center gap-2 min-w-0"
        >
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[44px] w-24 rounded-lg bg-surface-subtle border border-line animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Filter projects by stage"
          onKeyDown={handleTabListKeyDown}
          className="flex flex-wrap items-center gap-2 min-w-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedStageCode === null}
            aria-current={selectedStageCode === null ? 'true' : undefined}
            onClick={onSelectAll}
            className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
              selectedStageCode === null
                ? 'bg-nav-active-bg text-nav-active-ink border-brand/50'
                : 'bg-surface text-ink border-line hover:border-brand/50'
            }`}
          >
            <span>All</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[12px] leading-[14px] tabular-nums ${
                selectedStageCode === null
                  ? 'bg-brand text-brand-on'
                  : 'bg-surface-subtle text-ink-muted'
              }`}
            >
              {allProjectsCount}
            </span>
          </button>

          {(apiStages ?? []).map((stage) => {
            const isSelected =
              selectedStageCode !== null && selectedStageCode === stage.stageCode;
            const count =
              stageCounts && typeof stageCounts[stage.id] === 'number'
                ? stageCounts[stage.id]
                : stage.projectCount;

            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-label={`${stage.stageOrder}. ${stage.stageName} (${count})`}
                aria-selected={isSelected}
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => onSelectStageItem(stage)}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 ${
                  isSelected
                    ? 'bg-nav-active-bg text-nav-active-ink border-brand/50'
                    : 'bg-surface text-ink border-line hover:border-brand/50'
                }`}
              >
                <span>
                  {stage.stageOrder}. {stage.stageName}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[12px] leading-[14px] tabular-nums ${
                    isSelected
                      ? 'bg-brand text-brand-on'
                      : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {onOpenAddStage && (
            <button
              type="button"
              onClick={onOpenAddStage}
              aria-label={`Add Stage ${(apiStages?.length ?? 0) + 1}`}
              className="min-h-[44px] px-3 py-1.5 rounded-lg border border-dashed border-brand/60 bg-surface hover:bg-brand-tint text-brand-ink font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Stage</span>
            </button>
          )}

          {onOpenEditStages && (
            <button
              type="button"
              onClick={onOpenEditStages}
              aria-label="Edit project stages"
              className="min-h-[44px] px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-[18px]">swap_vert</span>
              <span>Edit Stages</span>
            </button>
          )}
        </div>
      )}

      <p className="font-body text-[13px] leading-[19px] text-ink-muted break-words">
        {activeStage
          ? `${activeStage.stageOrder}. ${activeStage.stageName} · ${activeStage.slaDays}d SLA${
              activeStage.defaultOwner ? ` · Owner: ${activeStage.defaultOwner}` : ''
            } · Gate: ${activeStage.gateDisplay}`
          : 'Tap any stage above to inspect its projects.'}
      </p>
    </section>
  );
}
