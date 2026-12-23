import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProjectRecord } from '../../../shared/projects';
import type { ReminderRecord } from '../../../shared/reminders';
import type {
  CreateTaskInput,
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAppSettings } from '../../contexts/SettingsContext';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePicker } from '../common/DatePicker';
import { DATA_CHANGED_EVENT } from '../../utils/data-sync';
import { ReminderModal } from '../reminders/ReminderModal';
import { TargetRemindersCard } from '../reminders/TargetRemindersCard';
import {
  PRIORITY_OPTIONS,
  RECURRENCE_OPTIONS,
  STATUS_OPTIONS,
  buildCategoryOptions,
  formatCompactDate,
  formatCompletedTimestamp,
  formatDurationMinutes,
  getPriorityLabel,
  getStatusLabel,
  getTaskCode,
  parseDurationInput,
  saveCustomCategory,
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
  onUpdateSubtask: (
    subtaskId: string,
    input: UpdateSubtaskInput
  ) => Promise<void>;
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
      text: 'Completed task (moved to Completed section)',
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
      text: 'Saved locally to SQLite',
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
  onUpdateSubtask,
  onDeleteSubtask,
}: TaskDetailsPageProps) {
  const { settings } = useAppSettings();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [estDurationText, setEstDurationText] = useState(
    task.estimatedMinutes ? formatDurationMinutes(task.estimatedMinutes) : ''
  );
  const [actualText, setActualText] = useState(
    formatDurationMinutes(task.actualMinutes)
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newSubtaskDue, setNewSubtaskDue] = useState('');
  const [newTag, setNewTag] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [error, setError] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [categoryTick, setCategoryTick] = useState(0);
  const [projectsList, setProjectsList] = useState<ProjectRecord[]>([]);
  const [subtaskReminders, setSubtaskReminders] = useState<ReminderRecord[]>([]);
  const [subtaskReminderModal, setSubtaskReminderModal] = useState<{
    subtaskId: string;
    title: string;
    editing: ReminderRecord | null;
  } | null>(null);

  useEffect(() => {
    void window.twhDesk?.listProjects().then(setProjectsList).catch(() => {});
  }, []);

  useEffect(() => {
    const loadSubReminders = async () => {
      try {
        const all = await window.twhDesk?.listReminders();
        if (all) {
          setSubtaskReminders(
            all.filter((r) => r.targetType === 'subtask' && r.parentId === task.id)
          );
        }
      } catch {
        // ignore transient IPC error
      }
    };
    void loadSubReminders();
    const onChanged = () => void loadSubReminders();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [task.id]);

  const projectOptions = useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'None', icon: 'folder_off' },
      ...projectsList.map((p) => ({
        value: p.id,
        label: p.name,
        icon: p.iconType === 'icon' ? p.iconValue : 'folder_special',
      })),
    ],
    [projectsList]
  );
  const [activity, setActivity] = useState<ActivityEntry[]>(() =>
    buildInitialActivity(task)
  );

  const descRef = useRef<HTMLTextAreaElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setEstDurationText(
      task.estimatedMinutes ? formatDurationMinutes(task.estimatedMinutes) : ''
    );
    setActualText(
      task.actualMinutes > 0 ? formatDurationMinutes(task.actualMinutes) : '0m'
    );
  }, [task]);

  useEffect(() => {
    setActivity(buildInitialActivity(task));
    setConfirmDeleteOpen(false);
    setMoreMenuOpen(false);
  }, [task.id]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreMenuOpen(false);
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

  const handleStatusChange = async (next: TaskStatus) => {
    if (next === 'completed') {
      await handleCompleteClick();
    } else {
      await commitUpdate(
        { status: next },
        `Status changed to ${getStatusLabel(next)}`,
        'flag',
        'text-tertiary'
      );
    }
  };

  const handlePriorityChange = async (next: TaskPriority) => {
    await commitUpdate(
      { priority: next },
      `Priority changed to ${getPriorityLabel(next)}`,
      'flag',
      'text-warning'
    );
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
    setActualText(formatDurationMinutes(nextActual));
    await commitUpdate(
      { actualMinutes: nextActual },
      `Logged +15m (Total: ${formatDurationMinutes(nextActual)})`,
      'timer',
      'text-tertiary'
    );
  };

  const handleCompleteClick = async () => {
    setSaveState('saving');
    await onComplete(task.id);
    setSaveState('saved');
    pushActivity(
      'Completed task (moved to Completed section)',
      'check_circle',
      'text-success'
    );
  };

  const handleReopenClick = async () => {
    setSaveState('saving');
    await onReopen(task.id);
    setSaveState('saved');
    pushActivity('Reopened task', 'restart_alt', 'text-tertiary');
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
  const shortCode = getTaskCode(task);

  const categoryOptions = useMemo(() => {
    void categoryTick;
    return buildCategoryOptions(task.category ? [task.category] : []);
  }, [task.category, categoryTick]);

  return (
    <div
      id="page-task-details"
      className="col-span-12 flex-1 flex flex-col gap-gutter-lg animate-page-enter"
    >
      {/* Top Breadcrumb & Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <button
            type="button"
            onClick={onBack}
            className="twh-btn twh-btn-secondary"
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

        {/* Autosave + Custom Dropdowns & Unified Buttons */}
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

          <CustomDropdown
            value={task.status}
            options={STATUS_OPTIONS}
            ariaLabel="Task status"
            onChange={(v) => void handleStatusChange(v)}
          />

          <CustomDropdown
            value={task.priority}
            options={PRIORITY_OPTIONS}
            ariaLabel="Task priority"
            onChange={(v) => void handlePriorityChange(v)}
          />

          {isCompleted ? (
            <button
              type="button"
              onClick={() => void handleReopenClick()}
              className="twh-btn twh-btn-secondary border-success/50 text-success"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                restart_alt
              </span>
              <span>Reopen Task</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCompleteClick()}
              className="twh-btn twh-btn-primary"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                check_circle
              </span>
              <span>Mark as Completed</span>
            </button>
          )}

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((p) => !p)}
              aria-label="More task actions"
              className="twh-btn-icon"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                more_horiz
              </span>
            </button>

            {moreMenuOpen && (
              <div className="animate-modal-enter absolute right-0 top-full z-40 mt-1.5 w-48 rounded-lg border border-outline bg-surface-container p-1 shadow-xl shadow-primary/20">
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
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    if (!settings.general.confirmDelete) {
                      void onDelete(task.id);
                      return;
                    }
                    setConfirmDeleteOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-body text-body-sm text-error hover:bg-error/15"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    delete
                  </span>
                  <span>Delete Task</span>
                </button>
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
          <span className="inline-flex items-center gap-1.5 rounded-full border status-done px-3 py-1 font-label text-label-sm">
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
              placeholder="Add detailed context or acceptance criteria (Markdown supported)..."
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
              <div className="rounded-lg border border-dashed border-outline-variant p-4 text-center font-body text-body-sm text-on-surface-variant">
                No subtasks yet. Add one below.
              </div>
            ) : (
              <ul className="flex flex-col gap-gutter-sm">
                {task.subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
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
                        className="h-4 w-4 rounded border-outline bg-surface-container accent-primary focus:ring-0 cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        defaultValue={sub.title}
                        onBlur={(e) => {
                          const next = e.target.value.trim();
                          if (next && next !== sub.title) {
                            void onUpdateSubtask(sub.id, { title: next });
                            pushActivity(`Updated subtask "${next}"`, 'edit', 'text-secondary');
                          } else {
                            e.target.value = sub.title;
                          }
                        }}
                        className={`w-full min-w-0 border-0 bg-transparent p-0 font-body text-body-sm focus:outline-none focus:ring-0 ${
                          sub.isCompleted
                            ? 'line-through text-on-surface-variant'
                            : 'text-on-surface'
                        }`}
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-label text-label-sm ${
                          sub.isCompleted ? 'status-done' : 'status-todo'
                        }`}
                      >
                        {sub.isCompleted ? 'Completed' : 'To Do'}
                      </span>
                      {sub.dueDate && (
                        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatCompactDate(sub.dueDate)}
                        </span>
                      )}
                      {(() => {
                        const subActive = subtaskReminders.find(
                          (r) => r.targetId === sub.id && r.isEnabled && !r.isCompleted
                        );
                        const subAny = subActive ?? subtaskReminders.find((r) => r.targetId === sub.id);
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setSubtaskReminderModal({
                                subtaskId: sub.id,
                                title: sub.title,
                                editing: subAny ?? null,
                              })
                            }
                            title={
                              subActive
                                ? `Notification: ${subActive.remindTime} (${subActive.frequency})`
                                : 'Set subtask notification timing'
                            }
                            aria-label={`Notification timing for ${sub.title}`}
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
                              subActive
                                ? 'border-secondary/40 bg-secondary/15 text-secondary'
                                : 'border-outline-variant text-on-surface-variant hover:border-primary hover:text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              {subActive ? 'notifications_active' : 'alarm_add'}
                            </span>
                            {subActive && <span>{subActive.remindTime}</span>}
                          </button>
                        );
                      })()}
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
                        className="text-on-surface-variant hover:text-error"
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
              <div className="w-44 shrink-0">
                <DatePicker
                  value={newSubtaskDue}
                  onChange={setNewSubtaskDue}
                  placeholder="Due date"
                  ariaLabel="Subtask due date"
                />
              </div>
              <button type="submit" className="twh-btn twh-btn-primary">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  add
                </span>
                <span>Add</span>
              </button>
            </form>
          </section>

          {/* 3. Record Metadata */}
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
                <div className="font-label text-label-sm text-on-surface-variant mb-1">
                  Linked Project
                </div>
                <CustomDropdown
                  value={task.projectId ?? ''}
                  options={projectOptions}
                  fullWidth
                  ariaLabel="Linked Project"
                  onChange={(nextPid) => {
                    const matched = projectsList.find((p) => p.id === nextPid);
                    void commitUpdate(
                      { projectId: nextPid || null },
                      matched
                        ? `Linked to project "${matched.name}"`
                        : 'Unlinked from project',
                      'folder_special',
                      'text-secondary'
                    );
                  }}
                />
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols): Properties & Activity Timeline */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-section">
          {/* 1. Properties Card */}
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
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Status
                </span>
                <CustomDropdown
                  value={task.status}
                  options={STATUS_OPTIONS}
                  fullWidth
                  ariaLabel="Properties status"
                  onChange={(v) => void handleStatusChange(v)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Priority
                </span>
                <CustomDropdown
                  value={task.priority}
                  options={PRIORITY_OPTIONS}
                  fullWidth
                  ariaLabel="Properties priority"
                  onChange={(v) => void handlePriorityChange(v)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Start Date
                </span>
                <DatePicker
                  value={task.startDate ?? ''}
                  onChange={(nextIso) =>
                    void commitUpdate(
                      { startDate: nextIso || null },
                      `Updated start date to ${nextIso || 'none'}`,
                      'calendar_today',
                      'text-secondary'
                    )
                  }
                  ariaLabel="Start Date"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Due Date
                </span>
                <DatePicker
                  value={task.dueDate ?? ''}
                  onChange={(nextIso) =>
                    void commitUpdate(
                      { dueDate: nextIso || null },
                      `Updated due date to ${nextIso || 'none'}`,
                      'event',
                      'text-tertiary'
                    )
                  }
                  ariaLabel="Due Date"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Scheduled Date
                </span>
                <DatePicker
                  value={task.scheduledDate ?? ''}
                  onChange={(nextIso) =>
                    void commitUpdate(
                      { scheduledDate: nextIso || null },
                      `Rescheduled to ${nextIso || 'none'}`,
                      'schedule',
                      'text-secondary'
                    )
                  }
                  ariaLabel="Scheduled Date"
                />
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Est. Duration
                </span>
                <input
                  type="text"
                  value={estDurationText}
                  onChange={(e) => setEstDurationText(e.target.value)}
                  onBlur={() => {
                    const parsed = parseDurationInput(estDurationText);
                    if (estDurationText.trim() === '') {
                      if (task.estimatedMinutes !== null) {
                        void commitUpdate({ estimatedMinutes: null });
                      }
                    } else if (parsed !== null && parsed !== task.estimatedMinutes) {
                      setEstDurationText(formatDurationMinutes(parsed));
                      void commitUpdate({ estimatedMinutes: parsed });
                    }
                  }}
                  placeholder="1h 30m"
                  className="h-9 rounded-lg border border-outline bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 col-span-2">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Actual Spent
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={actualText}
                    onChange={(e) => setActualText(e.target.value)}
                    onBlur={() => {
                      const parsed = parseDurationInput(actualText);
                      if (parsed !== null && parsed !== task.actualMinutes) {
                        setActualText(formatDurationMinutes(parsed));
                        void commitUpdate({ actualMinutes: parsed });
                      }
                    }}
                    className="h-9 w-full rounded-lg border border-outline bg-surface-container-low px-2.5 font-mono text-mono-sm text-tertiary focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLog15Min()}
                    title="Log +15m"
                    className="twh-btn twh-btn-secondary h-9 px-2.5 font-mono text-mono-sm text-secondary shrink-0"
                  >
                    +15m
                  </button>
                </div>
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Category
                </span>
                <CustomDropdown
                  value={task.category || 'My Day'}
                  options={categoryOptions}
                  fullWidth
                  ariaLabel="Category"
                  createLabel="Create category"
                  createPlaceholder="New category..."
                  onCreateOption={(label) => {
                    const saved = saveCustomCategory(label);
                    if (saved) {
                      setCategoryTick((n) => n + 1);
                      void commitUpdate(
                        { category: saved },
                        `Category set to ${saved}`,
                        'label',
                        'text-secondary'
                      );
                    }
                  }}
                  onChange={(v) =>
                    void commitUpdate(
                      { category: v },
                      `Category set to ${v}`,
                      'label',
                      'text-secondary'
                    )
                  }
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Recurrence
                </span>
                <CustomDropdown
                  value={task.recurrenceRule}
                  options={RECURRENCE_OPTIONS}
                  fullWidth
                  ariaLabel="Recurrence"
                  onChange={(v: RecurrenceRule) =>
                    void commitUpdate(
                      { recurrenceRule: v },
                      `Recurrence set to ${v}`,
                      'repeat',
                      'text-tertiary'
                    )
                  }
                />
              </div>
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
                      className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 font-mono text-mono-sm text-secondary"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => void handleRemoveTag(tag)}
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
                  placeholder="Add tag..."
                  className="h-8 flex-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                />
                <button type="submit" className="twh-btn twh-btn-secondary h-8 px-3">
                  Add
                </button>
              </form>
            </div>
          </section>

          {/* 2. Notification Timing Card */}
          <TargetRemindersCard
            targetType="task"
            targetId={task.id}
            targetTitle={task.title}
            compact
          />

          {/* 3. Chronological Activity Timeline (Exact Stitch Dots) */}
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
                  <span className="absolute -left-[22px] top-1 inline-flex h-3 w-3 rounded-full border border-surface-container bg-surface-container-highest" />
                  <div className="flex items-start gap-2">
                    <span
                      className={`material-symbols-outlined text-sm mt-0.5 ${ev.tone}`}
                      aria-hidden="true"
                    >
                      {ev.icon}
                    </span>
                    <div className="flex flex-col">
                      <span className="font-body text-body-sm text-on-surface">
                        {ev.text}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {ev.time}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Confirm Deletion"
        message={`Delete "${task.title}"? This action cannot be undone.`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void onDelete(task.id);
        }}
      />

      {subtaskReminderModal && (
        <ReminderModal
          open={true}
          targetType="subtask"
          targetId={subtaskReminderModal.subtaskId}
          parentId={task.id}
          targetTitle={subtaskReminderModal.title}
          editingReminder={subtaskReminderModal.editing}
          onClose={() => setSubtaskReminderModal(null)}
        />
      )}
    </div>
  );
}
