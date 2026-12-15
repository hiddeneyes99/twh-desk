import { useEffect, useRef, useState } from 'react';
import type {
  CreateTaskInput,
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskInput,
} from '../../../shared/tasks';
import {
  formatCompactDate,
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
  getStatusLabel,
} from './task-utils';

interface TaskDetailsPageProps {
  task: TaskRecord;
  onBack: () => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onComplete: (id: string) => Promise<void>;
  onReopen: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDuplicate: (input: CreateTaskInput) => Promise<void>;
  onAddSubtask: (
    taskId: string,
    title: string,
    dueDate?: string | null
  ) => Promise<void>;
  onToggleSubtask: (subtaskId: string) => Promise<void>;
  onDeleteSubtask: (subtaskId: string) => Promise<void>;
}

interface ActivityEntry {
  id: string;
  text: string;
  time: string;
  icon: string;
  tone: string;
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildInitialActivity(task: TaskRecord): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  if (task.completedAt) {
    entries.push({
      id: 'init-completed',
      text: 'Task marked as Completed',
      time: formatShortTime(task.completedAt),
      icon: 'check_circle',
      tone: 'text-success',
    });
  }
  for (const sub of task.subtasks) {
    if (sub.isCompleted && sub.completedAt) {
      entries.push({
        id: `init-sub-${sub.id}`,
        text: `Completed subtask "${sub.title}"`,
        time: formatShortTime(sub.completedAt),
        icon: 'task_alt',
        tone: 'text-tertiary',
      });
    }
  }
  if (task.updatedAt !== task.createdAt) {
    entries.push({
      id: 'init-updated',
      text: 'Last saved to local SQLite',
      time: formatShortTime(task.updatedAt),
      icon: 'edit',
      tone: 'text-secondary',
    });
  }
  entries.push({
    id: 'init-created',
    text: 'Task created',
    time: formatShortTime(task.createdAt),
    icon: 'add_task',
    tone: 'text-secondary',
  });
  return entries;
}

export function TaskDetailsPage({
  task,
  onBack,
  onUpdate,
  onComplete,
  onReopen,
  onDelete,
  onDuplicate,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskDetailsPageProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task.estimatedMinutes !== null ? String(task.estimatedMinutes) : ''
  );
  const [actualMinutes, setActualMinutes] = useState(String(task.actualMinutes));
  const [category, setCategory] = useState(task.category);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newSubtaskDue, setNewSubtaskDue] = useState('');
  const [newTag, setNewTag] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [error, setError] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activity, setActivity] = useState<ActivityEntry[]>(() =>
    buildInitialActivity(task)
  );

  const descRef = useRef<HTMLTextAreaElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setEstimatedMinutes(
      task.estimatedMinutes !== null ? String(task.estimatedMinutes) : ''
    );
    setActualMinutes(String(task.actualMinutes));
    setCategory(task.category);
  }, [task]);

  useEffect(() => {
    setActivity(buildInitialActivity(task));
    setConfirmDelete(false);
    setMoreMenuOpen(false);
  }, [task.id]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pushActivity = (text: string, icon: string, tone: string) => {
    setActivity((prev) => [
      {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        time: 'Just now',
        icon,
        tone,
      },
      ...prev.slice(0, 14),
    ]);
  };

  const commitUpdate = async (
    patch: UpdateTaskInput,
    activityText?: string,
    icon = 'edit',
    tone = 'text-secondary'
  ) => {
    setError(null);
    setSaveState('saving');
    try {
      await onUpdate(task.id, patch);
      setSaveState('saved');
      if (activityText) pushActivity(activityText, icon, tone);
    } catch (err) {
      setSaveState('error');
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    }
  };

  const applyFormat = (prefix: string, suffix = prefix) => {
    const el = descRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = description.slice(start, end) || 'text';
    const next =
      description.slice(0, start) +
      prefix +
      selected +
      suffix +
      description.slice(end);
    setDescription(next);
    void commitUpdate({ description: next }, 'Formatted description', 'edit');
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length
      );
    });
  };

  const handleTitleBlur = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(task.title);
      return;
    }
    if (trimmed !== task.title) {
      void commitUpdate({ title: trimmed }, 'Updated task title', 'edit');
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    await onAddSubtask(task.id, trimmed, newSubtaskDue || null);
    pushActivity(`Added subtask "${trimmed}"`, 'playlist_add', 'text-tertiary');
    setNewSubtaskTitle('');
    setNewSubtaskDue('');
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTag.trim();
    if (!trimmed) return;
    if (task.tags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setNewTag('');
      return;
    }
    const nextTags = [...task.tags, trimmed];
    setNewTag('');
    await commitUpdate(
      { tags: nextTags },
      `Added tag #${trimmed}`,
      'label',
      'text-secondary'
    );
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const nextTags = task.tags.filter((t) => t !== tagToRemove);
    await commitUpdate(
      { tags: nextTags },
      `Removed tag #${tagToRemove}`,
      'label',
      'text-on-surface-variant'
    );
  };

  const handleLog15Min = async () => {
    const nextActual = Math.max(0, task.actualMinutes + 15);
    setActualMinutes(String(nextActual));
    await commitUpdate(
      { actualMinutes: nextActual },
      `Logged +15m (Total: ${nextActual}m)`,
      'timer',
      'text-tertiary'
    );
  };

  const handleCompleteClick = async () => {
    setSaveState('saving');
    await onComplete(task.id);
    setSaveState('saved');
    pushActivity('Completed task', 'check_circle', 'text-success');
  };

  const handleReopenClick = async () => {
    setSaveState('saving');
    await onReopen(task.id);
    setSaveState('saved');
    pushActivity('Reopened task', 'replay', 'text-tertiary');
  };

  const handleDuplicate = async () => {
    setMoreMenuOpen(false);
    await onDuplicate({
      title: `${task.title} (Copy)`,
      description: task.description,
      status: 'todo',
      priority: task.priority,
      category: task.category,
      startDate: task.startDate,
      scheduledDate: task.scheduledDate,
      dueDate: task.dueDate,
      estimatedMinutes: task.estimatedMinutes,
      recurrenceRule: task.recurrenceRule,
      tags: task.tags,
    });
  };

  const isCompleted = task.status === 'completed';
  const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;
  const subPct =
    task.subtasks.length > 0
      ? Math.round((doneSubs / task.subtasks.length) * 100)
      : 0;
  const shortCode = `TWH-${task.id.slice(0, 4).toUpperCase()}`;

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg">
      {/* Top Breadcrumb & Back Bar (Exact Stitch Parity) */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center justify-center gap-2 rounded border border-outline bg-surface-container px-4 font-label text-label-lg text-on-surface transition-colors duration-state-change hover:border-secondary/50 hover:bg-surface-container-high"
          >
            <span
              className="material-symbols-outlined text-base text-secondary"
              aria-hidden="true"
            >
              arrow_back
            </span>
            <span>Back to Tasks</span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
          >
            <button
              type="button"
              onClick={onBack}
              className="hover:text-on-surface hover:underline"
            >
              My Tasks
            </button>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <span>{task.category || 'Workspace'}</span>
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              chevron_right
            </span>
            <span
              data-design-text-token="mono-sm"
              className="rounded bg-surface-container-high px-1.5 py-0.5 font-mono text-mono-sm text-secondary"
            >
              {shortCode}
            </span>
          </nav>
        </div>

        {/* Autosave + Header Actions */}
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span
            data-design-text-token="mono-sm"
            className={`inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-1 font-mono text-mono-sm ${
              saveState === 'error'
                ? 'text-error'
                : saveState === 'saving'
                ? 'text-warning'
                : 'text-success'
            }`}
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              {saveState === 'error'
                ? 'error'
                : saveState === 'saving'
                ? 'sync'
                : 'cloud_done'}
            </span>
            <span>
              {saveState === 'error'
                ? 'Save failed'
                : saveState === 'saving'
                ? 'Saving...'
                : 'Saved locally'}
            </span>
          </span>

          <select
            aria-label="Quick status"
            value={task.status}
            onChange={(e) => {
              const next = e.target.value as TaskStatus;
              if (next === 'completed') {
                void handleCompleteClick();
              } else {
                void commitUpdate(
                  { status: next },
                  `Status changed to ${getStatusLabel(next)}`,
                  'flag',
                  'text-tertiary'
                );
              }
            }}
            className="h-9 rounded border border-outline-variant bg-surface-container px-2.5 font-label text-label-sm text-on-surface hover:border-secondary/50 focus:border-primary focus:outline-none"
          >
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="blocked">Blocked</option>
            <option value="completed">Completed</option>
          </select>

          <select
            aria-label="Quick priority"
            value={task.priority}
            onChange={(e) => {
              const next = e.target.value as TaskPriority;
              void commitUpdate(
                { priority: next },
                `Priority changed to ${getPriorityLabel(next)}`,
                'flag',
                'text-warning'
              );
            }}
            className={`h-9 rounded border px-2.5 font-label text-label-sm focus:outline-none ${getPriorityBadgeClasses(
              task.priority
            )}`}
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">None</option>
          </select>

          {isCompleted ? (
            <button
              type="button"
              onClick={() => void handleReopenClick()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded border border-success/40 bg-success/15 px-4 font-label text-label-lg text-success hover:bg-success hover:text-on-success transition-colors"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                replay
              </span>
              <span>Reopen Task</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCompleteClick()}
              className="inline-flex h-9 items-center justify-center gap-2 rounded bg-primary px-4 font-label text-label-lg text-on-primary shadow-sm shadow-primary/30 hover:bg-primary/90 transition-colors"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                check_circle
              </span>
              <span>Mark as Completed</span>
            </button>
          )}

          {/* More Actions Menu */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              aria-label="More task actions"
              className="inline-flex h-9 w-9 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:border-secondary/40 hover:bg-surface-container-high hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                more_horiz
              </span>
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-lg border border-outline bg-surface-container p-1 shadow-xl shadow-primary/20">
                <button
                  type="button"
                  onClick={() => void handleDuplicate()}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-on-surface hover:bg-surface-container-high"
                >
                  <span
                    className="material-symbols-outlined text-base text-secondary"
                    aria-hidden="true"
                  >
                    content_copy
                  </span>
                  <span>Duplicate Task</span>
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-error hover:bg-error/15"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      delete
                    </span>
                    <span>Delete Task</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onDelete(task.id)}
                    className="flex w-full items-center gap-2 rounded-md bg-error px-2.5 py-1.5 text-left font-label text-label-sm text-on-error"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      warning
                    </span>
                    <span>Confirm Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-3 font-body text-body-sm text-error">
          {error}
        </div>
      )}

      {/* Editable Task Title Row */}
      <div className="flex flex-wrap items-center gap-gutter-md">
        <input
          type="text"
          aria-label="Editable task title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className={`flex-1 min-w-[240px] rounded-md border border-transparent bg-transparent px-2 py-1 font-headline text-headline-lg hover:border-outline-variant focus:border-primary focus:bg-surface-container focus:outline-none focus:ring-1 focus:ring-primary ${
            isCompleted ? 'text-on-surface-variant line-through' : 'text-on-surface'
          }`}
        />

        {isCompleted && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/15 px-3 py-1 font-label text-label-sm text-success">
            <span
              className="material-symbols-outlined text-base"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              check_circle
            </span>
            Completed · {formatCompletedTimestamp(task.completedAt)}
          </span>
        )}
      </div>

      {/* Two-Column Dedicated Detail Workspace (8 + 4 Stitch Layout) */}
      <div className="grid grid-cols-12 gap-section items-start">
        {/* LEFT COLUMN (8 cols) */}
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-section">
          {/* 1. Description Card */}
          <section
            aria-label="Task Description"
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-gutter-sm">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-secondary"
                  aria-hidden="true"
                >
                  subject
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Description
                </h2>
              </div>

              <div
                className="flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-low p-1"
                role="toolbar"
                aria-label="Text formatting"
              >
                <button
                  type="button"
                  title="Bold"
                  onClick={() => applyFormat('**')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    format_bold
                  </span>
                </button>
                <button
                  type="button"
                  title="Italic"
                  onClick={() => applyFormat('*')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    format_italic
                  </span>
                </button>
                <button
                  type="button"
                  title="Bullet List"
                  onClick={() => applyFormat('\n- ', '')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    format_list_bulleted
                  </span>
                </button>
                <button
                  type="button"
                  title="Inline Code"
                  onClick={() => applyFormat('`')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    code
                  </span>
                </button>
              </div>
            </div>

            <textarea
              ref={descRef}
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => {
                if (description !== task.description) {
                  void commitUpdate({ description }, 'Updated description', 'edit');
                }
              }}
              placeholder="Add detailed task notes, context, or acceptance criteria (Markdown supported)..."
              className="min-h-[120px] w-full rounded-md border border-outline-variant bg-surface-container-low p-gutter-md font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </section>

          {/* 2. Subtasks Management Card */}
          <section
            aria-label="Subtasks"
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-tertiary"
                  aria-hidden="true"
                >
                  checklist
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Subtasks
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-tertiary tabular-nums">
                {doneSubs} / {task.subtasks.length} completed ({subPct}%)
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-tertiary transition-all duration-300"
                style={{ width: `${subPct}%` }}
              />
            </div>

            {task.subtasks.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant py-2">
                No subtasks yet. Break this task down into smaller actionable steps below.
              </p>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {task.subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between gap-gutter-sm rounded-md border border-outline-variant bg-surface-container-low px-3 py-2.5 hover:border-outline transition-colors"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={sub.isCompleted}
                        onChange={() => {
                          void onToggleSubtask(sub.id);
                          pushActivity(
                            `${sub.isCompleted ? 'Reopened' : 'Completed'} subtask "${sub.title}"`,
                            'check_circle',
                            sub.isCompleted ? 'text-tertiary' : 'text-success'
                          );
                        }}
                        className="h-4 w-4 accent-primary cursor-pointer shrink-0"
                      />
                      <span
                        className={`font-body text-body-sm truncate ${
                          sub.isCompleted
                            ? 'text-on-surface-variant line-through'
                            : 'text-on-surface'
                        }`}
                      >
                        {sub.title}
                      </span>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      {sub.dueDate && (
                        <span className="rounded bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm text-tertiary tabular-nums">
                          {formatCompactDate(sub.dueDate)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteSubtask(sub.id);
                          pushActivity(
                            `Removed subtask "${sub.title}"`,
                            'delete',
                            'text-error'
                          );
                        }}
                        aria-label={`Delete subtask ${sub.title}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-error/15 hover:text-error"
                      >
                        <span className="material-symbols-outlined text-base" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleAddSubtask}
              className="flex flex-wrap items-center gap-gutter-sm border-t border-outline-variant pt-gutter-md"
            >
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Add a new subtask..."
                className="h-9 flex-1 min-w-[200px] rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
              <input
                type="date"
                value={newSubtaskDue}
                onChange={(e) => setNewSubtaskDue(e.target.value)}
                aria-label="Subtask due date"
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 font-label text-label-lg text-on-primary hover:bg-primary/90"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  add
                </span>
                <span>Add</span>
              </button>
            </form>
          </section>

          {/* 3. Record Metadata & Links */}
          <section
            aria-label="Record Metadata"
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center gap-2 border-b border-outline-variant pb-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                info
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Record Metadata
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Created
                </div>
                <div className="mt-1 font-mono text-mono-sm text-on-surface tabular-nums">
                  {formatShortTime(task.createdAt)}
                </div>
              </div>
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Last Updated
                </div>
                <div className="mt-1 font-mono text-mono-sm text-on-surface tabular-nums">
                  {formatShortTime(task.updatedAt)}
                </div>
              </div>
              <div className="rounded-md border border-outline-variant bg-surface-container-low p-3">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Linked Project
                </div>
                <div className="mt-1 font-mono text-mono-sm text-on-surface-variant">
                  {task.projectId ?? 'None (Phase 4)'}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols): Properties & Activity Timeline */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-section">
          {/* 1. Properties Card (2-column Stitch grid) */}
          <section
            aria-label="Task Properties"
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center gap-2 border-b border-outline-variant pb-gutter-sm">
              <span
                className="material-symbols-outlined text-lg text-secondary"
                aria-hidden="true"
              >
                tune
              </span>
              <h2 className="font-headline text-title-lg text-on-surface">
                Properties
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Status
                </span>
                <select
                  value={task.status}
                  onChange={(e) => {
                    const next = e.target.value as TaskStatus;
                    if (next === 'completed') {
                      void handleCompleteClick();
                    } else {
                      void commitUpdate(
                        { status: next },
                        `Status set to ${getStatusLabel(next)}`,
                        'flag',
                        'text-tertiary'
                      );
                    }
                  }}
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="blocked">Blocked</option>
                  <option value="completed">Completed</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Priority
                </span>
                <select
                  value={task.priority}
                  onChange={(e) => {
                    const next = e.target.value as TaskPriority;
                    void commitUpdate(
                      { priority: next },
                      `Priority set to ${getPriorityLabel(next)}`,
                      'flag',
                      'text-warning'
                    );
                  }}
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                  <option value="none">None</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Start Date
                </span>
                <input
                  type="date"
                  value={task.startDate ?? ''}
                  onChange={(e) =>
                    void commitUpdate(
                      { startDate: e.target.value || null },
                      `Updated start date to ${e.target.value || 'none'}`,
                      'calendar_today',
                      'text-secondary'
                    )
                  }
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Due Date
                </span>
                <input
                  type="date"
                  value={task.dueDate ?? ''}
                  onChange={(e) =>
                    void commitUpdate(
                      { dueDate: e.target.value || null },
                      `Updated due date to ${e.target.value || 'none'}`,
                      'event',
                      'text-tertiary'
                    )
                  }
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Scheduled Date
                </span>
                <input
                  type="date"
                  value={task.scheduledDate ?? ''}
                  onChange={(e) =>
                    void commitUpdate(
                      { scheduledDate: e.target.value || null },
                      `Rescheduled to ${e.target.value || 'none'}`,
                      'schedule',
                      'text-secondary'
                    )
                  }
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Est. Duration (m)
                </span>
                <input
                  type="number"
                  min={0}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  onBlur={() => {
                    const parsed =
                      estimatedMinutes.trim() === ''
                        ? null
                        : Math.max(0, Number(estimatedMinutes));
                    if (parsed !== task.estimatedMinutes) {
                      void commitUpdate({ estimatedMinutes: parsed });
                    }
                  }}
                  placeholder="e.g. 60"
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 col-span-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Actual Spent (minutes)
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={actualMinutes}
                    onChange={(e) => setActualMinutes(e.target.value)}
                    onBlur={() => {
                      const parsed = Math.max(0, Number(actualMinutes || 0));
                      if (parsed !== task.actualMinutes) {
                        void commitUpdate({ actualMinutes: parsed });
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-outline bg-surface-container-low px-2.5 font-mono text-mono-sm text-tertiary focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLog15Min()}
                    title="Log +15 minutes"
                    className="inline-flex h-9 shrink-0 items-center justify-center rounded border border-outline bg-surface-container-high px-3 font-mono text-mono-sm text-secondary hover:border-secondary/50"
                  >
                    +15m
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Category
                </span>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  onBlur={() => {
                    if (category.trim() !== task.category) {
                      void commitUpdate(
                        { category: category.trim() },
                        `Category set to ${category.trim() || 'none'}`,
                        'label',
                        'text-secondary'
                      );
                    }
                  }}
                  placeholder="Engineering"
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Recurrence
                </span>
                <select
                  value={task.recurrenceRule}
                  onChange={(e) => {
                    const next = e.target.value as RecurrenceRule;
                    void commitUpdate(
                      { recurrenceRule: next },
                      `Recurrence set to ${next}`,
                      'repeat',
                      'text-tertiary'
                    );
                  }}
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="none">No Repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
            </div>

            {/* Interactive Tags */}
            <div className="flex flex-col gap-1.5 border-t border-outline-variant pt-gutter-md">
              <span className="font-label text-label-sm text-on-surface-variant">
                Tags
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {task.tags.length === 0 ? (
                  <span className="font-body text-body-sm text-on-surface-variant">
                    No tags yet
                  </span>
                ) : (
                  task.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 font-mono text-mono-sm text-on-primary-container"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => void handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="hover:text-error"
                      >
                        ×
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
                  placeholder="Add tag..."
                  className="h-8 flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex h-8 items-center rounded border border-outline bg-surface-container-high px-3 font-label text-label-sm text-on-surface hover:border-secondary/50"
                >
                  Add
                </button>
              </form>
            </div>
          </section>

          {/* 2. Chronological Activity Timeline */}
          <section
            aria-label="Activity Timeline"
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
              <div className="flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-tertiary"
                  aria-hidden="true"
                >
                  history
                </span>
                <h2 className="font-headline text-title-lg text-on-surface">
                  Activity Timeline
                </h2>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {activity.length} events
              </span>
            </div>

            <ol className="relative border-l border-outline-variant ml-2.5 pl-4 flex flex-col gap-3">
              {activity.map((ev) => (
                <li key={ev.id} className="relative">
                  <span
                    className={`material-symbols-outlined absolute -left-[25px] top-0.5 text-sm bg-surface-container rounded-full ${ev.tone}`}
                    aria-hidden="true"
                  >
                    {ev.icon}
                  </span>
                  <div className="font-body text-body-sm text-on-surface">
                    {ev.text}
                  </div>
                  <div className="font-mono text-[10px] text-on-surface-variant tabular-nums">
                    {ev.time}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
