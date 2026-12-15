import type { ProjectRecord } from '../../../shared/projects';
import {
  formatProjectDate,
  getProgressModeLabel,
  getProjectPriorityMeta,
  getProjectStatusMeta,
  ProjectCoverBanner,
  ProjectIconAvatar,
} from './IconCoverPicker';

interface ProjectCardProps {
  project: ProjectRecord;
  compact?: boolean;
  onOpen: (projectId: string) => void;
  onEdit?: (project: ProjectRecord) => void;
  onDelete?: (project: ProjectRecord) => void;
}

export function ProjectCard({
  project,
  compact = false,
  onOpen,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const statusMeta = getProjectStatusMeta(project.status);
  const priorityMeta = getProjectPriorityMeta(project.priority);

  return (
    <article
      className="group rounded-lg border border-outline-variant bg-surface-container overflow-hidden shadow-sm transition-colors duration-state-change hover:border-outline hover:bg-surface-container-high flex flex-col"
    >
      {!compact && (
        <ProjectCoverBanner coverImagePath={project.coverImagePath} heightClass="h-20">
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label text-label-sm backdrop-blur-sm ${statusMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
          </div>
        </ProjectCoverBanner>
      )}

      <div className="p-gutter-lg flex flex-col gap-3 flex-1">
        <div className="flex items-start justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onOpen(project.id)}
            className="flex items-start gap-3 text-left min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-md"
          >
            <div className={compact ? '' : '-mt-7 relative z-10'}>
              <ProjectIconAvatar
                iconType={project.iconType}
                iconValue={project.iconValue}
                size={compact ? 'sm' : 'md'}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-headline text-title-lg text-on-surface group-hover:text-secondary transition-colors truncate">
                {project.name}
              </h3>
              {project.description && (
                <p className="mt-0.5 font-body text-body-sm text-on-surface-variant line-clamp-2">
                  {project.description}
                </p>
              )}
            </div>
          </button>

          {(onEdit || onDelete) && (
            <div className="flex items-center gap-1 shrink-0 opacity-85 group-hover:opacity-100">
              {onEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(project);
                  }}
                  aria-label={`Edit ${project.name}`}
                  data-tooltip="Edit project"
                  className="twh-btn-icon h-7 w-7"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    edit
                  </span>
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(project);
                  }}
                  aria-label={`Delete ${project.name}`}
                  data-tooltip="Delete project"
                  className="twh-btn-icon h-7 w-7 hover:text-error"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    delete
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 font-label text-label-sm">
            <span className="text-on-surface-variant">
              {getProgressModeLabel(project.progressMode)}
            </span>
            <span className="font-mono text-mono-sm text-tertiary tabular-nums">
              {project.progressPercent}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-surface-container-low overflow-hidden border border-outline-variant/60">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                project.progressPercent >= 100
                  ? 'bg-success'
                  : 'bg-gradient-to-r from-primary to-tertiary'
              }`}
              style={{ width: `${project.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Metrics & Footer */}
        <div className="mt-auto pt-2 border-t border-outline-variant/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
            <span className="inline-flex items-center gap-1" title="Completed / Total Tasks">
              <span className="material-symbols-outlined text-[14px] text-secondary" aria-hidden="true">
                check_circle
              </span>
              {project.completedTasks}/{project.totalTasks}
            </span>
            <span className="inline-flex items-center gap-1" title="Milestones">
              <span className="material-symbols-outlined text-[14px] text-tertiary" aria-hidden="true">
                flag
              </span>
              {project.completedMilestones}/{project.totalMilestones}
            </span>
            {project.linkedNotesCount > 0 && (
              <span className="inline-flex items-center gap-1" title="Linked Notes">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  description
                </span>
                {project.linkedNotesCount}
              </span>
            )}
            {project.linkedFilesCount > 0 && (
              <span className="inline-flex items-center gap-1" title="Linked Files">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  attach_file
                </span>
                {project.linkedFilesCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {project.targetDate && (
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {formatProjectDate(project.targetDate)}
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 font-label text-label-sm ${priorityMeta.badgeClass}`}
            >
              {priorityMeta.label}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
