import { STAGES } from '../data/seedData';
import { Project, StageDefinition, StageId } from '../types';

interface StageChipsProps {
  projects: Project[];
  stages?: StageDefinition[];
  stageCounts?: Record<string, number>;
  stageDisplayNames?: Record<string, string>;
  statusFilter: 'all' | StageId;
  resultCount: number;
  onSelectStage: (stage: 'all' | StageId) => void;
  onOpenAddStage?: () => void;
  onOpenEditStages?: () => void;
}

const MOBILE_STAGE_SHORT_LABELS: Record<string, string> = {
  Initiation: 'Initiation',
  Planning: 'Planning',
  Design: 'Design',
  Development: 'Dev',
  Testing: 'Testing',
  Deployment: 'Deploy',
  'Monitoring and Support': 'Support',
  Closure: 'Closure',
};

export function StageChips({
  projects,
  stages = STAGES,
  stageCounts,
  stageDisplayNames,
  statusFilter,
  resultCount,
  onSelectStage,
  onOpenAddStage,
  onOpenEditStages,
}: StageChipsProps) {
  const activeStageIndex = stages.findIndex((s) => s.id === statusFilter);
  const activeStageDef = activeStageIndex >= 0 ? stages[activeStageIndex] : undefined;
  const countText = `${resultCount} ${resultCount === 1 ? 'project' : 'projects'}`;

  return (
    <section aria-label="Project lifecycle stages" className="lg:hidden space-y-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2 className="font-headline text-title-md text-ink truncate">Project Stages</h2>
        <span className="font-label text-[12px] leading-[16px] font-medium text-ink-muted tabular-nums shrink-0">
          {countText}
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Filter projects by stage"
        className="flex flex-wrap items-center gap-2 min-w-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={statusFilter === 'all'}
          aria-current={statusFilter === 'all' ? 'true' : undefined}
          onClick={() => onSelectStage('all')}
          className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 ${
            statusFilter === 'all'
              ? 'bg-nav-active-bg text-nav-active-ink border-brand/50'
              : 'bg-surface text-ink border-line hover:border-brand/50'
          }`}
        >
          <span>All</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[12px] leading-[14px] tabular-nums ${
              statusFilter === 'all'
                ? 'bg-brand text-brand-on'
                : 'bg-surface-subtle text-ink-muted'
            }`}
          >
            {projects.length}
          </span>
        </button>

        {stages.map((stage, idx) => {
          const isSelected = statusFilter === stage.id;
          const count =
            stageCounts && typeof stageCounts[stage.id] === 'number'
              ? stageCounts[stage.id]
              : projects.filter((p) => p.currentStage === stage.id).length;
          const displayName = stageDisplayNames?.[stage.id] ?? stage.id;
          const shortLabel = MOBILE_STAGE_SHORT_LABELS[stage.id] ?? displayName;

          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-label={`${idx + 1}. ${displayName} (${count})`}
              aria-selected={isSelected}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelectStage(isSelected ? 'all' : stage.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg border font-label text-[13px] leading-[18px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 ${
                isSelected
                  ? 'bg-nav-active-bg text-nav-active-ink border-brand/50'
                  : 'bg-surface text-ink border-line hover:border-brand/50'
              }`}
            >
              <span>
                {idx + 1}. {shortLabel}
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
            aria-label={`Add Stage ${stages.length + 1}`}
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

      <p className="font-body text-[13px] leading-[19px] text-ink-muted break-words">
        {activeStageDef
          ? `${activeStageIndex + 1}. ${stageDisplayNames?.[activeStageDef.id] ?? activeStageDef.id} · ${activeStageDef.slaWorkingDays}d SLA · Owner: ${activeStageDef.defaultOwner} · Gate: ${activeStageDef.gate}`
          : 'Tap any stage above to inspect its projects.'}
      </p>
    </section>
  );
}
