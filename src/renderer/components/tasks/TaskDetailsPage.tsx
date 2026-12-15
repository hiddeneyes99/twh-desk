import { useEffect, useState } from 'react';
import type {
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  UpdateTaskInput,
} from '../../../shared/tasks';
import {
  formatCompletedTimestamp,
  getPriorityBadgeClasses,
  getPriorityLabel,
} from './task-utils';

interface TaskDetailsPageProps {
  task: TaskRecord;
  onBack: () => void;
  onUpdate: (id: string, input: UpdateTaskInput) => Promise<void>;
  onComplete: (id: string) => Promise<void>;
  onReopen: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (subtaskId: string) => Promise<void>;
  onDeleteSubtask: (subtaskId: string) => Promise<void>;
}

export function TaskDetailsPage({
  task,
  onBack,
  onUpdate,
  onComplete,
  onReopen,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskDetailsPageProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate ?? '');
  const [startDate, setStartDate] = useState(task.startDate ?? '');
  const [scheduledDate, setScheduledDate] = useState(task.scheduledDate ?? '');
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task.estimatedMinutes !== null ? String(task.estimatedMinutes) : ''
  );
  const [actualMinutes, setActualMinutes] = useState(String(task.actualMinutes));
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>(
    task.recurrenceRule
  );
  const [category, setCategory] = useState(task.category);
  const [tagsText, setTagsText] = useState(task.tags.join(', '));
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setStatus(task.status);
    setPriority(task.priority);
    setDueDate(task.dueDate ?? '');
    setStartDate(task.startDate ?? '');
    setScheduledDate(task.scheduledDate ?? '');
    setEstimatedMinutes(
      task.estimatedMinutes !== null ? String(task.estimatedMinutes) : ''
    );
    setActualMinutes(String(task.actualMinutes));
    setRecurrenceRule(task.recurrenceRule);
    setCategory(task.category);
    setTagsText(task.tags.join(', '));
  }, [task]);

  const isCompleted = task.status === 'completed';
  const doneSubs = task.subtasks.filter((s) => s.isCompleted).length;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Task title cannot be empty.');
      return;
    }

    const est = estimatedMinutes.trim() === '' ? null : Number(estimatedMinutes);
    const act = actualMinutes.trim() === '' ? 0 : Number(actualMinutes);
    if ((est !== null && est < 0) || act < 0) {
      setError('Durations cannot be negative.');
      return;
    }

    setError(null);
    setSaving(true);
    setSaveFeedback(null);
    try {
      await onUpdate(task.id, {
        title: trimmed,
        description,
        status,
        priority,
        dueDate: dueDate || null,
        startDate: startDate || null,
        scheduledDate: scheduledDate || null,
        estimatedMinutes: est,
        actualMinutes: act,
        recurrenceRule,
        category,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setSaveFeedback('Saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    await onAddSubtask(task.id, trimmed);
    setNewSubtaskTitle('');
  };

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center gap-2 rounded border border-outline bg-surface-container px-3.5 font-label text-label-lg text-on-surface hover:bg-surface-container-high"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            arrow_back
          </span>
          Back to My Tasks
        </button>

        <div className="flex items-center gap-gutter-sm">
          {isCompleted ? (
            <>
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
              <button
                type="button"
                onClick={() => void onReopen(task.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface-container px-4 font-label text-label-lg text-on-surface hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  replay
                </span>
                Reopen Task
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void onComplete(task.id)}
              className="inline-flex h-9 items-center gap-2 rounded bg-success px-4 font-label text-label-lg text-on-success hover:opacity-90"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                check_circle
              </span>
              Mark Completed
            </button>
          )}

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded border border-error/40 bg-error/15 px-3.5 font-label text-label-lg text-error hover:bg-error hover:text-on-error"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                delete
              </span>
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void onDelete(task.id)}
                className="inline-flex h-9 items-center rounded bg-error px-3 font-label text-label-sm text-on-error"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-9 items-center rounded border border-outline bg-surface-container px-2.5 font-label text-label-sm text-on-surface"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-error/40 bg-error/15 p-3 font-body text-body-sm text-error">
          {error}
        </div>
      )}

      <div className="grid grid-cols-12 gap-gutter-lg items-start">
        {/* Left Main Editor (8 cols) */}
        <form
          onSubmit={handleSave}
          className="col-span-12 lg:col-span-8 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-label text-label-sm ${getPriorityBadgeClasses(
                priority
              )}`}
            >
              {getPriorityLabel(priority)} Priority
            </span>
            {saveFeedback && (
              <span className="font-label text-label-sm text-success">
                ✓ {saveFeedback}
              </span>
            )}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">
              Title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-headline text-headline-md text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-on-surface-variant">
              Description (Markdown supported)
            </span>
            <textarea
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add detailed notes, checklists, or context..."
              className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
          </label>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-2 rounded bg-primary px-5 font-label text-label-lg text-on-primary hover:bg-primary/90 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                save
              </span>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>

          {/* Subtasks Section */}
          <div className="mt-2 border-t border-outline-variant pt-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-lg text-tertiary" aria-hidden="true">
                  checklist
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">
                  Subtasks
                </h3>
              </div>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {doneSubs} / {task.subtasks.length}
              </span>
            </header>

            {task.subtasks.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {task.subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2"
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={sub.isCompleted}
                        onChange={() => void onToggleSubtask(sub.id)}
                        className="h-4 w-4 accent-primary cursor-pointer"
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
                    <button
                      type="button"
                      onClick={() => void onDeleteSubtask(sub.id)}
                      aria-label={`Delete subtask ${sub.title}`}
                      className="text-on-surface-variant hover:text-error"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddSubtask(e);
                  }
                }}
                placeholder="Add a subtask..."
                className="flex-1 rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={(e) => void handleAddSubtask(e)}
                className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface-container-high px-3 font-label text-label-sm text-on-surface hover:border-secondary/50"
              >
                + Add Subtask
              </button>
            </div>
          </div>
        </form>

        {/* Right Properties Sidebar (4 cols) */}
        <aside className="col-span-12 lg:col-span-4 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md">
          <h3 className="font-headline text-title-lg text-on-surface">
            Task Properties
          </h3>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Status
            </span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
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
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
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
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Scheduled Date (Planned)
            </span>
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Due Date (Deadline)
            </span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Est. (min)
              </span>
              <input
                type="number"
                min={0}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Actual (min)
              </span>
              <input
                type="number"
                min={0}
                value={actualMinutes}
                onChange={(e) => setActualMinutes(e.target.value)}
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Recurrence
            </span>
            <select
              value={recurrenceRule}
              onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            >
              <option value="none">No Repeat</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Category
            </span>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Tags (comma separated)
            </span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </label>
        </aside>
      </div>
    </div>
  );
}
