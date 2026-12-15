import { useEffect, useMemo, useState } from 'react';
import type { ProjectRecord } from '../../../shared/projects';
import type {
  CreateTaskInput,
  RecurrenceRule,
  TaskPriority,
  TaskStatus,
} from '../../../shared/tasks';
import { CustomDropdown } from '../common/CustomDropdown';
import { DatePickerPopover } from '../common/DatePickerPopover';
import { getTodayIso } from './task-utils';
import {
  ACTIVE_STATUS_OPTIONS,
  buildProjectDropdownOptions,
  CATEGORY_OPTIONS,
  PRIORITY_DROPDOWN_OPTIONS,
  RECURRENCE_OPTIONS,
} from './task-view-helpers';

interface TaskCreateModalProps {
  open: boolean;
  projects?: readonly ProjectRecord[];
  defaultStatus?: TaskStatus;
  defaultProjectId?: string | null;
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
}

export function TaskCreateModal({
  open,
  projects = [],
  defaultStatus = 'todo',
  defaultProjectId = null,
  onClose,
  onCreate,
}: TaskCreateModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [startDate, setStartDate] = useState<string | null>(getTodayIso());
  const [scheduledDate, setScheduledDate] = useState<string | null>(getTodayIso());
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('none');
  const [category, setCategory] = useState('My Day');
  const [tagsText, setTagsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(defaultStatus === 'completed' ? 'todo' : defaultStatus);
    setProjectId(defaultProjectId ?? '');
  }, [defaultProjectId, defaultStatus, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open, submitting]);

  const projectOptions = useMemo(
    () => buildProjectDropdownOptions(projects, false),
    [projects]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Task title is required.');
      return;
    }

    const parsedEstimate =
      estimatedMinutes.trim() === '' ? null : Number(estimatedMinutes);
    if (
      parsedEstimate !== null &&
      (!Number.isFinite(parsedEstimate) || parsedEstimate < 0)
    ) {
      setError('Estimated duration must be 0 or greater.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      await onCreate({
        title: trimmedTitle,
        description,
        priority,
        status,
        projectId: projectId || null,
        startDate,
        scheduledDate,
        dueDate,
        estimatedMinutes: parsedEstimate,
        recurrenceRule,
        category,
        tags,
      });

      setTitle('');
      setDescription('');
      setPriority('medium');
      setStatus('todo');
      setProjectId('');
      setStartDate(getTodayIso());
      setScheduledDate(getTodayIso());
      setDueDate(null);
      setEstimatedMinutes('');
      setRecurrenceRule('none');
      setCategory('My Day');
      setTagsText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="animate-modal-enter w-full max-w-xl rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl shadow-primary/20">
        <header className="flex items-center justify-between gap-3 border-b border-outline-variant pb-gutter-md mb-4">
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-xl text-primary"
              aria-hidden="true"
            >
              add_task
            </span>
            <h2
              id="create-task-title"
              className="font-headline text-headline-md text-on-surface"
            >
              Create New Task
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          {error && (
            <div className="rounded border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">
              Task Title *
            </span>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Finalize TWH Desk release notes"
              className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">
              Description
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add context, Markdown notes, or acceptance criteria..."
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Priority
              </span>
              <CustomDropdown
                value={priority}
                options={PRIORITY_DROPDOWN_OPTIONS}
                onChange={setPriority}
                fullWidth
                ariaLabel="Task priority"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Status
              </span>
              <CustomDropdown
                value={status}
                options={ACTIVE_STATUS_OPTIONS}
                onChange={setStatus}
                fullWidth
                ariaLabel="Task status"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Project
              </span>
              <CustomDropdown
                value={projectId}
                options={projectOptions}
                onChange={setProjectId}
                fullWidth
                ariaLabel="Task project"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Category
              </span>
              <CustomDropdown
                value={category}
                options={CATEGORY_OPTIONS}
                onChange={setCategory}
                fullWidth
                ariaLabel="Task category"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Scheduled Date (Work On)
              </span>
              <DatePickerPopover
                value={scheduledDate}
                onChange={setScheduledDate}
                fullWidth
                placeholder="Unscheduled"
                icon="schedule"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Due Date (Deadline)
              </span>
              <DatePickerPopover
                value={dueDate}
                onChange={setDueDate}
                fullWidth
                placeholder="No due date"
                icon="event"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Start Date
              </span>
              <DatePickerPopover
                value={startDate}
                onChange={setStartDate}
                fullWidth
                placeholder="Not set"
                icon="play_circle"
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Est. Duration (min)
              </span>
              <input
                type="number"
                min={0}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="e.g. 60"
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Recurrence
              </span>
              <CustomDropdown
                value={recurrenceRule}
                options={RECURRENCE_OPTIONS}
                onChange={setRecurrenceRule}
                fullWidth
                ariaLabel="Task recurrence"
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Tags (comma separated)
              </span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g. desktop, release"
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>

          <footer className="mt-2 flex items-center justify-end gap-gutter-sm border-t border-outline-variant pt-gutter-md">
            <button
              type="button"
              onClick={onClose}
              className="twh-btn twh-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="twh-btn twh-btn-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add
              </span>
              <span>{submitting ? 'Creating...' : 'Create Task'}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
