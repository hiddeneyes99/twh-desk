import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectRecord } from '../../../shared/projects';
import type {
  CreateTaskInput,
  RecurrenceRule,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../../shared/tasks';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { useAppSettings } from '../../contexts/SettingsContext';
import { emitDataChanged } from '../../utils/data-sync';
import {
  ReminderFormFields,
  createDefaultReminderDraft,
  draftToCreateReminderInput,
  type ReminderDraft,
} from '../reminders/ReminderModal';
import { DatePicker } from '../common/DatePicker';
import {
  PRIORITY_OPTIONS,
  RECURRENCE_OPTIONS,
  STATUS_OPTIONS,
  buildCategoryOptions,
  formatCompactDate,
  getTodayIso,
  parseDurationInput,
  saveCustomCategory,
} from './task-utils';

interface TaskCreateModalProps {
  open: boolean;
  defaultStatus?: TaskStatus;
  defaultScheduledDate?: string | null;
  defaultProjectId?: string | null;
  availableCategories?: readonly string[];
  availableProjects?: readonly ProjectRecord[];
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<TaskRecord | void>;
}

export function TaskCreateModal({
  open,
  defaultStatus = 'todo',
  defaultScheduledDate = null,
  defaultProjectId = null,
  availableCategories = [],
  availableProjects,
  onClose,
  onCreate,
}: TaskCreateModalProps) {
  const { settings } = useAppSettings();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(
    settings.tasks.defaultPriority ?? 'medium'
  );
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [category, setCategory] = useState('My Day');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [scheduledDate, setScheduledDate] = useState(
    defaultScheduledDate ?? getTodayIso()
  );
  const [dueDate, setDueDate] = useState('');
  const [estDurationText, setEstDurationText] = useState(() => {
    const mins = settings.tasks.defaultDurationMinutes || 45;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  });
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('none');
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [fetchedProjects, setFetchedProjects] = useState<ProjectRecord[]>([]);
  const [categoryTick, setCategoryTick] = useState(0);

  const projectOptions = useMemo<DropdownOption<string>[]>(() => {
    const source = availableProjects ?? fetchedProjects;
    return [
      { value: '', label: 'No Project', icon: 'folder_off' },
      ...source.map((p) => ({
        value: p.id,
        label: p.name,
        icon: p.iconType === 'icon' ? p.iconValue : 'folder_special',
      })),
    ];
  }, [availableProjects, fetchedProjects]);

  const categoryOptions = useMemo(() => {
    void categoryTick;
    return buildCategoryOptions(availableCategories);
  }, [availableCategories, categoryTick]);
  const [tagsText, setTagsText] = useState('');
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft>(() =>
    createDefaultReminderDraft(30)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(defaultStatus);
    setPriority(settings.tasks.defaultPriority ?? 'medium');
    const mins = settings.tasks.defaultDurationMinutes || 45;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    setEstDurationText(h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`);
    setProjectId(defaultProjectId ?? '');
    setScheduledDate(defaultScheduledDate ?? getTodayIso());
    if (defaultScheduledDate && !dueDate) {
      setDueDate(defaultScheduledDate);
    }
    if (!availableProjects) {
      void window.twhDesk?.listProjects().then(setFetchedProjects).catch(() => {});
    }
    setReminderDraft(createDefaultReminderDraft(30));
    setError(null);
  }, [open, defaultStatus, defaultScheduledDate, defaultProjectId, availableProjects]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeStatusOptions = STATUS_OPTIONS.filter(
    (o) => o.value !== 'completed'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Task title is required.');
      return;
    }

    const parsedEstimate = parseDurationInput(estDurationText);
    if (estDurationText.trim() !== '' && parsedEstimate === null) {
      setError('Enter duration like "1h 30m" or "45".');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const created = await onCreate({
        title: trimmedTitle,
        description,
        priority,
        status,
        category,
        startDate: startDate || null,
        scheduledDate: scheduledDate || null,
        dueDate: dueDate || null,
        estimatedMinutes: parsedEstimate,
        recurrenceRule,
        projectId: projectId || null,
        tags,
      });

      if (reminderDraft.enabled && created?.id) {
        await window.twhDesk?.createReminder(
          draftToCreateReminderInput(reminderDraft, {
            targetType: 'task',
            targetId: created.id,
            title: created.title,
          })
        );
        emitDataChanged();
      }

      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategory('My Day');
      setDueDate('');
      setEstDurationText('1h 00m');
      setRecurrenceRule('none');
      setTagsText('');
      setReminderDraft(createDefaultReminderDraft(30));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto flex bg-surface/80 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter m-auto w-full max-w-lg max-h-[calc(100vh-2rem)] rounded-lg border border-outline bg-surface-container shadow-2xl shadow-primary/20 flex flex-col overflow-hidden">
        <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-xl text-primary"
              aria-hidden="true"
            >
              add_task
            </span>
            <h2
              id="task-modal-title"
              data-design-text-token="headline-md"
              className="font-headline text-headline-md text-on-surface"
            >
              Create New Task
            </h2>
            {defaultScheduledDate && (
              <span className="rounded-full border border-secondary/30 bg-primary/15 px-2.5 py-0.5 font-mono text-mono-sm text-secondary">
                {formatCompactDate(defaultScheduledDate)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="twh-btn-icon h-8 w-8"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col gap-gutter-md">
            {error && (
              <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
                {error}
              </div>
            )}

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Task Title
            </span>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Finalize TWH Desk release notes"
              className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">
              Description
            </span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add context or acceptance criteria..."
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Priority
              </span>
              <CustomDropdown
                value={priority}
                options={PRIORITY_OPTIONS}
                fullWidth
                ariaLabel="Priority"
                onChange={setPriority}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Status
              </span>
              <CustomDropdown
                value={status}
                options={activeStatusOptions}
                fullWidth
                ariaLabel="Status"
                onChange={setStatus}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Category
              </span>
              <CustomDropdown
                value={category}
                options={categoryOptions}
                fullWidth
                ariaLabel="Category"
                onChange={setCategory}
                createLabel="Create category"
                createPlaceholder="New category..."
                onCreateOption={(label) => {
                  const saved = saveCustomCategory(label);
                  if (saved) {
                    setCategoryTick((n) => n + 1);
                    setCategory(saved);
                  }
                }}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Recurrence
              </span>
              <CustomDropdown
                value={recurrenceRule}
                options={RECURRENCE_OPTIONS}
                fullWidth
                ariaLabel="Recurrence"
                onChange={setRecurrenceRule}
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Start Date
              </span>
              <DatePicker
                value={startDate}
                onChange={setStartDate}
                ariaLabel="Start Date"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Scheduled Date
              </span>
              <DatePicker
                value={scheduledDate}
                onChange={setScheduledDate}
                ariaLabel="Scheduled Date"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Due Date
              </span>
              <DatePicker
                value={dueDate}
                onChange={setDueDate}
                ariaLabel="Due Date"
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
                placeholder="1h 30m"
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-gutter-md">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Linked Project
              </span>
              <CustomDropdown
                value={projectId}
                options={projectOptions}
                fullWidth
                ariaLabel="Linked Project"
                onChange={setProjectId}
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
                placeholder="desktop, release"
                className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </label>
          </div>

            {/* Notification Timing Section */}
            <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-base text-secondary" aria-hidden="true">
                    notifications_active
                  </span>
                  <span className="font-label text-label-sm text-on-surface">
                    Notification Timing
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setReminderDraft((d) => ({ ...d, enabled: !d.enabled }))
                  }
                  className={`twh-btn h-7 px-2.5 text-xs ${
                    reminderDraft.enabled ? 'twh-btn-primary' : 'twh-btn-secondary'
                  }`}
                >
                  {reminderDraft.enabled ? 'Enabled' : '+ Set Timing'}
                </button>
              </div>
              {reminderDraft.enabled && (
                <ReminderFormFields
                  frequency={reminderDraft.frequency}
                  onFrequencyChange={(v) =>
                    setReminderDraft((d) => ({ ...d, frequency: v }))
                  }
                  remindDate={reminderDraft.remindDate}
                  onRemindDateChange={(v) =>
                    setReminderDraft((d) => ({ ...d, remindDate: v }))
                  }
                  remindTime={reminderDraft.remindTime}
                  onRemindTimeChange={(v) =>
                    setReminderDraft((d) => ({ ...d, remindTime: v }))
                  }
                  stopRule={reminderDraft.stopRule}
                  onStopRuleChange={(v) =>
                    setReminderDraft((d) => ({ ...d, stopRule: v }))
                  }
                  maxCount={reminderDraft.maxCount}
                  onMaxCountChange={(v) =>
                    setReminderDraft((d) => ({ ...d, maxCount: v }))
                  }
                  repeatIntervalMinutes={reminderDraft.repeatIntervalMinutes}
                  onRepeatIntervalMinutesChange={(v) =>
                    setReminderDraft((d) => ({ ...d, repeatIntervalMinutes: v }))
                  }
                  note={reminderDraft.note}
                  onNoteChange={(v) =>
                    setReminderDraft((d) => ({ ...d, note: v }))
                  }
                  targetType="task"
                />
              )}
            </div>
          </div>

          <footer className="shrink-0 flex items-center justify-end gap-gutter-sm border-t border-outline-variant bg-surface-container px-6 py-4">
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
              {submitting ? 'Creating...' : 'Create Task'}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
