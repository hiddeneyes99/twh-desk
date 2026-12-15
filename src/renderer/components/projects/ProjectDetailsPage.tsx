import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CreateMilestoneInput,
  CreateResourceInput,
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
} from '../../../shared/projects';
import type { CreateTaskInput, TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePicker } from '../common/DatePicker';
import { TaskCreateModal } from '../tasks/TaskCreateModal';
import {
  formatCompactDate,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTaskCode,
  isTaskOverdue,
} from '../tasks/task-utils';
import { ProjectIconBadge } from './ProjectIconBadge';
import {
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  computeProjectProgress,
  getProjectCode,
  getProjectCoverStyle,
  getProjectStatusBadgeClasses,
  getProjectStatusLabel,
} from './project-utils';

interface ProjectDetailsPageProps {
  project: ProjectRecord;
  allTasks: readonly TaskRecord[];
  onBack: () => void;
  onEditModal: () => void;
  onUpdateProject: (id: string, input: UpdateProjectInput) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onOpenTask: (taskId: string) => void;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
  onLinkTask: (taskId: string, projectId: string | null) => Promise<void>;
  onCompleteTask: (taskId: string) => Promise<void>;
  onReopenTask: (taskId: string) => Promise<void>;
  onAddMilestone: (input: CreateMilestoneInput) => Promise<void>;
  onToggleMilestone: (id: string) => Promise<void>;
  onDeleteMilestone: (id: string) => Promise<void>;
  onAddResource: (input: CreateResourceInput) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
}

type DetailTab = 'tasks' | 'milestones' | 'resources';

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ProjectDetailsPage({
  project,
  allTasks,
  onBack,
  onEditModal,
  onUpdateProject,
  onDeleteProject,
  onOpenTask,
  onCreateTask,
  onLinkTask,
  onCompleteTask,
  onReopenTask,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onAddResource,
  onDeleteResource,
}: ProjectDetailsPageProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('tasks');
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');

  const [newResourceTitle, setNewResourceTitle] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');

  useEffect(() => {
    setName(project.name);
    setDescription(project.description);
  }, [project.id, project.name, project.description]);

  const linkedTasks = useMemo(
    () => allTasks.filter((t) => t.projectId === project.id),
    [allTasks, project.id]
  );

  const unlinkedTaskOptions = useMemo<DropdownOption<string>[]>(
    () =>
      allTasks
        .filter((t) => t.projectId !== project.id)
        .map((t) => ({
          value: t.id,
          label: `${getTaskCode(t)} — ${t.title}`,
          icon: t.status === 'completed' ? 'check_circle' : 'radio_button_unchecked',
        })),
    [allTasks, project.id]
  );

  const progress = useMemo(
    () => computeProjectProgress(project, allTasks),
    [project, allTasks]
  );

  const commitName = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setName(project.name);
      return;
    }
    if (trimmed !== project.name) {
      void onUpdateProject(project.id, { name: trimmed });
    }
  };

  const commitDescription = () => {
    const trimmed = description.trim();
    if (trimmed !== project.description) {
      void onUpdateProject(project.id, { description: trimmed });
    }
  };

  const handleAddMilestone = async (e: FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim()) return;
    await onAddMilestone({
      projectId: project.id,
      title: newMilestoneTitle.trim(),
      targetDate: newMilestoneDate || null,
    });
    setNewMilestoneTitle('');
    setNewMilestoneDate('');
  };

  const handleAttachFile = async () => {
    const picked = await window.twhDesk?.pickResourceFile();
    if (!picked) return;
    await onAddResource({
      projectId: project.id,
      title: picked.title,
      resourceType: 'file',
      pathOrUrl: picked.pathOrUrl,
    });
  };

  const handleAddUrl = async (e: FormEvent) => {
    e.preventDefault();
    if (!newResourceTitle.trim() || !newResourceUrl.trim()) return;
    await onAddResource({
      projectId: project.id,
      title: newResourceTitle.trim(),
      resourceType: 'url',
      pathOrUrl: newResourceUrl.trim(),
    });
    setNewResourceTitle('');
    setNewResourceUrl('');
  };

  return (
    <div
      id="page-project-details"
      className="col-span-12 flex-1 flex flex-col gap-gutter-lg animate-page-enter"
    >
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={onBack}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Projects</span>
          </button>

          <span className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1 font-mono text-mono-sm text-secondary">
            {getProjectCode(project)}
          </span>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getProjectStatusBadgeClasses(
              project.status
            )}`}
          >
            {getProjectStatusLabel(project.status)}
          </span>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onEditModal}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              palette
            </span>
            <span>Customize</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void onUpdateProject(project.id, {
                status: project.status === 'completed' ? 'active' : 'completed',
              })
            }
            className={`twh-btn ${
              project.status === 'completed'
                ? 'twh-btn-secondary text-tertiary'
                : 'twh-btn-primary'
            }`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {project.status === 'completed' ? 'restart_alt' : 'check_circle'}
            </span>
            <span>
              {project.status === 'completed' ? 'Reopen Project' : 'Mark Completed'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="twh-btn twh-btn-danger"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              delete
            </span>
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Hero Cover Banner */}
      <section className="rounded-xl border border-outline-variant bg-surface-container overflow-hidden">
        <div className="relative h-28 w-full" style={getProjectCoverStyle(project.coverImage)}>
          <div className="absolute inset-0 bg-gradient-to-t from-surface-container via-black/25 to-transparent" />
        </div>
        <div className="px-gutter-xl pb-gutter-xl -mt-8 relative flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-end justify-between gap-gutter-md">
            <div className="flex items-end gap-4 min-w-0 flex-1">
              <ProjectIconBadge
                iconType={project.iconType}
                iconValue={project.iconValue}
                name={project.name}
                size="lg"
              />
              <div className="min-w-0 flex-1 pt-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  aria-label="Project Name"
                  className="w-full bg-transparent font-headline text-headline-lg text-on-surface focus:outline-none focus:ring-1 focus:ring-primary/50 rounded px-1 -ml-1"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <div className="font-mono text-mono-sm text-secondary tabular-nums">
                  {progress.percent}% Complete
                </div>
                <div className="font-label text-label-sm text-on-surface-variant tabular-nums">
                  {progress.completedTasks}/{progress.totalTasks} tasks ·{' '}
                  {progress.completedMilestones}/{progress.totalMilestones} milestones
                </div>
              </div>
            </div>
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDescription}
            placeholder="Add project scope, notes, or objectives..."
            className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
          />

          <div className="h-2 w-full rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-300"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main 8+4 Grid */}
      <div className="grid grid-cols-12 gap-section items-start">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-gutter-md">
          {/* Section Tabs */}
          <div className="flex items-center justify-between gap-3 border-b border-outline-variant pb-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'tasks', label: `Linked Tasks (${linkedTasks.length})`, icon: 'checklist' },
                  {
                    id: 'milestones',
                    label: `Milestones (${project.milestones.length})`,
                    icon: 'flag',
                  },
                  {
                    id: 'resources',
                    label: `Resources (${project.resources.length})`,
                    icon: 'attach_file',
                  },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`twh-btn h-8 px-3 ${
                      active ? 'twh-btn-primary' : 'twh-btn-ghost'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'tasks' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-low px-gutter-xl py-3">
                <span className="font-title text-title-md text-on-surface">
                  Project Tasks (Single Source of Truth)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {unlinkedTaskOptions.length > 0 && (
                    <div className="w-56">
                      <CustomDropdown
                        value=""
                        options={[
                          { value: '', label: 'Link existing task...', icon: 'link' },
                          ...unlinkedTaskOptions,
                        ]}
                        fullWidth
                        ariaLabel="Link existing task"
                        onChange={(taskId) => {
                          if (taskId) void onLinkTask(taskId, project.id);
                        }}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCreateTaskOpen(true)}
                    className="twh-btn twh-btn-primary h-8 px-3"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                    <span>New Project Task</span>
                  </button>
                </div>
              </div>

              {linkedTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-10 text-center gap-2">
                  <span
                    className="material-symbols-outlined text-3xl text-on-surface-variant"
                    aria-hidden="true"
                  >
                    playlist_add
                  </span>
                  <p className="font-title text-title-md text-on-surface">
                    No tasks linked to this project yet
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant max-w-md">
                    Create a new task here or link an existing task — changes sync automatically with My Tasks.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {linkedTasks.map((t) => {
                    const isDone = t.status === 'completed';
                    const overdue = isTaskOverdue(t);
                    return (
                      <li
                        key={t.id}
                        onClick={() => onOpenTask(t.id)}
                        className="flex items-center justify-between gap-3 px-gutter-xl py-3 cursor-pointer hover:bg-surface-container-high/50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isDone) void onReopenTask(t.id);
                              else void onCompleteTask(t.id);
                            }}
                            aria-label={`${isDone ? 'Reopen' : 'Complete'} ${t.title}`}
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                              isDone
                                ? 'border-success bg-success text-on-success'
                                : 'border-outline bg-surface-container-low text-transparent hover:border-primary'
                            }`}
                          >
                            <span className="material-symbols-outlined text-xs" aria-hidden="true">
                              check
                            </span>
                          </button>
                          <span className="font-mono text-mono-sm text-secondary shrink-0">
                            {getTaskCode(t)}
                          </span>
                          <span
                            className={`font-body text-body-md truncate ${
                              isDone
                                ? 'line-through text-on-surface-variant'
                                : 'text-on-surface'
                            }`}
                          >
                            {t.title}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono text-mono-sm tabular-nums ${
                              overdue ? 'text-error' : 'text-on-surface-variant'
                            }`}
                          >
                            {formatCompactDate(t.dueDate)}
                          </span>
                          <span
                            className={`hidden sm:inline-flex rounded-full border px-2 py-0.5 font-label text-label-sm ${getStatusBadgeClasses(
                              t.status
                            )}`}
                          >
                            {getStatusLabel(t.status)}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                              t.priority
                            )}`}
                          >
                            {getPriorityLabel(t.priority)}
                          </span>
                          <button
                            type="button"
                            title="Unlink from project"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onLinkTask(t.id, null);
                            }}
                            className="twh-btn-icon h-7 w-7 text-on-surface-variant hover:text-error"
                          >
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              link_off
                            </span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {activeTab === 'milestones' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
              {project.milestones.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No milestones added yet. Add checkpoints below to track major deliverables.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {project.milestones.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => void onToggleMilestone(m.id)}
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                            m.isCompleted
                              ? 'border-success bg-success text-on-success'
                              : 'border-outline bg-surface-container-low text-transparent hover:border-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-xs" aria-hidden="true">
                            check
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`font-title text-title-sm truncate ${
                              m.isCompleted
                                ? 'line-through text-on-surface-variant'
                                : 'text-on-surface'
                            }`}
                          >
                            {m.title}
                          </div>
                          {m.description && (
                            <p className="font-body text-body-sm text-on-surface-variant truncate">
                              {m.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {m.targetDate && (
                          <span className="font-mono text-mono-sm text-secondary">
                            {formatCompactDate(m.targetDate)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteMilestone(m.id)}
                          aria-label={`Delete milestone ${m.title}`}
                          className="twh-btn-icon h-7 w-7 text-on-surface-variant hover:text-error"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <form
                onSubmit={(e) => void handleAddMilestone(e)}
                className="flex flex-wrap items-center gap-gutter-sm border-t border-outline-variant pt-gutter-md"
              >
                <input
                  type="text"
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  placeholder="New milestone title..."
                  className="h-9 flex-1 min-w-[200px] rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <div className="w-44 shrink-0">
                  <DatePicker
                    value={newMilestoneDate}
                    onChange={setNewMilestoneDate}
                    placeholder="Target date"
                    ariaLabel="Milestone target date"
                  />
                </div>
                <button type="submit" className="twh-btn twh-btn-primary">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add
                  </span>
                  <span>Add Milestone</span>
                </button>
              </form>
            </section>
          )}

          {activeTab === 'resources' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-title text-title-md text-on-surface">
                  Project Files & Links
                </span>
                <button
                  type="button"
                  onClick={() => void handleAttachFile()}
                  className="twh-btn twh-btn-secondary"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    upload_file
                  </span>
                  <span>Attach Local File</span>
                </button>
              </div>

              {project.resources.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No files or external links attached yet.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {project.resources.map((res) => (
                    <li
                      key={res.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void window.twhDesk?.openResourcePath(res.pathOrUrl)
                        }
                        className="flex items-center gap-3 min-w-0 flex-1 text-left hover:text-secondary transition-colors"
                      >
                        <span
                          className="material-symbols-outlined text-lg text-secondary shrink-0"
                          aria-hidden="true"
                        >
                          {res.resourceType === 'url' ? 'link' : 'description'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-title text-title-sm text-on-surface truncate">
                            {res.title}
                          </div>
                          <div className="font-mono text-mono-sm text-on-surface-variant truncate">
                            {res.pathOrUrl}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteResource(res.id)}
                        aria-label={`Remove ${res.title}`}
                        className="twh-btn-icon h-7 w-7 text-on-surface-variant hover:text-error"
                      >
                        <span className="material-symbols-outlined text-sm" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form
                onSubmit={(e) => void handleAddUrl(e)}
                className="flex flex-wrap items-center gap-gutter-sm border-t border-outline-variant pt-gutter-md"
              >
                <input
                  type="text"
                  value={newResourceTitle}
                  onChange={(e) => setNewResourceTitle(e.target.value)}
                  placeholder="Link title (e.g. GitHub Repo)"
                  className="h-9 flex-1 min-w-[160px] rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <input
                  type="url"
                  value={newResourceUrl}
                  onChange={(e) => setNewResourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-9 flex-1 min-w-[200px] rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <button type="submit" className="twh-btn twh-btn-primary">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add_link
                  </span>
                  <span>Add Link</span>
                </button>
              </form>
            </section>
          )}
        </div>

        {/* Right 4-Col Properties */}
        <aside className="col-span-12 lg:col-span-4 flex flex-col gap-section">
          <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center gap-2 border-b border-outline-variant pb-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                tune
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Project Properties
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Status
                </span>
                <CustomDropdown
                  value={project.status}
                  options={PROJECT_STATUS_OPTIONS}
                  fullWidth
                  ariaLabel="Project status"
                  onChange={(status: ProjectStatus) =>
                    void onUpdateProject(project.id, { status })
                  }
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Priority
                </span>
                <CustomDropdown
                  value={project.priority}
                  options={PROJECT_PRIORITY_OPTIONS}
                  fullWidth
                  ariaLabel="Project priority"
                  onChange={(priority: ProjectPriority) =>
                    void onUpdateProject(project.id, { priority })
                  }
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Start Date
                </span>
                <DatePicker
                  value={project.startDate ?? ''}
                  onChange={(nextIso) =>
                    void onUpdateProject(project.id, {
                      startDate: nextIso || null,
                    })
                  }
                  ariaLabel="Project start date"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Target Date
                </span>
                <DatePicker
                  value={project.targetDate ?? ''}
                  onChange={(nextIso) =>
                    void onUpdateProject(project.id, {
                      targetDate: nextIso || null,
                    })
                  }
                  ariaLabel="Project target date"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm border-t border-outline-variant pt-gutter-md">
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Created
                </div>
                <div className="mt-0.5 font-mono text-mono-sm text-on-surface">
                  {formatShortTime(project.createdAt)}
                </div>
              </div>
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Updated
                </div>
                <div className="mt-0.5 font-mono text-mono-sm text-on-surface">
                  {formatShortTime(project.updatedAt)}
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <TaskCreateModal
        open={createTaskOpen}
        defaultStatus="todo"
        defaultProjectId={project.id}
        availableProjects={[project]}
        onClose={() => setCreateTaskOpen(false)}
        onCreate={onCreateTask}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Project"
        message={`Are you sure you want to delete "${project.name}"? Linked tasks will remain in My Tasks without a project link.`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void onDeleteProject(project.id);
        }}
      />
    </div>
  );
}
