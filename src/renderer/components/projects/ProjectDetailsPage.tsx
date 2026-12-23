import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CreateMilestoneInput,
  CreateProjectNoteInput,
  CreateResourceInput,
  ProjectNoteRecord,
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
  UpdateProjectInput,
  UpdateProjectNoteInput,
} from '../../../shared/projects';
import type { CreateTaskInput, TaskRecord } from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePicker } from '../common/DatePicker';
import { NoteMarkdownPreview } from '../notes/NoteMarkdownPreview';
import { TargetRemindersCard } from '../reminders/TargetRemindersCard';
import { TaskCreateModal } from '../tasks/TaskCreateModal';
import {
  computeSmartEditorKeyEdit,
  computeSmartUrlPaste,
} from '../../utils/markdown-editor-keys';
import {
  formatCompactDate,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusBadgeClasses,
  getStatusLabel,
  getTaskCode,
  isTaskOverdue,
} from '../tasks/task-utils';
import { ProjectCoverBanner } from './ProjectCoverBanner';
import { ProjectIconBadge } from './ProjectIconBadge';
import {
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  computeProjectProgress,
  getProjectCode,
  getProjectStatusBadgeClasses,
  getProjectStatusLabel,
} from './project-utils';

interface ProjectDetailsPageProps {
  project: ProjectRecord;
  allTasks: readonly TaskRecord[];
  onBack: () => void;
  onEditModal: () => void;
  onEditBanner: () => void;
  onUpdateProject: (id: string, input: UpdateProjectInput) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onOpenTask: (taskId: string) => void;
  onCreateTask: (input: CreateTaskInput) => Promise<TaskRecord | void>;
  onLinkTask: (taskId: string, projectId: string | null) => Promise<void>;
  onCompleteTask: (taskId: string) => Promise<void>;
  onReopenTask: (taskId: string) => Promise<void>;
  onToggleSubtask: (subtaskId: string) => Promise<void>;
  onAddMilestone: (input: CreateMilestoneInput) => Promise<void>;
  onToggleMilestone: (id: string) => Promise<void>;
  onDeleteMilestone: (id: string) => Promise<void>;
  onAddResource: (input: CreateResourceInput) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
  onAddNote: (input: CreateProjectNoteInput) => Promise<void>;
  onUpdateNote: (id: string, input: UpdateProjectNoteInput) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
}

type DetailTab = 'overview' | 'brief' | 'tasks' | 'milestones' | 'notes' | 'resources';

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
  onEditBanner,
  onUpdateProject,
  onDeleteProject,
  onOpenTask,
  onCreateTask,
  onLinkTask,
  onCompleteTask,
  onReopenTask,
  onToggleSubtask,
  onAddMilestone,
  onToggleMilestone,
  onDeleteMilestone,
  onAddResource,
  onDeleteResource,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: ProjectDetailsPageProps) {
  const { settings } = useAppSettings();
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [name, setName] = useState(project.name);

  // Brief tab Markdown editor state
  const [briefDraft, setBriefDraft] = useState(project.brief);
  const [briefMode, setBriefMode] = useState<'write' | 'split' | 'preview'>('split');
  const [briefSavedAt, setBriefSavedAt] = useState<string | null>(null);

  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(
    () => new Set()
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [newTag, setNewTag] = useState('');

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');

  const [newResourceTitle, setNewResourceTitle] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');

  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteEditTitle, setNoteEditTitle] = useState('');
  const [noteEditContent, setNoteEditContent] = useState('');

  useEffect(() => {
    setName(project.name);
    setBriefDraft(project.brief);
    setBriefSavedAt(null);
  }, [project.id, project.name, project.brief]);

  const linkedTasks = useMemo(
    () => allTasks.filter((t) => t.projectId === project.id),
    [allTasks, project.id]
  );

  const activeLinkedTasks = useMemo(
    () => linkedTasks.filter((t) => t.status !== 'completed'),
    [linkedTasks]
  );

  const nextMilestone = useMemo(
    () => project.milestones.find((m) => !m.isCompleted) ?? null,
    [project.milestones]
  );

  const unlinkedTaskOptions = useMemo<DropdownOption<string>[]>(
    () =>
      allTasks
        .filter((t) => t.projectId !== project.id)
        .map((t) => ({
          value: t.id,
          label: `${getTaskCode(t)} — ${t.title}`,
          icon:
            t.status === 'completed' ? 'check_circle' : 'radio_button_unchecked',
        })),
    [allTasks, project.id]
  );

  const progress = useMemo(
    () =>
      computeProjectProgress(
        project,
        allTasks,
        settings.projects.progressCalc
      ),
    [project, allTasks, settings.projects.progressCalc]
  );

  const toggleExpandTask = (taskId: string) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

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

  const saveBrief = async () => {
    const trimmed = briefDraft.trim();
    if (trimmed !== project.brief) {
      await onUpdateProject(project.id, { brief: trimmed });
    }
    setBriefSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  };

  const appendMarkdownSnippet = (snippet: string) => {
    setBriefDraft((prev) => (prev ? `${prev}\n${snippet}` : snippet));
  };

  const handleAddTag = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newTag.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (!project.tags.includes(cleaned)) {
      void onUpdateProject(project.id, { tags: [...project.tags, cleaned] });
    }
    setNewTag('');
  };

  const handleRemoveTag = (tag: string) => {
    void onUpdateProject(project.id, {
      tags: project.tags.filter((t) => t !== tag),
    });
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

  const handleCreateNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim()) return;
    await onAddNote({
      projectId: project.id,
      title: newNoteTitle.trim(),
      content: newNoteContent.trim(),
    });
    setNewNoteTitle('');
    setNewNoteContent('');
  };

  const startEditNote = (note: ProjectNoteRecord) => {
    setEditingNoteId(note.id);
    setNoteEditTitle(note.title);
    setNoteEditContent(note.content);
  };

  const saveEditNote = async (id: string) => {
    if (!noteEditTitle.trim()) return;
    await onUpdateNote(id, {
      title: noteEditTitle.trim(),
      content: noteEditContent.trim(),
    });
    setEditingNoteId(null);
  };

  const healthMeta =
    progress.health === 'completed'
      ? {
          label: 'Completed',
          cls: 'border-primary/40 bg-primary/15 text-tertiary',
        }
      : progress.health === 'at_risk'
      ? {
          label: `${progress.overdueTasks} Overdue`,
          cls: 'border-error/40 bg-error/15 text-error',
        }
      : progress.health === 'on_hold'
      ? {
          label: 'Paused',
          cls: 'border-warning/40 bg-warning/15 text-warning',
        }
      : {
          label: 'On Track',
          cls: 'border-success/40 bg-success/15 text-success',
        };

  const renderTaskRow = (t: TaskRecord) => {
    const isDone = t.status === 'completed';
    const overdue = isTaskOverdue(t);
    const doneSubs = t.subtasks.filter((s) => s.isCompleted).length;
    const hasSubs = t.subtasks.length > 0;
    const isExpanded = expandedTaskIds.has(t.id);

    return (
      <li key={t.id} className="flex flex-col">
        <div
          onClick={() => onOpenTask(t.id)}
          className="flex items-center justify-between gap-3 px-gutter-xl py-3 cursor-pointer hover:bg-surface-container-high/50 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {hasSubs ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpandTask(t.id);
                }}
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} subtasks`}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {isExpanded ? 'expand_more' : 'chevron_right'}
                </span>
              </button>
            ) : (
              <span className="w-5 shrink-0" />
            )}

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
                isDone ? 'line-through text-on-surface-variant' : 'text-on-surface'
              }`}
            >
              {t.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasSubs && (
              <span className="hidden md:inline-flex items-center gap-1 rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-[11px] text-on-surface-variant tabular-nums">
                <span className="material-symbols-outlined text-xs text-tertiary" aria-hidden="true">
                  checklist
                </span>
                {doneSubs}/{t.subtasks.length}
              </span>
            )}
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
        </div>

        {hasSubs && isExpanded && (
          <ul className="bg-surface-container-low/60 border-t border-outline-variant/60 pl-14 pr-gutter-xl py-2 flex flex-col gap-1.5">
            {t.subtasks.map((sub) => (
              <li
                key={sub.id}
                className="flex items-center justify-between gap-2 text-body-sm"
              >
                <button
                  type="button"
                  onClick={() => void onToggleSubtask(sub.id)}
                  className="flex items-center gap-2 min-w-0 text-left group"
                >
                  <span
                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      sub.isCompleted
                        ? 'border-success bg-success text-on-success'
                        : 'border-outline bg-surface-container text-transparent group-hover:border-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                      check
                    </span>
                  </span>
                  <span
                    className={`truncate ${
                      sub.isCompleted
                        ? 'line-through text-on-surface-variant'
                        : 'text-on-surface'
                    }`}
                  >
                    {sub.title}
                  </span>
                </button>
                {sub.dueDate && (
                  <span className="font-mono text-[11px] text-on-surface-variant shrink-0">
                    {formatCompactDate(sub.dueDate)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </li>
    );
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

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${healthMeta.cls}`}
          >
            {healthMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() =>
              void onUpdateProject(project.id, { isPinned: !project.isPinned })
            }
            title={project.isPinned ? 'Unpin project' : 'Pin project'}
            className={`twh-btn ${
              project.isPinned
                ? 'twh-btn-primary'
                : 'twh-btn-secondary'
            }`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              push_pin
            </span>
            <span>{project.isPinned ? 'Pinned' : 'Pin'}</span>
          </button>

          <button
            type="button"
            onClick={onEditModal}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              tune
            </span>
            <span>Edit Project</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (
                project.status !== 'completed' &&
                settings.projects.completionConfirm
              ) {
                setConfirmCompleteOpen(true);
                return;
              }
              void onUpdateProject(project.id, {
                status: project.status === 'completed' ? 'active' : 'completed',
              });
            }}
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
              {project.status === 'completed' ? 'Reopen' : 'Complete'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!settings.general.confirmDelete) {
                void onDeleteProject(project.id);
                return;
              }
              setConfirmDeleteOpen(true);
            }}
            className="twh-btn twh-btn-danger"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              delete
            </span>
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Hero Cover Banner with Top-Right Edit Banner Button */}
      <section className="rounded-xl border border-outline-variant bg-surface-container overflow-hidden">
        {settings.projects.coverVisibility && (
          <div className="relative">
            <ProjectCoverBanner
              coverImage={project.coverImage}
              coverSettings={project.coverSettings}
              className="h-36"
            />
            <button
              type="button"
              onClick={onEditBanner}
              title="Edit banner image, URL, crop & overlay"
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/55 px-2.5 py-1 font-label text-label-sm text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                edit
              </span>
              <span>Edit Banner</span>
            </button>
          </div>
        )}

        <div
          className={`px-gutter-xl pb-gutter-xl ${
            settings.projects.coverVisibility ? '-mt-8' : 'pt-4'
          } relative flex flex-col gap-gutter-md`}
        >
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
                  {progress.completedSubtasks}/{progress.totalSubtasks} subtasks ·{' '}
                  {progress.completedMilestones}/{progress.totalMilestones} ms
                </div>
              </div>
            </div>
          </div>

          {/* Clean Read-Only Short Summary */}
          {project.description && (
            <p className="font-body text-body-sm text-on-surface/90 leading-relaxed">
              {project.description}
            </p>
          )}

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
          <div className="flex flex-wrap items-center gap-1 border-b border-outline-variant pb-2">
            {(
              [
                { id: 'overview', label: 'Overview', icon: 'dashboard' },
                { id: 'brief', label: 'Brief', icon: 'menu_book' },
                { id: 'tasks', label: `Tasks (${linkedTasks.length})`, icon: 'checklist' },
                {
                  id: 'milestones',
                  label: `Milestones (${project.milestones.length})`,
                  icon: 'flag',
                },
                {
                  id: 'notes',
                  label: `Notes (${project.notes.length})`,
                  icon: 'description',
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

          {activeTab === 'overview' && (
            <div className="flex flex-col gap-gutter-md">
              {/* 1. Read-Only Project Brief Digest */}
              <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-lg text-secondary"
                      aria-hidden="true"
                    >
                      menu_book
                    </span>
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Project Brief & Details
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('brief')}
                    className="font-label text-label-sm text-secondary hover:underline"
                  >
                    Open Brief →
                  </button>
                </div>

                {project.brief ? (
                  <NoteMarkdownPreview content={project.brief} />
                ) : (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No project brief written yet. Open the <strong>Brief</strong> tab to write documentation in Markdown.
                  </p>
                )}
              </section>

              {/* 2. Snapshot Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                  <div className="font-label text-label-sm text-on-surface-variant">
                    Tasks
                  </div>
                  <div className="mt-1 font-mono text-title-lg text-on-surface tabular-nums">
                    {progress.completedTasks}/{progress.totalTasks}
                  </div>
                </div>
                <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                  <div className="font-label text-label-sm text-on-surface-variant">
                    Subtasks
                  </div>
                  <div className="mt-1 font-mono text-title-lg text-secondary tabular-nums">
                    {progress.completedSubtasks}/{progress.totalSubtasks}
                  </div>
                </div>
                <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                  <div className="font-label text-label-sm text-on-surface-variant">
                    Milestones
                  </div>
                  <div className="mt-1 font-mono text-title-lg text-tertiary tabular-nums">
                    {progress.completedMilestones}/{progress.totalMilestones}
                  </div>
                </div>
                <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                  <div className="font-label text-label-sm text-on-surface-variant">
                    Notes & Files
                  </div>
                  <div className="mt-1 font-mono text-title-lg text-on-surface tabular-nums">
                    {project.notes.length} · {project.resources.length}
                  </div>
                </div>
              </div>

              {/* 3. Active Tasks Preview (with expandable subtasks) */}
              <section className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden">
                <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-gutter-xl py-2.5">
                  <span className="font-title text-title-md text-on-surface">
                    Active Tasks Preview
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateTaskOpen(true)}
                      className="twh-btn twh-btn-primary h-7 px-2.5 text-xs"
                    >
                      + Task
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tasks')}
                      className="twh-btn twh-btn-ghost h-7 px-2 text-xs text-secondary"
                    >
                      View all →
                    </button>
                  </div>
                </div>
                {activeLinkedTasks.length === 0 ? (
                  <p className="p-gutter-xl font-body text-body-sm text-on-surface-variant">
                    All linked tasks are completed or none added yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-outline-variant">
                    {activeLinkedTasks.slice(0, 5).map(renderTaskRow)}
                  </ul>
                )}
              </section>

              {/* 4. Next Milestone + Recent Notes + Resources Preview Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-sm text-on-surface">
                      Next Milestone
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('milestones')}
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      Manage →
                    </button>
                  </div>
                  {nextMilestone ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low p-2.5">
                      <button
                        type="button"
                        onClick={() => void onToggleMilestone(nextMilestone.id)}
                        className="flex items-center gap-2.5 min-w-0 text-left"
                      >
                        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-outline hover:border-primary" />
                        <span className="font-body text-body-sm text-on-surface truncate">
                          {nextMilestone.title}
                        </span>
                      </button>
                      {nextMilestone.targetDate && (
                        <span className="font-mono text-[11px] text-secondary shrink-0">
                          {formatCompactDate(nextMilestone.targetDate)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No pending milestones.
                    </p>
                  )}
                </section>

                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-lg flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-sm text-on-surface">
                      Pinned & Recent Notes
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notes')}
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      All Notes →
                    </button>
                  </div>
                  {project.notes.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No notes yet. Add notes in the Notes tab.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {project.notes.slice(0, 2).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => setActiveTab('notes')}
                          className="rounded-md border border-outline-variant bg-surface-container-low p-2 cursor-pointer hover:border-primary/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-title text-label-md text-on-surface truncate">
                              {n.title}
                            </span>
                            {n.isPinned && (
                              <span className="material-symbols-outlined text-xs text-secondary">
                                push_pin
                              </span>
                            )}
                          </div>
                          {n.content && (
                            <p className="mt-0.5 font-body text-body-sm text-on-surface-variant line-clamp-1">
                              {n.content}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === 'brief' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => appendMarkdownSnippet('# Heading')}
                    className="twh-btn twh-btn-secondary h-7 px-2 font-mono text-xs"
                  >
                    H1
                  </button>
                  <button
                    type="button"
                    onClick={() => appendMarkdownSnippet('## Section')}
                    className="twh-btn twh-btn-secondary h-7 px-2 font-mono text-xs"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => appendMarkdownSnippet('- Bullet item')}
                    className="twh-btn twh-btn-secondary h-7 px-2 font-mono text-xs"
                  >
                    List
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex h-8 items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
                    {(
                      [
                        { id: 'write', label: 'Write' },
                        { id: 'split', label: 'Split' },
                        { id: 'preview', label: 'Preview' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setBriefMode(m.id)}
                        className={`h-6 rounded-md px-2.5 font-label text-label-sm transition-colors ${
                          briefMode === m.id
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {briefSavedAt && (
                    <span className="font-mono text-[11px] text-success">
                      Saved {briefSavedAt}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void saveBrief()}
                    className="twh-btn twh-btn-primary h-8 px-3"
                  >
                    Save Brief
                  </button>
                </div>
              </div>

              <div
                className={`grid gap-gutter-md ${
                  briefMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {briefMode !== 'preview' && (
                  <textarea
                    rows={14}
                    value={briefDraft}
                    onChange={(e) => setBriefDraft(e.target.value)}
                    onPaste={(e) => {
                      const el = e.currentTarget;
                      const pasted = e.clipboardData?.getData('text') ?? '';
                      const smart = computeSmartUrlPaste(
                        briefDraft,
                        el.selectionStart,
                        el.selectionEnd,
                        pasted
                      );
                      if (!smart) return;
                      e.preventDefault();
                      setBriefDraft(smart.nextValue);
                      window.setTimeout(() => {
                        el.focus();
                        el.setSelectionRange(
                          smart.nextSelectionStart,
                          smart.nextSelectionEnd
                        );
                      }, 0);
                    }}
                    onKeyDown={(e) => {
                      const el = e.currentTarget;
                      const smart = computeSmartEditorKeyEdit(
                        briefDraft,
                        el.selectionStart,
                        el.selectionEnd,
                        e.key,
                        {
                          ctrlKey: e.ctrlKey,
                          metaKey: e.metaKey,
                          altKey: e.altKey,
                        }
                      );
                      if (smart) {
                        e.preventDefault();
                        setBriefDraft(smart.nextValue);
                        window.setTimeout(() => {
                          el.focus();
                          el.setSelectionRange(
                            smart.nextSelectionStart,
                            smart.nextSelectionEnd
                          );
                        }, 0);
                      }
                    }}
                    placeholder="# Project Brief&#10;&#10;## Objectives&#10;- Write detailed specs, architecture notes, and checklists in Markdown..."
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-low p-3 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                  />
                )}

                {briefMode !== 'write' && (
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 min-h-[260px]">
                    {briefDraft.trim() ? (
                      <NoteMarkdownPreview content={briefDraft} />
                    ) : (
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Live Markdown preview appears here as you write.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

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
                  {linkedTasks.map(renderTaskRow)}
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

          {activeTab === 'notes' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
              <form
                onSubmit={(e) => void handleCreateNote(e)}
                className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2"
              >
                <input
                  type="text"
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="New project note title..."
                  className="h-9 rounded-lg border border-outline-variant bg-surface-container px-3 font-title text-title-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Write specs, meeting notes, commands, or ideas..."
                  className="rounded-lg border border-outline-variant bg-surface-container px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <div className="flex justify-end">
                  <button type="submit" className="twh-btn twh-btn-primary">
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      note_add
                    </span>
                    <span>Add Project Note</span>
                  </button>
                </div>
              </form>

              {project.notes.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  No notes added to this project yet.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {project.notes.map((note) => {
                    const isEditing = editingNoteId === note.id;
                    return (
                      <article
                        key={note.id}
                        className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2"
                      >
                        {isEditing ? (
                          <>
                            <input
                              type="text"
                              value={noteEditTitle}
                              onChange={(e) => setNoteEditTitle(e.target.value)}
                              className="h-8 rounded border border-outline bg-surface-container px-2.5 font-title text-title-sm text-on-surface focus:border-primary focus:outline-none"
                            />
                            <textarea
                              rows={3}
                              value={noteEditContent}
                              onChange={(e) => setNoteEditContent(e.target.value)}
                              className="rounded border border-outline bg-surface-container px-2.5 py-1.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                className="twh-btn twh-btn-secondary h-7 px-2.5 text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void saveEditNote(note.id)}
                                className="twh-btn twh-btn-primary h-7 px-2.5 text-xs"
                              >
                                Save Note
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-title text-title-md text-on-surface">
                                {note.title}
                              </h3>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateNote(note.id, {
                                      isPinned: !note.isPinned,
                                    })
                                  }
                                  title={note.isPinned ? 'Unpin note' : 'Pin note'}
                                  className={`twh-btn-icon h-7 w-7 ${
                                    note.isPinned ? 'text-secondary' : ''
                                  }`}
                                >
                                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                    push_pin
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditNote(note)}
                                  title="Edit note"
                                  className="twh-btn-icon h-7 w-7"
                                >
                                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                    edit
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteNote(note.id)}
                                  title="Delete note"
                                  className="twh-btn-icon h-7 w-7 hover:text-error"
                                >
                                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                    delete
                                  </span>
                                </button>
                              </div>
                            </div>
                            {note.content && (
                              <p className="whitespace-pre-wrap font-body text-body-sm text-on-surface/90">
                                {note.content}
                              </p>
                            )}
                            <span className="font-mono text-[11px] text-on-surface-variant">
                              Updated {formatShortTime(note.updatedAt)}
                            </span>
                          </>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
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

        {/* Right 4-Col Properties & Tags */}
        <aside className="col-span-12 lg:col-span-4 flex flex-col gap-section">
          <TargetRemindersCard
            targetType="project"
            targetId={project.id}
            targetTitle={project.name}
            compact
          />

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

            {/* Interactive Tags */}
            <div className="flex flex-col gap-1.5 border-t border-outline-variant pt-gutter-md">
              <span className="font-label text-label-sm text-on-surface-variant">
                Tags
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {project.tags.length === 0 ? (
                  <span className="font-body text-body-sm text-on-surface-variant">
                    No tags yet
                  </span>
                ) : (
                  project.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 font-mono text-mono-sm text-secondary"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-on-surface-variant hover:text-error"
                      >
                        <span className="material-symbols-outlined text-xs" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </span>
                  ))
                )}
              </div>
              <form onSubmit={handleAddTag} className="mt-1 flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Add #tag..."
                  className="h-8 flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <button type="submit" className="twh-btn twh-btn-secondary h-8 px-2.5">
                  Add
                </button>
              </form>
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
        open={confirmCompleteOpen}
        title="Complete Project"
        message={`Mark "${project.name}" as Completed?`}
        onCancel={() => setConfirmCompleteOpen(false)}
        onConfirm={() => {
          setConfirmCompleteOpen(false);
          void onUpdateProject(project.id, { status: 'completed' });
        }}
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
