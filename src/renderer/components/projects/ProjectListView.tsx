import type { ProjectRecord } from '../../../shared/projects';
import {
  formatProjectDate,
  getProjectPriorityMeta,
  getProjectStatusMeta,
  ProjectIconAvatar,
} from './IconCoverPicker';

interface ProjectListViewProps {
  projects: readonly ProjectRecord[];
  onOpen: (projectId: string) => void;
  onEdit: (project: ProjectRecord) => void;
  onDelete: (project: ProjectRecord) => void;
}

export function ProjectListView({
  projects,
  onOpen,
  onEdit,
  onDelete,
}: ProjectListViewProps) {
  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-sm text-on-surface-variant">
              <th className="py-2.5 px-4">Project</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Priority</th>
              <th className="py-2.5 px-3 min-w-[150px]">Progress</th>
              <th className="py-2.5 px-3">Tasks</th>
              <th className="py-2.5 px-3">Milestones</th>
              <th className="py-2.5 px-3">Notes / Files</th>
              <th className="py-2.5 px-3">Target Date</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {projects.map((project) => {
              const statusMeta = getProjectStatusMeta(project.status);
              const priorityMeta = getProjectPriorityMeta(project.priority);

              return (
                <tr
                  key={project.id}
                  className="hover:bg-surface-container-high/60 transition-colors duration-state-change"
                >
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onOpen(project.id)}
                      className="flex items-center gap-3 text-left group min-w-0 max-w-sm"
                    >
                      <ProjectIconAvatar
                        iconType={project.iconType}
                        iconValue={project.iconValue}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-title text-title-md text-on-surface group-hover:text-secondary truncate">
                          {project.name}
                        </div>
                        {project.description && (
                          <div className="font-body text-body-sm text-on-surface-variant truncate">
                            {project.description}
                          </div>
                        )}
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-label text-label-sm ${statusMeta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                      {statusMeta.label}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-label text-label-sm ${priorityMeta.badgeClass}`}
                    >
                      {priorityMeta.label}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 rounded-full bg-surface-container-low overflow-hidden border border-outline-variant/60">
                        <div
                          className={`h-full rounded-full ${
                            project.progressPercent >= 100
                              ? 'bg-success'
                              : 'bg-gradient-to-r from-primary to-tertiary'
                          }`}
                          style={{ width: `${project.progressPercent}%` }}
                        />
                      </div>
                      <span className="font-mono text-mono-sm text-tertiary tabular-nums w-9 text-right">
                        {project.progressPercent}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {project.completedTasks}/{project.totalTasks}
                  </td>
                  <td className="py-3 px-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {project.completedMilestones}/{project.totalMilestones}
                  </td>
                  <td className="py-3 px-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {project.linkedNotesCount}N · {project.linkedFilesCount}F
                  </td>
                  <td className="py-3 px-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                    {formatProjectDate(project.targetDate)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpen(project.id)}
                        className="twh-btn twh-btn-secondary h-7 px-2.5 text-label-sm"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(project)}
                        aria-label={`Edit ${project.name}`}
                        className="twh-btn-icon h-7 w-7"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(project)}
                        aria-label={`Delete ${project.name}`}
                        className="twh-btn-icon h-7 w-7 hover:text-error"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
