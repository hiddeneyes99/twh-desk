import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  CalendarEventRecord,
  CreateCalendarEventInput,
  UpdateCalendarEventInput,
} from '../../../shared/calendar';
import type { ProjectRecord } from '../../../shared/projects';
import type {
  CreateTaskInput,
  RecurrenceRule,
  TaskPriority,
} from '../../../shared/tasks';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';
import { DatePickerPopover } from '../common/DatePickerPopover';

export type CalendarModalCreateMode = 'event' | 'task';

interface CalendarEventModalProps {
  open: boolean;
  initialDate: string;
  initialStartTime?: string;
  initialMode?: CalendarModalCreateMode;
  editingEvent: CalendarEventRecord | null;
  projects: readonly ProjectRecord[];
  onClose: () => void;
  onCreateEvent: (input: CreateCalendarEventInput) => Promise<void>;
  onUpdateEvent: (id: string, input: UpdateCalendarEventInput) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onCreateScheduledTask: (input: CreateTaskInput) => Promise<void>;
}

const EVENT_COLORS = [
  { value: '#7545F5', label: 'Electric Purple' },
  { value: '#36C5F0', label: 'Cyan' },
  { value: '#34D399', label: 'Emerald' },
  { value: '#FBBF24', label: 'Amber' },
  { value: '#F87171', label: 'Coral' },
  { value: '#A78BFA', label: 'Violet' },
] as const;

const RECURRENCE_OPTIONS: readonly DropdownOption<RecurrenceRule>[] = [
  { value: 'none', label: 'No Repeat', icon: 'event_busy' },
  { value: 'daily', label: 'Daily', icon: 'repeat' },
  { value: 'weekdays', label: 'Weekdays (Mon–Fri)', icon: 'date_range' },
  { value: 'weekly', label: 'Weekly', icon: 'event_repeat' },
  { value: 'monthly', label: 'Monthly', icon: 'calendar_month' },
];

const PRIORITY_OPTIONS: readonly DropdownOption<TaskPriority>[] = [
  { value: 'urgent', label: 'Urgent', dotColor: '#F87171' },
  { value: 'high', label: 'High', dotColor: '#FB923C' },
  { value: 'medium', label: 'Medium', dotColor: '#FBBF24' },
  { value: 'low', label: 'Low', dotColor: '#34D399' },
  { value: 'none', label: 'None', dotColor: '#929BB0' },
];

function extractTimePart(iso: string, fallback: string): string {
  if (iso.length > 10 && iso[10] === 'T') {
    const t = iso.slice(11, 16);
    if (/^\d{2}:\d{2}$/.test(t)) return t;
  }
  return fallback;
}

function nextHourTime(startTime: string): string {
  const [hStr, mStr] = startTime.split(':');
  const h = Number(hStr);
  if (!Number.isFinite(h)) return '10:00';
  const nextH = Math.min(23, h + 1);
  if (nextH === h) return '23:59';
  return `${String(nextH).padStart(2, '0')}:${mStr || '00'}`;
}

export function CalendarEventModal({
  open,
  initialDate,
  initialStartTime = '09:00',
  initialMode = 'event',
  editingEvent,
  projects,
  onClose,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onCreateScheduledTask,
}: CalendarEventModalProps) {
  const isEditing = Boolean(editingEvent);

  const [createMode, setCreateMode] = useState<CalendarModalCreateMode>(initialMode);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(nextHourTime(initialStartTime));
  const [location, setLocation] = useState('');
  const [color, setColor] = useState('#7545F5');
  const [projectId, setProjectId] = useState<string>('');
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('none');

  // Task creation fields (when createMode === 'task')
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteOpen(false);
    setSubmitting(false);
    setDeleting(false);

    if (editingEvent) {
      setCreateMode('event');
      setTitle(editingEvent.title);
      setDescription(editingEvent.description);
      setAllDay(editingEvent.allDay);
      setStartDate(editingEvent.startAt.slice(0, 10));
      setEndDate(editingEvent.endAt.slice(0, 10));
      setStartTime(extractTimePart(editingEvent.startAt, '09:00'));
      setEndTime(extractTimePart(editingEvent.endAt, '10:00'));
      setLocation(editingEvent.location);
      setColor(editingEvent.color || '#7545F5');
      setProjectId(editingEvent.projectId ?? '');
      setRecurrenceRule(editingEvent.recurrenceRule);
    } else {
      setCreateMode(initialMode);
      setTitle('');
      setDescription('');
      setAllDay(false);
      setStartDate(initialDate);
      setEndDate(initialDate);
      setStartTime(initialStartTime);
      setEndTime(nextHourTime(initialStartTime));
      setLocation('');
      setColor('#7545F5');
      setProjectId('');
      setRecurrenceRule('none');
      setPriority('medium');
      setDueDate(null);
      setEstimatedMinutes('');
    }
  }, [editingEvent, initialDate, initialMode, initialStartTime, open]);

  useEffect(() => {
    if (!open || confirmDeleteOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !deleting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteOpen, deleting, onClose, open, submitting]);

  if (!open) return null;

  const projectOptions: DropdownOption[] = [
    { value: '', label: 'No Project', icon: 'folder_off' },
    ...projects.map((p) => ({
      value: p.id,
      label: `${p.iconType === 'emoji' ? `${p.iconValue} ` : ''}${p.name}`,
      icon: p.iconType === 'emoji' ? undefined : 'folder',
    })),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError(
        createMode === 'task'
          ? 'Task title is required.'
          : 'Event title is required.'
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      if (!isEditing && createMode === 'task') {
        const parsedEstimate =
          estimatedMinutes.trim() === '' ? null : Number(estimatedMinutes);
        if (
          parsedEstimate !== null &&
          (!Number.isFinite(parsedEstimate) || parsedEstimate < 0)
        ) {
          setError('Estimated minutes must be 0 or greater.');
          setSubmitting(false);
          return;
        }
        await onCreateScheduledTask({
          title: trimmedTitle,
          description,
          priority,
          status: 'todo',
          scheduledDate: startDate || initialDate,
          dueDate,
          estimatedMinutes: parsedEstimate,
          recurrenceRule,
          projectId: projectId || null,
        });
        onClose();
        return;
      }

      const effectiveStartDate = startDate || initialDate;
      const effectiveEndDate = endDate || effectiveStartDate;
      const startAt = allDay
        ? effectiveStartDate
        : `${effectiveStartDate}T${startTime || '09:00'}:00`;
      const endAt = allDay
        ? effectiveEndDate
        : `${effectiveEndDate}T${endTime || '10:00'}:00`;

      if (endAt < startAt) {
        setError('End date/time cannot be earlier than start date/time.');
        setSubmitting(false);
        return;
      }

      const payload: CreateCalendarEventInput = {
        title: trimmedTitle,
        description,
        startAt,
        endAt,
        allDay,
        location: location.trim(),
        color,
        projectId: projectId || null,
        recurrenceRule,
      };

      if (editingEvent) {
        await onUpdateEvent(editingEvent.id, payload);
      } else {
        await onCreateEvent(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingEvent) return;
    setDeleting(true);
    try {
      await onDeleteEvent(editingEvent.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete event.');
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return createPortal(
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-modal-title"
        className="fixed inset-0 z-[70] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !submitting && !deleting) {
            onClose();
          }
        }}
      >
        <div className="animate-modal-enter w-full max-w-xl rounded-lg border border-outline bg-surface-container p-gutter-xl shadow-2xl max-h-[90vh] overflow-y-auto">
          <header className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <span
                className="material-symbols-outlined text-xl text-secondary"
                aria-hidden="true"
              >
                {isEditing
                  ? 'edit_calendar'
                  : createMode === 'task'
                  ? 'add_task'
                  : 'event'}
              </span>
              <h2
                id="calendar-modal-title"
                className="font-headline text-headline-md text-on-surface"
              >
                {isEditing
                  ? 'Edit Calendar Event'
                  : createMode === 'task'
                  ? 'Schedule Task'
                  : 'New Calendar Event'}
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

          {!isEditing && (
            <div
              role="tablist"
              aria-label="Creation type"
              className="mb-4 grid grid-cols-2 gap-1 rounded-md border border-outline-variant bg-surface-container-low p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={createMode === 'event'}
                onClick={() => setCreateMode('event')}
                className={`flex items-center justify-center gap-1.5 rounded py-1.5 font-label text-label-lg transition-colors ${
                  createMode === 'event'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  event
                </span>
                <span>Calendar Event</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={createMode === 'task'}
                onClick={() => setCreateMode('task')}
                className={`flex items-center justify-center gap-1.5 rounded py-1.5 font-label text-label-lg transition-colors ${
                  createMode === 'task'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  task_alt
                </span>
                <span>Scheduled Task</span>
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            {error && (
              <div
                role="alert"
                className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error"
              >
                {error}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">
                {createMode === 'task' ? 'Task Title *' : 'Event Title *'}
              </span>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  createMode === 'task'
                    ? 'e.g. Finalize calendar sprint review'
                    : 'e.g. Architecture Sync, Deep Work Block...'
                }
                className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
                placeholder="Agenda, notes, or context..."
                className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </label>

            {createMode === 'event' ? (
              <>
                <div className="flex items-center justify-between rounded-md border border-outline-variant bg-surface-container-low px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-base text-secondary"
                      aria-hidden="true"
                    >
                      wb_sunny
                    </span>
                    <span className="font-label text-label-lg text-on-surface">
                      All-day event
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allDay}
                    onClick={() => setAllDay((prev) => !prev)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                      allDay
                        ? 'border-primary bg-primary'
                        : 'border-outline bg-surface-container'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                        allDay ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Start Date
                    </span>
                    <DatePickerPopover
                      value={startDate}
                      onChange={(iso) => {
                        if (!iso) return;
                        setStartDate(iso);
                        if (endDate < iso) setEndDate(iso);
                      }}
                      fullWidth
                      ariaLabel="Start date"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      End Date
                    </span>
                    <DatePickerPopover
                      value={endDate}
                      onChange={(iso) => {
                        if (iso) setEndDate(iso);
                      }}
                      fullWidth
                      ariaLabel="End date"
                    />
                  </div>

                  {!allDay && (
                    <>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-sm text-on-surface-variant">
                          Start Time
                        </span>
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-sm text-on-surface-variant">
                          End Time
                        </span>
                        <input
                          type="time"
                          value={endTime}
                          onChange={(e) => setEndTime(e.target.value)}
                          className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </label>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Location
                    </span>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Room, Desk, or URL"
                      className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Recurrence
                    </span>
                    <CustomDropdown
                      value={recurrenceRule}
                      options={RECURRENCE_OPTIONS}
                      onChange={setRecurrenceRule}
                      fullWidth
                      ariaLabel="Event recurrence"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Linked Project
                    </span>
                    <CustomDropdown
                      value={projectId}
                      options={projectOptions}
                      onChange={setProjectId}
                      fullWidth
                      ariaLabel="Linked project"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Color Tag
                    </span>
                    <div className="flex h-9 items-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-3">
                      {EVENT_COLORS.map((swatch) => {
                        const active =
                          color.toUpperCase() === swatch.value.toUpperCase();
                        return (
                          <button
                            key={swatch.value}
                            type="button"
                            onClick={() => setColor(swatch.value)}
                            aria-label={swatch.label}
                            title={swatch.label}
                            className={`h-5 w-5 rounded-full transition-transform ${
                              active
                                ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-surface-container-low'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: swatch.value }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Scheduled Date (Work On)
                  </span>
                  <DatePickerPopover
                    value={startDate}
                    onChange={(iso) => {
                      if (iso) setStartDate(iso);
                    }}
                    fullWidth
                    ariaLabel="Task scheduled date"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Due Date (Deadline)
                  </span>
                  <DatePickerPopover
                    value={dueDate}
                    onChange={setDueDate}
                    placeholder="Optional deadline"
                    fullWidth
                    ariaLabel="Task due date"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Priority
                  </span>
                  <CustomDropdown
                    value={priority}
                    options={PRIORITY_OPTIONS}
                    onChange={setPriority}
                    fullWidth
                    ariaLabel="Task priority"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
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

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Estimated Minutes
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(e.target.value)}
                    placeholder="e.g. 45"
                    className="h-9 rounded-md border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-1.5">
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
              </div>
            )}

            <footer className="mt-2 flex items-center justify-between gap-gutter-sm border-t border-outline-variant pt-3">
              <div>
                {isEditing && (
                  <button
                    type="button"
                    disabled={submitting || deleting}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="twh-btn twh-btn-danger"
                  >
                    <span
                      className="material-symbols-outlined text-base"
                      aria-hidden="true"
                    >
                      delete
                    </span>
                    <span>Delete Event</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={submitting || deleting}
                  onClick={onClose}
                  className="twh-btn twh-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || deleting}
                  className="twh-btn twh-btn-primary"
                >
                  <span
                    className="material-symbols-outlined text-base"
                    aria-hidden="true"
                  >
                    {isEditing ? 'save' : 'add'}
                  </span>
                  <span>
                    {submitting
                      ? 'Saving...'
                      : isEditing
                      ? 'Save Changes'
                      : createMode === 'task'
                      ? 'Schedule Task'
                      : 'Create Event'}
                  </span>
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Calendar Event"
        message={`Permanently delete "${editingEvent?.title ?? ''}"? This removes any linked tags or references to this event.`}
        confirmLabel="Delete"
        variant="danger"
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>,
    document.body
  );
}
