import { Project, StageDefinition } from '../types';
import {
  areAllSubstagesApproved,
  findStageDefinitionForProject,
  getCaptain,
  getCurrentStageSubstages,
  getProjectSlaMetrics,
} from '../utils/workflow';
import { Avatar, ProgressBar, SkeletonBox, StatusChip, StatusTone } from './DesignPrimitives';
import { LikeButton } from './LikeButton';

interface ProjectCardProps {
  project: Project;
  stages: StageDefinition[];
  isSelected: boolean;
  currentUserEmail?: string;
  onSelect: () => void;
  onEdit?: () => void;
  onToggleLike?: () => void;
  showLikeCount?: boolean;
}

export function ProjectCard({
  project,
  stages,
  isSelected,
  currentUserEmail = '',
  onSelect,
  onEdit,
  onToggleLike,
  showLikeCount = false,
}: ProjectCardProps) {
  const captain = getCaptain(project);
  const sla = getProjectSlaMetrics(project, stages);
  const subs = getCurrentStageSubstages(project);
  const approvedSubs = subs.filter((s) => s.status === 'Approved').length;
  const stageDef = findStageDefinitionForProject(project, stages);
  const awaitingGate =
    project.status === 'Active' &&
    areAllSubstagesApproved(project) &&
    project.gateStatus === 'Pending';

  const likedBy = Array.isArray(project.likedBy) ? project.likedBy : [];
  const normalizedEmail = currentUserEmail.trim().toLowerCase();
  const likeCount =
    typeof project.likeCount === 'number' ? project.likeCount : likedBy.length;
  const isLiked =
    typeof project.likedByMe === 'boolean'
      ? project.likedByMe
      : Boolean(normalizedEmail && likedBy.includes(normalizedEmail));

  const slaBadgeText =
    sla.health === 'Late'
      ? `Late +${sla.overdueWorkingDays}d`
      : sla.health === 'Paused'
        ? `Paused ${sla.elapsedWorkingDays}/${sla.slaDays}d`
        : sla.health === 'Completed'
          ? 'Completed'
          : sla.health === 'Cancelled'
            ? 'Cancelled'
            : `${sla.elapsedWorkingDays}/${sla.slaDays}d SLA`;

  const slaTone: StatusTone =
    sla.health === 'Late'
      ? 'breached'
      : sla.health === 'At Risk'
        ? 'risk'
        : sla.health === 'Paused' || sla.health === 'Cancelled'
          ? 'hold'
          : sla.health === 'Completed'
            ? 'done'
            : 'track';

  return (
    <article
      tabIndex={0}
      role="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`pm-card pm-card-interactive p-4 cursor-pointer flex flex-col justify-between min-w-0 ${
        isSelected
          ? 'border-brand ring-2 ring-brand/30'
          : sla.isLate
            ? 'border-breached-border'
            : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <StatusChip tone="brand" label={project.currentStage} />
          <StatusChip tone={slaTone} label={slaBadgeText} />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            aria-label={`Inspect ${project.name}`}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-brand-ink hover:bg-brand-tint transition-colors"
          >
            <span className="material-symbols-outlined text-[19px]">visibility</span>
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              aria-label={`Edit ${project.name}`}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">edit</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 min-w-0 space-y-2">
        <h3 className="font-headline text-title-md text-ink line-clamp-2">
          {project.name}
        </h3>
        <p className="font-body text-[14px] leading-[1.48] md:text-body-sm text-ink-muted line-clamp-2">
          {project.description}
        </p>

        <div className="pt-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2 font-label text-label-sm text-ink-muted tabular-nums">
            <span>
              Substages {approvedSubs}/{subs.length} · Owner: {stageDef?.defaultOwner ?? 'Captain'}
            </span>
            <span className="truncate">
              {awaitingGate ? `Awaiting ${stageDef?.gate} Gate` : `Gate: ${project.gateStatus}`}
            </span>
          </div>
          <ProgressBar
            value={approvedSubs}
            max={Math.max(1, subs.length)}
            tone={sla.isLate ? 'breached' : 'brand'}
            height="xs"
          />
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-line flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="flex items-center gap-1 text-ink-muted shrink-0">
            <span className="material-symbols-outlined text-[16px]">groups</span>
            <span className="font-label text-label-sm font-medium tabular-nums">
              {project.members.length} · {project.status}
            </span>
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <Avatar
              name={captain ? captain.name : '?'}
              size="xs"
              accent={captain ? 'captain' : 'neutral'}
            />
            <span className="font-label text-label-sm font-medium truncate text-ink">
              {captain ? captain.name : 'No Captain'}
            </span>
          </div>
        </div>

        {(onToggleLike || showLikeCount) && (
          <LikeButton
            liked={isLiked}
            count={likeCount}
            labelContext={project.name}
            onToggle={onToggleLike}
            disabled={!onToggleLike}
            size="sm"
          />
        )}
      </div>
    </article>
  );
}

export function ProjectCardSkeleton() {
  return (
    <div aria-hidden="true" className="pm-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <SkeletonBox className="h-6 w-28" />
        <SkeletonBox className="h-8 w-16" />
      </div>
      <div className="space-y-2">
        <SkeletonBox className="h-5 w-3/4" />
        <SkeletonBox className="h-4 w-full" />
      </div>
      <div className="pt-3 border-t border-line flex items-center justify-between">
        <SkeletonBox className="h-4 w-24" />
        <SkeletonBox className="h-4 w-28" />
      </div>
    </div>
  );
}
