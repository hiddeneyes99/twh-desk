import type { AppRouteId } from '../../navigation/routes';
import type { DashboardProject, DashboardTask, PriorityLevel } from './types';

interface DashboardLeftStackProps {
  tasks: DashboardTask[];
  focusTask: DashboardTask | null;
  projects: DashboardProject[];
  totalTasksCount: number;
  completedTasksCount: number;
  completionPercent: number;
  focusRunning: boolean;
  onToggleTask: (id: string) => void;
  onToggleFocus: () => void;
  onNavigate: (route: AppRouteId) => void;
  showProjects?: boolean;
}

function getPriorityClasses(priority: PriorityLevel): string {
  switch (priority) {
    case 'High':
      return 'border-error/30 bg-error/15 text-error';
    case 'Medium':
      return 'border-warning/30 bg-warning/15 text-warning';
    case 'Low':
      return 'border-success/30 bg-success/15 text-success';
  }
}

function getProjectBarClasses(variant: DashboardProject['barVariant']): string {
  switch (variant) {
    case 'purple':
      return 'bg-gradient-to-r from-primary to-secondary';
    case 'cyan':
      return 'bg-tertiary';
    case 'emerald':
      return 'bg-gradient-to-r from-tertiary to-success';
  }
}

export function DashboardLeftStack({
  tasks,
  focusTask,
  projects,
  totalTasksCount,
  completedTasksCount,
  completionPercent,
  focusRunning,
  onToggleTask,
  onToggleFocus,
  onNavigate,
  showProjects = true,
}: DashboardLeftStackProps) {
  return (
    <div className="col-span-12 md:col-span-7 flex flex-col gap-gutter-lg">
      {/* Today's Focus */}
      <article
        data-component-id="card-action"
        data-component-type="card"
        data-component-variant="action"
        className="twh-focus-hero-card relative overflow-hidden rounded-lg border border-primary/45 bg-gradient-to-br from-primary-container via-surface-container to-surface-container-low p-gutter-xl shadow-lg shadow-primary/15"
      >
        <div className="relative z-10 flex items-center justify-between gap-gutter-lg">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-warning"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                star
              </span>
              <span
                data-design-text-token="label-lg"
                className="font-label text-label-lg text-secondary"
              >
                Today&apos;s Focus
              </span>
              <span
                data-component-id="badge-priority-high"
                data-component-type="badge"
                data-component-variant="error"
                role="status"
                className="inline-flex items-center rounded-full border border-error/30 bg-error/15 px-2.5 py-0.5 text-error"
              >
                <span data-design-text-token="label-sm" className="font-label text-label-sm">
                  {focusTask ? focusTask.priority : 'Ready'}
                </span>
              </span>
            </div>
            <h2
              data-design-text-token="headline-md"
              className="mt-1 font-headline text-headline-md text-on-surface truncate"
            >
              {focusTask ? focusTask.title : 'No active focus task yet'}
            </h2>
            <p
              data-design-text-token="body-sm"
              className="font-body text-body-sm text-on-surface-variant"
            >
              {focusTask
                ? 'Your top-priority active task from My Tasks.'
                : 'Add a task in Quick Capture or My Tasks to begin.'}
            </p>
          </div>

          <button
            id="start-focus-btn"
            data-component-id="button-with-icon"
            data-component-type="button"
            data-component-variant="with-icon"
            type="button"
            onClick={onToggleFocus}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-on-primary shadow-md shadow-primary/35 transition-colors duration-state-change hover:bg-primary/90"
          >
            <span
              id="focus-btn-icon"
              className="material-symbols-outlined text-base"
              aria-hidden="true"
            >
              {focusRunning ? 'pause' : 'arrow_forward'}
            </span>
            <span
              id="focus-btn-label"
              data-design-text-token="label-lg"
              className="font-label text-label-lg"
            >
              {focusRunning ? 'Pause Focus' : 'Start Focus'}
            </span>
          </button>
        </div>
      </article>

      {/* My Day */}
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-lg text-tertiary"
              aria-hidden="true"
            >
              task_alt
            </span>
            <h3
              data-design-text-token="title-lg"
              className="font-headline text-title-lg text-on-surface"
            >
              My Day
            </h3>
          </div>
          <span
            id="my-day-counter"
            data-design-text-token="label-sm"
            className="font-label text-label-sm text-on-surface-variant tabular-nums"
          >
            {completedTasksCount} / {totalTasksCount} Completed
          </span>
        </header>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
          <div
            id="my-day-bar"
            className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-surface-enter"
            style={{ width: `${completionPercent}%` }}
          />
        </div>

        <ul id="my-day-list" className="flex flex-col gap-1">
          {tasks.length === 0 ? (
            <li className="px-2.5 py-2 font-body text-body-sm text-on-surface-variant">
              No matching tasks for this filter.
            </li>
          ) : (
            tasks.map((task) => (
              <li
                key={task.id}
                className="task-row flex items-center justify-between gap-gutter-sm rounded-md px-2.5 py-1.5 hover:bg-surface-container-high"
              >
                <label className="flex items-center gap-gutter-md cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => onToggleTask(task.id)}
                    className="task-checkbox h-4 w-4 rounded-full border-outline bg-surface-container-low accent-primary focus:ring-primary focus:ring-offset-0 cursor-pointer"
                  />
                  <span
                    data-design-text-token="body-md"
                    className={`task-text font-body text-body-md truncate ${
                      task.completed
                        ? 'text-on-surface-variant line-through'
                        : 'text-on-surface'
                    }`}
                  >
                    {task.title}
                  </span>
                </label>
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 shrink-0 ${getPriorityClasses(
                    task.priority
                  )}`}
                >
                  <span
                    data-design-text-token="label-sm"
                    className="font-label text-label-sm"
                  >
                    {task.priority}
                  </span>
                </span>
              </li>
            ))
          )}
        </ul>
      </article>

      {/* Active Projects */}
      {showProjects && (
      <article
        data-component-id="card-elevated"
        data-component-type="card"
        data-component-variant="elevated"
        className="flex-1 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="material-symbols-outlined text-lg text-secondary shrink-0"
              aria-hidden="true"
            >
              folder_open
            </span>
            <h3
              data-design-text-token="title-lg"
              className="font-headline text-title-lg text-on-surface"
            >
              Active Projects
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            data-design-text-token="label-sm"
            className="font-label text-label-sm text-secondary hover:underline cursor-pointer"
          >
            View All
          </button>
        </header>

        <div className="flex flex-col gap-gutter-md">
          {projects.length === 0 ? (
            <div className="rounded-md border border-dashed border-outline-variant bg-surface-container-low/40 px-3 py-4 text-center font-body text-body-sm text-on-surface-variant">
              No active projects yet.
            </div>
          ) : (
            projects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() => onNavigate('projects')}
              className="flex items-center justify-between gap-gutter-md text-left rounded-md px-2 py-1.5 hover:bg-surface-container-high/60 transition-colors duration-state-change"
            >
              <span
                data-design-text-token="title-md"
                className="font-title text-title-md text-on-surface w-40 truncate"
              >
                {project.name}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container-highest">
                <div
                  className={`h-full rounded-full ${getProjectBarClasses(
                    project.barVariant
                  )}`}
                  style={{ width: `${project.progress}%` }}
                />
              </div>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-on-surface-variant tabular-nums"
              >
                {project.progress}%
              </span>
            </button>
          ))
          )}
        </div>

        <footer className="mt-auto pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-2">
          <span
            data-design-text-token="body-sm"
            className="font-body text-body-sm text-on-surface-variant tabular-nums"
          >
            {projects.length} active workspaces · Avg.{' '}
            {projects.length > 0
              ? Math.round(
                  projects.reduce((sum, p) => sum + p.progress, 0) / projects.length
                )
              : 0}
            % complete
          </span>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            data-design-text-token="label-sm"
            className="inline-flex items-center gap-1 font-label text-label-sm text-tertiary hover:underline"
          >
            <span>Open Workspaces</span>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        </footer>
      </article>
      )}
    </div>
  );
}
