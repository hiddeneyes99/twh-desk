import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NoteRecord } from '../../../shared/notes';
import type {
  EntityLinkRecord,
  MilestoneRecord,
  ProjectProgressMode,
  ProjectRecord,
  ProjectStatus,
  UpdateMilestoneInput,
  UpdateProjectInput,
} from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import type { AppRouteTarget } from '../../../shared/workspace';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePickerPopover } from '../common/DatePickerPopover';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import type { ToastItem } from '../common/ToastStack';
import {
  formatProjectDate,
  getProjectPriorityMeta,
  getProjectStatusMeta,
  ProjectCoverBanner,
  ProjectIconAvatar,
} from './IconCoverPicker';

interface ProjectDetailsPageProps {
  project: ProjectRecord;
  onBack: () => void;
  onRefreshProject: (projectId: string) => Promise<void>;
  onEditProject: (project: ProjectRecord) => void;
  onUpdateProject: (id: string, input: UpdateProjectInput) => Promise<ProjectRecord | void>;
  onDeleteProject: (id: string) => Promise<boolean>;
  onUploadAsset: (
    projectId: string,
    kind: 'icon' | 'cover'
  ) => Promise<ProjectRecord | null>;
  onNavigate?: (target: AppRouteTarget) => void;
  onNotify?: (toast: Omit<ToastItem, 'id'>) => void;
}

type DetailsTab = 'overview' | 'tasks' | 'milestones' | 'notes' | 'resources';

const PROGRESS_MODE_OPTIONS: readonly DropdownOption<ProjectProgressMode>[] = [
  { value: 'tasks', label: 'Auto (Tasks)', icon: 'check_circle' },
  { value: 'milestones', label: 'Auto (Milestones)', icon: 'flag' },
  { value: 'manual', label: 'Manual', icon: 'tune' },
];

const STATUS_OPTIONS: readonly DropdownOption<ProjectStatus>[] = [
  { value: 'planned', label: 'Planned', dotColor: '#929BB0' },
  { value: 'active', label: 'Active', dotColor: '#36C5F0' },
  { value: 'on_hold', label: 'On Hold', dotColor: '#FBBF24' },
  { value: 'completed', label: 'Completed', dotColor: '#34D399' },
  { value: 'archived', label: 'Archived', dotColor: '#64748B' },
];

export function ProjectDetailsPage({
  project,
  onBack,
  onRefreshProject,
  onEditProject,
  onUpdateProject,
  onDeleteProject,
  onUploadAsset,
  onNavigate,
  onNotify,
}: ProjectDetailsPageProps) {
  const [activeTab, setActiveTab] = useState<DetailsTab>('overview');
  const [loadingRelated, setLoadingRelated] = useState(true);
  const [relatedError, setRelatedError] = useState<string | null>(null);
  const [allTasks, setAllTasks] = useState<TaskRecord[]>([]);
  const [allNotes, setAllNotes] = useState<NoteRecord[]>([]);
  const [links, setLinks] = useState<EntityLinkRecord[]>([]);

  // Quick Task Add
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskMilestoneId, setNewTaskMilestoneId] = useState<string>('none');
  const [addingTask, setAddingTask] = useState(false);

  // Milestone Add & Edit
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState<string | null>(null);
  const [addingMilestone, setAddingMilestone] = useState(false);
  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editingMilestoneTitle, setEditingMilestoneTitle] = useState('');
  const [editingMilestoneDate, setEditingMilestoneDate] = useState<string | null>(null);

  // Notes Linking
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [attachNoteId, setAttachNoteId] = useState<string>('');

  // Confirm Dialogs
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const [milestoneToDelete, setMilestoneToDelete] = useState<MilestoneRecord | null>(
    null
  );
  const [busyDelete, setBusyDelete] = useState(false);

  const notify = useCallback(
    (message: string, variant: ToastItem['variant'] = 'info') => {
      onNotify?.({ message, variant });
    },
    [onNotify]
  );

  const loadRelated = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setRelatedError('Workspace IPC bridge is unavailable.');
      setLoadingRelated(false);
      return;
    }

    setRelatedError(null);
    try {
      const [tasksRes, notesRes, linksRes] = await Promise.allSettled([
        api.listTasks(),
        api.listNotes(),
        api.listLinksFor('project', project.id),
      ]);

      if (tasksRes.status === 'fulfilled') {
        setAllTasks(tasksRes.value);
      }
      if (notesRes.status === 'fulfilled') {
        setAllNotes(notesRes.value);
      }
      if (linksRes.status === 'fulfilled') {
        setLinks(linksRes.value);
      }

      if (
        tasksRes.status === 'rejected' &&
        linksRes.status === 'rejected'
      ) {
        setRelatedError('Failed to load project relationships from SQLite.');
      }
    } catch (err) {
      setRelatedError(
        err instanceof Error ? err.message : 'Failed to load related items.'
      );
    } finally {
      setLoadingRelated(false);
    }
  }, [project.id]);

  useEffect(() => {
    setLoadingRelated(true);
    void loadRelated();
  }, [loadRelated]);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    return api.onEntityChanged((event) => {
      if (
        event.domain === 'projects' ||
        event.domain === 'milestones' ||
        event.domain === 'tasks' ||
        event.domain === 'notes' ||
        event.domain === 'files' ||
        event.domain === 'links'
      ) {
        void loadRelated();
        void onRefreshProject(project.id);
      }
    });
  }, [loadRelated, onRefreshProject, project.id]);

  const linkedTaskIdsViaEntityLinks = useMemo(() => {
    const ids = new Set<string>();
    for (const link of links) {
      if (link.sourceType === 'project' && link.targetType === 'task') {
        ids.add(link.targetId);
      } else if (link.targetType === 'project' && link.sourceType === 'task') {
        ids.add(link.sourceId);
      }
    }
    return ids;
  }, [links]);

  const projectTasks = useMemo(
    () =>
      allTasks.filter(
        (t) =>
          t.projectId === project.id || linkedTaskIdsViaEntityLinks.has(t.id)
      ),
    [allTasks, linkedTaskIdsViaEntityLinks, project.id]
  );

  const noteLinks = useMemo(
    () =>
      links.filter(
        (l) =>
          (l.sourceType === 'project' && l.targetType === 'note') ||
          (l.targetType === 'project' && l.sourceType === 'note')
      ),
    [links]
  );

  const linkedNotes = useMemo(() => {
    const byId = new Map(allNotes.map((n) => [n.id, n]));
    const items: { linkId: string; noteId: string; title: string; updatedAt?: string; snippet?: string }[] = [];
    const seen = new Set<string>();

    for (const l of noteLinks) {
      const noteId = l.targetType === 'note' ? l.targetId : l.sourceId;
      if (seen.has(noteId)) continue;
      seen.add(noteId);
      const note = byId.get(noteId);
      items.push({
        linkId: l.id,
        noteId,
        title: note?.title ?? l.targetTitle ?? l.sourceTitle ?? 'Untitled Note',
        updatedAt: note?.updatedAt,
        snippet: note?.contentMarkdown.slice(0, 140),
      });
    }
    return items;
  }, [allNotes, noteLinks]);

  const unlinkedNotes = useMemo(() => {
    const linkedIds = new Set(linkedNotes.map((n) => n.noteId));
    return allNotes.filter((n) => !linkedIds.has(n.id));
  }, [allNotes, linkedNotes]);

  const fileLinks = useMemo(
    () =>
      links.filter(
        (l) =>
          (l.sourceType === 'project' && l.targetType === 'file') ||
          (l.targetType === 'project' && l.sourceType === 'file')
      ),
    [links]
  );

  const otherLinks = useMemo(
    () =>
      links.filter(
        (l) =>
          l.sourceType !== 'task' &&
          l.targetType !== 'task' &&
          l.sourceType !== 'note' &&
          l.targetType !== 'note' &&
          l.sourceType !== 'file' &&
          l.targetType !== 'file'
      ),
    [links]
  );

  const statusMeta = getProjectStatusMeta(project.status);
  const priorityMeta = getProjectPriorityMeta(project.priority);

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = newTaskTitle.trim();
    if (!api || !trimmed) return;
    setAddingTask(true);
    try {
      const created = await api.createTask({
        title: trimmed,
        projectId: project.id,
        milestoneId: newTaskMilestoneId === 'none' ? null : newTaskMilestoneId,
        priority: project.priority,
      });
      setAllTasks((prev) => [created, ...prev]);
      setNewTaskTitle('');
      await onRefreshProject(project.id);
      notify(`Added task "${created.title}" to project.`, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to create linked task.',
        'error'
      );
    } finally {
      setAddingTask(false);
    }
  };

  const handleToggleTaskComplete = async (task: TaskRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      if (task.status === 'completed') {
        const reopened = await api.reopenTask(task.id);
        setAllTasks((prev) => prev.map((t) => (t.id === task.id ? reopened : t)));
      } else {
        const res = await api.completeTask(task.id);
        setAllTasks((prev) => {
          const next = prev.map((t) =>
            t.id === task.id ? res.completedTask : t
          );
          return res.nextOccurrence ? [res.nextOccurrence, ...next] : next;
        });
      }
      await onRefreshProject(project.id);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to update task.',
        'error'
      );
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = newMilestoneTitle.trim();
    if (!api || !trimmed) return;
    setAddingMilestone(true);
    try {
      await api.createMilestone({
        projectId: project.id,
        title: trimmed,
        targetDate: newMilestoneDate,
      });
      setNewMilestoneTitle('');
      setNewMilestoneDate(null);
      await onRefreshProject(project.id);
      notify('Milestone added.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to create milestone.',
        'error'
      );
    } finally {
      setAddingMilestone(false);
    }
  };

  const handleToggleMilestone = async (milestone: MilestoneRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    const nextStatus = milestone.status === 'completed' ? 'open' : 'completed';
    try {
      await api.updateMilestone(milestone.id, { status: nextStatus });
      await onRefreshProject(project.id);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to update milestone.',
        'error'
      );
    }
  };

  const handleSaveMilestoneEdit = async (id: string) => {
    const api = window.twhDesk;
    const trimmed = editingMilestoneTitle.trim();
    if (!api || !trimmed) return;
    const patch: UpdateMilestoneInput = {
      title: trimmed,
      targetDate: editingMilestoneDate,
    };
    try {
      await api.updateMilestone(id, patch);
      setEditingMilestoneId(null);
      await onRefreshProject(project.id);
      notify('Milestone updated.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to save milestone.',
        'error'
      );
    }
  };

  const handleConfirmDeleteMilestone = async () => {
    const api = window.twhDesk;
    if (!api || !milestoneToDelete) return;
    setBusyDelete(true);
    try {
      await api.deleteMilestone(milestoneToDelete.id);
      setMilestoneToDelete(null);
      await Promise.all([onRefreshProject(project.id), loadRelated()]);
      notify('Milestone deleted.', 'info');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to delete milestone.',
        'error'
      );
    } finally {
      setBusyDelete(false);
    }
  };

  const handleCreateLinkedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const trimmed = newNoteTitle.trim();
    if (!api || !trimmed) return;
    setAddingNote(true);
    try {
      const createdNote = await api.createNote({
        title: trimmed,
        linkedProjectIds: [project.id],
      });
      await api.createLink({
        sourceType: 'project',
        sourceId: project.id,
        targetType: 'note',
        targetId: createdNote.id,
        linkRole: 'related',
      });
      setNewNoteTitle('');
      await Promise.all([loadRelated(), onRefreshProject(project.id)]);
      notify(`Created linked note "${createdNote.title}".`, 'success');
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Notes backend is not yet available or failed to create note.',
        'error'
      );
    } finally {
      setAddingNote(false);
    }
  };

  const handleAttachExistingNote = async (noteId: string) => {
    const api = window.twhDesk;
    if (!api || !noteId) return;
    try {
      await api.createLink({
        sourceType: 'project',
        sourceId: project.id,
        targetType: 'note',
        targetId: noteId,
        linkRole: 'related',
      });
      setAttachNoteId('');
      await Promise.all([loadRelated(), onRefreshProject(project.id)]);
      notify('Note linked to project.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to link note.',
        'error'
      );
    }
  };

  const handleUploadResourceFile = async () => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const res = await api.uploadWorkspaceFiles(null, {
        entityType: 'project',
        entityId: project.id,
        linkRole: 'attachment',
      });
      if (!res.cancelled && res.files.length > 0) {
        await Promise.all([loadRelated(), onRefreshProject(project.id)]);
        notify(
          `Attached ${res.files.length} file${res.files.length > 1 ? 's' : ''} to project.`,
          'success'
        );
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'File upload service is not yet available.',
        'error'
      );
    }
  };

  const handleRemoveLink = async (linkId: string) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      await api.deleteLink(linkId);
      await Promise.all([loadRelated(), onRefreshProject(project.id)]);
      notify('Link removed.', 'info');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Failed to remove link.',
        'error'
      );
    }
  };

  const handleDeleteProjectConfirm = async () => {
    setBusyDelete(true);
    try {
      const ok = await onDeleteProject(project.id);
      if (ok) {
        setConfirmDeleteProject(false);
        onBack();
      }
    } finally {
      setBusyDelete(false);
    }
  };

  const milestoneOptions: DropdownOption<string>[] = [
    { value: 'none', label: 'No Milestone' },
    ...project.milestones.map((m) => ({
      value: m.id,
      label: m.title,
      dotColor: m.status === 'completed' ? '#34D399' : '#36C5F0',
    })),
  ];

  const noteAttachOptions: DropdownOption<string>[] = [
    { value: '', label: 'Attach existing note...' },
    ...unlinkedNotes.map((n) => ({
      value: n.id,
      label: n.title || 'Untitled Note',
      icon: 'description',
    })),
  ];

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Top Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="twh-btn twh-btn-secondary"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          Back to Projects
        </button>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            onClick={() =>
              onNavigate?.({
                route: 'explorer',
                explorerLocation: `project:${project.id}`,
              })
            }
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
              folder_open
            </span>
            Open in File Explorer
          </button>

          <button
            type="button"
            onClick={() => onEditProject(project)}
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              edit
            </span>
            Edit Project
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteProject(true)}
            className="twh-btn twh-btn-danger"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              delete
            </span>
            Delete
          </button>
        </div>
      </div>

      {/* Hero Card with Cover, Avatar, Metadata & Auto-Progress */}
      <section className="rounded-lg border border-outline-variant bg-surface-container overflow-hidden shadow-sm">
        <ProjectCoverBanner coverImagePath={project.coverImagePath} heightClass="h-32">
          <div className="absolute bottom-3 right-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onUploadAsset(project.id, 'cover')}
              className="twh-btn twh-btn-secondary h-8 px-2.5 text-label-sm backdrop-blur-sm"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                photo_camera
              </span>
              Change Cover
            </button>
          </div>
        </ProjectCoverBanner>

        <div className="p-gutter-xl flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0 flex-1">
              <div className="-mt-12 relative z-10 flex flex-col items-center gap-1">
                <ProjectIconAvatar
                  iconType={project.iconType}
                  iconValue={project.iconValue}
                  size="lg"
                />
                <button
                  type="button"
                  onClick={() => void onUploadAsset(project.id, 'icon')}
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Change icon
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-headline text-headline-lg text-on-surface truncate">
                    {project.name}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-label text-label-sm ${statusMeta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                    {statusMeta.label}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${priorityMeta.badgeClass}`}
                  >
                    {priorityMeta.label} Priority
                  </span>
                </div>

                {project.description ? (
                  <p className="mt-1.5 font-body text-body-md text-on-surface-variant max-w-3xl">
                    {project.description}
                  </p>
                ) : (
                  <p className="mt-1.5 font-body text-body-sm text-on-surface-variant italic">
                    No project description added yet.
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  <span>Start: {formatProjectDate(project.startDate)}</span>
                  <span>Target: {formatProjectDate(project.targetDate)}</span>
                  {project.archivedAt && (
                    <span>Archived: {formatProjectDate(project.archivedAt)}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <CustomDropdown
                value={project.status}
                options={STATUS_OPTIONS}
                onChange={(nextStatus) =>
                  void onUpdateProject(project.id, { status: nextStatus })
                }
                prefixLabel="Status:"
                ariaLabel="Change project status"
              />
              <CustomDropdown
                value={project.progressMode}
                options={PROGRESS_MODE_OPTIONS}
                onChange={(nextMode) =>
                  void onUpdateProject(project.id, { progressMode: nextMode })
                }
                prefixLabel="Progress:"
                ariaLabel="Change progress mode"
              />
            </div>
          </div>

          {/* Progress Bar + Live Counts */}
          <div className="rounded-md border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-headline text-title-lg text-on-surface">
                  Project Progress
                </span>
                <span className="font-mono text-mono-sm text-tertiary tabular-nums">
                  {project.progressPercent}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                <span>
                  Tasks: <strong className="text-on-surface">{project.completedTasks}/{project.totalTasks}</strong>
                </span>
                <span>
                  Milestones: <strong className="text-on-surface">{project.completedMilestones}/{project.totalMilestones}</strong>
                </span>
                <span>
                  Notes: <strong className="text-on-surface">{project.linkedNotesCount}</strong>
                </span>
                <span>
                  Files: <strong className="text-on-surface">{project.linkedFilesCount}</strong>
                </span>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-surface-container overflow-hidden border border-outline-variant">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  project.progressPercent >= 100
                    ? 'bg-success'
                    : 'bg-gradient-to-r from-primary to-tertiary'
                }`}
                style={{ width: `${project.progressPercent}%` }}
              />
            </div>

            {project.progressMode === 'manual' && (
              <div className="flex items-center gap-3 pt-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Manual Override:
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={project.manualProgress}
                  onChange={(e) =>
                    void onUpdateProject(project.id, {
                      manualProgress: Number(e.target.value),
                    })
                  }
                  className="flex-1 max-w-sm accent-primary cursor-pointer"
                />
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {project.manualProgress}%
                </span>
              </div>
            )}
          </div>

          {/* Workspace Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-outline-variant pt-4">
            {(
              [
                { id: 'overview', label: 'Overview', icon: 'dashboard' },
                {
                  id: 'tasks',
                  label: `Tasks (${projectTasks.length})`,
                  icon: 'check_circle',
                },
                {
                  id: 'milestones',
                  label: `Milestones (${project.milestones.length})`,
                  icon: 'flag',
                },
                {
                  id: 'notes',
                  label: `Notes (${linkedNotes.length})`,
                  icon: 'description',
                },
                {
                  id: 'resources',
                  label: `Resources & Files (${fileLinks.length + otherLinks.length})`,
                  icon: 'attach_file',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-label text-label-sm transition-colors ${
                  activeTab === tab.id
                    ? 'border-primary bg-primary-container text-on-primary-container'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {relatedError && <ErrorBanner message={relatedError} onRetry={() => void loadRelated()} />}

      {loadingRelated ? (
        <LoadingSkeleton rows={4} label="Loading project workspace..." />
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-12 gap-gutter-lg items-start">
              {/* Left 7 cols: Tasks & Milestones Summary */}
              <div className="col-span-12 lg:col-span-7 flex flex-col gap-gutter-lg">
                {/* Quick Task Add + Active Tasks */}
                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Linked Tasks
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tasks')}
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      View all ({projectTasks.length})
                    </button>
                  </div>

                  <form onSubmit={handleQuickAddTask} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Quick add task to this project..."
                      className="flex-1 rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={addingTask || !newTaskTitle.trim()}
                      className="twh-btn twh-btn-primary h-8 px-3"
                    >
                      {addingTask ? 'Adding...' : 'Add'}
                    </button>
                  </form>

                  {projectTasks.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant py-3">
                      No tasks linked to this project yet. Add one above to track progress automatically.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant">
                      {projectTasks.slice(0, 6).map((task) => {
                        const done = task.status === 'completed';
                        return (
                          <li
                            key={task.id}
                            className="py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleTaskComplete(task)}
                                aria-label={
                                  done
                                    ? `Reopen ${task.title}`
                                    : `Complete ${task.title}`
                                }
                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  done
                                    ? 'border-success bg-success/20 text-success'
                                    : 'border-outline bg-surface-container-low text-transparent hover:border-success hover:text-success'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                  check
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate?.({ route: 'tasks', taskId: task.id })
                                }
                                className={`text-left font-body text-body-md truncate hover:text-secondary ${
                                  done
                                    ? 'text-on-surface-variant line-through'
                                    : 'text-on-surface'
                                }`}
                              >
                                {task.title}
                              </button>
                            </div>
                            {task.dueDate && (
                              <span className="font-mono text-mono-sm text-tertiary tabular-nums shrink-0">
                                {formatProjectDate(task.dueDate)}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Milestones Summary */}
                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Milestones
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('milestones')}
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      Manage ({project.milestones.length})
                    </button>
                  </div>

                  {project.milestones.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant py-2">
                      No milestones yet. Add checkpoints in the Milestones tab.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {project.milestones.map((m) => {
                        const done = m.status === 'completed';
                        return (
                          <li
                            key={m.id}
                            className="flex items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2"
                          >
                            <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={done}
                                onChange={() => void handleToggleMilestone(m)}
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                              <span
                                className={`font-body text-body-sm truncate ${
                                  done
                                    ? 'text-on-surface-variant line-through'
                                    : 'text-on-surface'
                                }`}
                              >
                                {m.title}
                              </span>
                            </label>
                            {m.targetDate && (
                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                                {formatProjectDate(m.targetDate)}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {/* Right 5 cols: Linked Notes & Resources */}
              <div className="col-span-12 lg:col-span-5 flex flex-col gap-gutter-lg">
                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Linked Notes
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notes')}
                      className="font-label text-label-sm text-secondary hover:underline"
                    >
                      Manage ({linkedNotes.length})
                    </button>
                  </div>

                  {linkedNotes.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant py-2">
                      No notes linked yet.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {linkedNotes.slice(0, 5).map((item) => (
                        <li key={item.linkId}>
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate?.({ route: 'notes', noteId: item.noteId })
                            }
                            className="w-full text-left rounded-md border border-outline-variant bg-surface-container-low p-3 hover:border-outline hover:bg-surface-container-high transition-colors"
                          >
                            <div className="font-title text-title-md text-on-surface truncate">
                              {item.title}
                            </div>
                            {item.snippet && (
                              <p className="mt-0.5 font-body text-body-sm text-on-surface-variant line-clamp-2">
                                {item.snippet}
                              </p>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Resources & Files
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleUploadResourceFile()}
                      className="twh-btn twh-btn-secondary h-7 px-2.5 text-label-sm"
                    >
                      + Attach File
                    </button>
                  </div>

                  {fileLinks.length === 0 && otherLinks.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant py-2">
                      No files or resources attached yet.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {fileLinks.map((link) => {
                        const fileId =
                          link.targetType === 'file'
                            ? link.targetId
                            : link.sourceId;
                        const label =
                          link.targetTitle ?? link.sourceTitle ?? fileId;
                        return (
                          <li
                            key={link.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => void window.twhDesk?.openFileInOs(fileId)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left font-body text-body-sm text-on-surface hover:text-secondary"
                            >
                              <span className="material-symbols-outlined text-base text-tertiary shrink-0" aria-hidden="true">
                                draft
                              </span>
                              <span className="truncate">{label}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRemoveLink(link.id)}
                              aria-label={`Unlink ${label}`}
                              className="text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-base" aria-hidden="true">
                                close
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TASKS TAB */}
          {activeTab === 'tasks' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-4">
              <form onSubmit={handleQuickAddTask} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Create a new task linked to this project..."
                  className="flex-1 min-w-[220px] rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                {project.milestones.length > 0 && (
                  <CustomDropdown
                    value={newTaskMilestoneId}
                    options={milestoneOptions}
                    onChange={setNewTaskMilestoneId}
                    ariaLabel="Assign milestone"
                  />
                )}
                <button
                  type="submit"
                  disabled={addingTask || !newTaskTitle.trim()}
                  className="twh-btn twh-btn-primary"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    add_task
                  </span>
                  <span>{addingTask ? 'Adding...' : 'Add Linked Task'}</span>
                </button>
              </form>

              {projectTasks.length === 0 ? (
                <EmptyState
                  icon="check_circle"
                  title="No tasks in this project"
                  description="Tasks created here or assigned to this project in My Tasks appear automatically without duplicating records."
                />
              ) : (
                <ul className="divide-y divide-outline-variant rounded-md border border-outline-variant bg-surface-container-low">
                  {projectTasks.map((task) => {
                    const done = task.status === 'completed';
                    const milestone = project.milestones.find(
                      (m) => m.id === task.milestoneId
                    );
                    return (
                      <li
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-container-high/50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => void handleToggleTaskComplete(task)}
                            aria-label={
                              done
                                ? `Reopen ${task.title}`
                                : `Mark ${task.title} completed`
                            }
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              done
                                ? 'border-success bg-success/20 text-success'
                                : 'border-outline bg-surface-container text-transparent hover:border-success hover:text-success'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              check
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onNavigate?.({ route: 'tasks', taskId: task.id })
                            }
                            className="min-w-0 flex-1 text-left group"
                          >
                            <div
                              className={`font-title text-title-md truncate group-hover:text-secondary ${
                                done
                                  ? 'text-on-surface-variant line-through'
                                  : 'text-on-surface'
                              }`}
                            >
                              {task.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-on-surface-variant">
                              <span>{task.status.replace('_', ' ')}</span>
                              {milestone && (
                                <span className="inline-flex items-center gap-1 text-tertiary">
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    flag
                                  </span>
                                  {milestone.title}
                                </span>
                              )}
                            </div>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                          {task.dueDate && (
                            <span className="text-tertiary">
                              Due {formatProjectDate(task.dueDate)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate?.({ route: 'tasks', taskId: task.id })
                            }
                            className="twh-btn twh-btn-ghost h-7 px-2 text-label-sm"
                          >
                            Open
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* MILESTONES TAB */}
          {activeTab === 'milestones' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-4">
              <form
                onSubmit={handleCreateMilestone}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={newMilestoneTitle}
                  onChange={(e) => setNewMilestoneTitle(e.target.value)}
                  placeholder="New milestone title (e.g. Beta Release)..."
                  className="flex-1 min-w-[220px] rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <DatePickerPopover
                  value={newMilestoneDate}
                  onChange={setNewMilestoneDate}
                  placeholder="Target date"
                  ariaLabel="Milestone target date"
                />
                <button
                  type="submit"
                  disabled={addingMilestone || !newMilestoneTitle.trim()}
                  className="twh-btn twh-btn-primary"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    flag
                  </span>
                  <span>{addingMilestone ? 'Adding...' : 'Add Milestone'}</span>
                </button>
              </form>

              {project.milestones.length === 0 ? (
                <EmptyState
                  icon="flag"
                  title="No milestones yet"
                  description="Break your project into target checkpoints. Completing milestones can also drive project progress automatically."
                />
              ) : (
                <ul className="flex flex-col gap-2">
                  {project.milestones.map((m) => {
                    const done = m.status === 'completed';
                    const isEditing = editingMilestoneId === m.id;
                    const linkedTasksCount = projectTasks.filter(
                      (t) => t.milestoneId === m.id
                    ).length;

                    return (
                      <li
                        key={m.id}
                        className="rounded-md border border-outline-variant bg-surface-container-low p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingMilestoneTitle}
                              onChange={(e) => setEditingMilestoneTitle(e.target.value)}
                              className="flex-1 min-w-[180px] rounded-md border border-outline bg-surface-container px-3 py-1.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                            />
                            <DatePickerPopover
                              value={editingMilestoneDate}
                              onChange={setEditingMilestoneDate}
                              placeholder="Target date"
                              ariaLabel="Edit milestone date"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveMilestoneEdit(m.id)}
                              className="twh-btn twh-btn-primary h-8 px-3"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMilestoneId(null)}
                              className="twh-btn twh-btn-secondary h-8 px-3"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <label className="flex items-center gap-3 cursor-pointer min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={done}
                                onChange={() => void handleToggleMilestone(m)}
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div
                                  className={`font-title text-title-md truncate ${
                                    done
                                      ? 'text-on-surface-variant line-through'
                                      : 'text-on-surface'
                                  }`}
                                >
                                  {m.title}
                                </div>
                                <div className="flex items-center gap-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                  <span>
                                    Target: {formatProjectDate(m.targetDate)}
                                  </span>
                                  {linkedTasksCount > 0 && (
                                    <span>{linkedTasksCount} tasks</span>
                                  )}
                                  {done && m.completedAt && (
                                    <span className="text-success">
                                      Completed {formatProjectDate(m.completedAt)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </label>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMilestoneId(m.id);
                                  setEditingMilestoneTitle(m.title);
                                  setEditingMilestoneDate(m.targetDate);
                                }}
                                aria-label={`Edit milestone ${m.title}`}
                                className="twh-btn-icon h-8 w-8"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  edit
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setMilestoneToDelete(m)}
                                aria-label={`Delete milestone ${m.title}`}
                                className="twh-btn-icon h-8 w-8 hover:text-error"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  delete
                                </span>
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* NOTES TAB */}
          {activeTab === 'notes' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <form
                  onSubmit={handleCreateLinkedNote}
                  className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]"
                >
                  <input
                    type="text"
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    placeholder="New linked note title..."
                    className="flex-1 min-w-[180px] rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingNote || !newNoteTitle.trim()}
                    className="twh-btn twh-btn-primary"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      note_add
                    </span>
                    <span>{addingNote ? 'Creating...' : '+ New Linked Note'}</span>
                  </button>
                </form>

                {unlinkedNotes.length > 0 && (
                  <CustomDropdown
                    value={attachNoteId}
                    options={noteAttachOptions}
                    onChange={(val) => {
                      if (val) void handleAttachExistingNote(val);
                    }}
                    placeholder="Attach existing note..."
                    ariaLabel="Attach existing note"
                  />
                )}
              </div>

              {linkedNotes.length === 0 ? (
                <EmptyState
                  icon="description"
                  title="No notes linked to this project"
                  description="Create a linked note or attach an existing workspace note to keep architecture docs and meeting logs alongside this project."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {linkedNotes.map((item) => (
                    <article
                      key={item.linkId}
                      className="rounded-md border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2 hover:border-outline transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate?.({ route: 'notes', noteId: item.noteId })
                          }
                          className="text-left font-title text-title-md text-on-surface hover:text-secondary flex-1 truncate"
                        >
                          {item.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveLink(item.linkId)}
                          aria-label={`Unlink note ${item.title}`}
                          className="text-on-surface-variant hover:text-error shrink-0"
                        >
                          <span className="material-symbols-outlined text-base" aria-hidden="true">
                            link_off
                          </span>
                        </button>
                      </div>
                      {item.snippet && (
                        <p className="font-body text-body-sm text-on-surface-variant line-clamp-2">
                          {item.snippet}
                        </p>
                      )}
                      <div className="mt-auto pt-2 flex items-center justify-between font-mono text-mono-sm text-on-surface-variant">
                        <span>
                          {item.updatedAt
                            ? `Updated ${formatProjectDate(item.updatedAt)}`
                            : 'Linked note'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate?.({ route: 'notes', noteId: item.noteId })
                          }
                          className="font-label text-label-sm text-secondary hover:underline"
                        >
                          Open Note →
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* RESOURCES & FILES TAB */}
          {activeTab === 'resources' && (
            <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Project Files & Linked Resources
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Attach workspace files or open this project's live virtual folder in File Explorer.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate?.({
                        route: 'explorer',
                        explorerLocation: `project:${project.id}`,
                      })
                    }
                    className="twh-btn twh-btn-secondary"
                  >
                    <span className="material-symbols-outlined text-base text-tertiary" aria-hidden="true">
                      folder_open
                    </span>
                    Open in File Explorer
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUploadResourceFile()}
                    className="twh-btn twh-btn-primary"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      upload_file
                    </span>
                    Upload & Attach File
                  </button>
                </div>
              </div>

              {fileLinks.length === 0 && otherLinks.length === 0 ? (
                <EmptyState
                  icon="folder_copy"
                  title="No files attached yet"
                  description="Upload files to link them with this project, or browse all linked tasks, milestones, and notes via Open in File Explorer."
                  actionLabel="Upload & Attach File"
                  onAction={() => void handleUploadResourceFile()}
                />
              ) : (
                <ul className="divide-y divide-outline-variant rounded-md border border-outline-variant bg-surface-container-low">
                  {[...fileLinks, ...otherLinks].map((link) => {
                    const isFile =
                      link.targetType === 'file' || link.sourceType === 'file';
                    const targetId =
                      link.sourceType === 'project' && link.sourceId === project.id
                        ? link.targetId
                        : link.sourceId;
                    const targetType =
                      link.sourceType === 'project' && link.sourceId === project.id
                        ? link.targetType
                        : link.sourceType;
                    const title =
                      link.sourceType === 'project' && link.sourceId === project.id
                        ? link.targetTitle ?? targetId
                        : link.sourceTitle ?? targetId;

                    return (
                      <li
                        key={link.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className="material-symbols-outlined text-lg text-tertiary shrink-0"
                            aria-hidden="true"
                          >
                            {isFile ? 'draft' : 'link'}
                          </span>
                          <div className="min-w-0">
                            <div className="font-title text-title-md text-on-surface truncate">
                              {title}
                            </div>
                            <div className="font-mono text-mono-sm text-on-surface-variant">
                              {targetType} · {link.linkRole}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isFile && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void window.twhDesk?.openFileInOs(targetId)
                                }
                                className="twh-btn twh-btn-secondary h-8 px-2.5 text-label-sm"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void window.twhDesk?.revealFileInExplorer(targetId)
                                }
                                className="twh-btn twh-btn-ghost h-8 px-2.5 text-label-sm"
                              >
                                Reveal
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveLink(link.id)}
                            aria-label={`Remove link ${title}`}
                            className="twh-btn-icon h-8 w-8 hover:text-error"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              delete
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
        </>
      )}

      <ConfirmDialog
        open={confirmDeleteProject}
        title="Delete Project"
        message={`Delete "${project.name}"? Milestones and project links will be removed cleanly. Linked tasks and notes will stay in your workspace (unlinked from this project).`}
        confirmLabel="Delete Project"
        busy={busyDelete}
        onConfirm={() => void handleDeleteProjectConfirm()}
        onCancel={() => setConfirmDeleteProject(false)}
      />

      <ConfirmDialog
        open={Boolean(milestoneToDelete)}
        title="Delete Milestone"
        message={`Delete milestone "${milestoneToDelete?.title ?? ''}"? Any tasks assigned to this milestone will keep existing without a milestone.`}
        confirmLabel="Delete Milestone"
        busy={busyDelete}
        onConfirm={() => void handleConfirmDeleteMilestone()}
        onCancel={() => setMilestoneToDelete(null)}
      />
    </div>
  );
}
