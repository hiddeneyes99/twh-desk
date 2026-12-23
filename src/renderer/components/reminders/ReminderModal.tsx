import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  formatReminderSummary,
  getDefaultReminderTime,
  type CreateReminderInput,
  type ReminderFrequency,
  type ReminderRecord,
  type ReminderStopRule,
  type ReminderTargetType,
} from '../../../shared/reminders';
import { emitDataChanged } from '../../utils/data-sync';
import { DatePicker } from '../common/DatePicker';
import { TimePicker } from '../common/TimePicker';

export interface ReminderDraft {
  enabled: boolean;
  frequency: ReminderFrequency;
  remindDate: string;
  remindTime: string;
  repeatIntervalMinutes: number;
  stopRule: ReminderStopRule;
  maxCount: number;
  note: string;
}

export function createDefaultReminderDraft(offsetMinutes = 30): ReminderDraft {
  const { remindDate, remindTime } = getDefaultReminderTime(offsetMinutes);
  return {
    enabled: false,
    frequency: 'once',
    remindDate,
    remindTime,
    repeatIntervalMinutes: 30,
    stopRule: 'once',
    maxCount: 3,
    note: '',
  };
}

export function draftToCreateReminderInput(
  draft: ReminderDraft,
  target: {
    targetType: ReminderTargetType;
    targetId: string;
    parentId?: string | null;
    title: string;
  }
): CreateReminderInput {
  return {
    targetType: target.targetType,
    targetId: target.targetId,
    parentId: target.parentId ?? null,
    title: target.title,
    note: draft.note.trim(),
    frequency: draft.frequency,
    remindDate: draft.remindDate,
    remindTime: draft.remindTime,
    repeatIntervalMinutes: draft.repeatIntervalMinutes,
    stopRule: draft.stopRule,
    maxCount:
      draft.stopRule === 'count'
        ? Math.max(1, draft.maxCount)
        : draft.stopRule === 'once'
        ? 1
        : null,
    isEnabled: true,
  };
}

interface ReminderFormFieldsProps {
  frequency: ReminderFrequency;
  onFrequencyChange: (v: ReminderFrequency) => void;
  remindDate: string;
  onRemindDateChange: (v: string) => void;
  remindTime: string;
  onRemindTimeChange: (v: string) => void;
  stopRule: ReminderStopRule;
  onStopRuleChange: (v: ReminderStopRule) => void;
  maxCount: number;
  onMaxCountChange: (v: number) => void;
  repeatIntervalMinutes: number;
  onRepeatIntervalMinutesChange: (v: number) => void;
  note: string;
  onNoteChange: (v: string) => void;
  targetType: ReminderTargetType;
}

export function ReminderFormFields({
  frequency,
  onFrequencyChange,
  remindDate,
  onRemindDateChange,
  remindTime,
  onRemindTimeChange,
  stopRule,
  onStopRuleChange,
  maxCount,
  onMaxCountChange,
  repeatIntervalMinutes,
  onRepeatIntervalMinutesChange,
  note,
  onNoteChange,
  targetType,
}: ReminderFormFieldsProps) {
  const showGapPicker =
    frequency === 'interval' ||
    (frequency === 'once' &&
      (stopRule === 'count' || stopRule === 'until_completed' || stopRule === 'forever'));

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Trigger Mode */}
      <div className="flex flex-col gap-1.5">
        <span className="font-label text-label-sm text-on-surface-variant">
          Schedule Type
        </span>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'once', label: 'Exact Time', icon: 'schedule' },
              { id: 'daily', label: 'Daily', icon: 'today' },
              { id: 'interval', label: 'Every X Mins', icon: 'autorenew' },
            ] as const
          ).map((item) => {
            const active = frequency === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onFrequencyChange(item.id);
                  if (item.id !== 'once' && stopRule === 'once') {
                    onStopRuleChange('until_completed');
                  }
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 font-label text-label-sm transition-colors ${
                  active
                    ? 'border-primary bg-primary/20 text-secondary'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Date + Time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">
            {frequency === 'daily' ? 'Start Date' : 'Notification Date'}
          </span>
          <DatePicker
            value={remindDate}
            fullWidth
            allowClear={false}
            onChange={(d) => onRemindDateChange(d || remindDate)}
            ariaLabel="Notification Date"
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-on-surface-variant">
            {frequency === 'daily' ? 'Daily Time' : 'Notification Time'}
          </span>
          <TimePicker
            value={remindTime}
            fullWidth
            onChange={onRemindTimeChange}
            ariaLabel="Notification Time"
          />
        </div>
      </div>

      {/* 3. Repeat / Stop Condition */}
      <div className="flex flex-col gap-1.5">
        <span className="font-label text-label-sm text-on-surface-variant">
          How Many Times / When to Stop
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ...(frequency === 'once'
                ? [
                    {
                      id: 'once' as const,
                      label: '1 Time Only',
                      desc: 'Single alert at chosen time',
                    },
                  ]
                : []),
              {
                id: 'until_completed' as const,
                label: 'Until Completed',
                desc:
                  targetType === 'note'
                    ? 'Repeats until marked done'
                    : 'Auto-stops when completed',
              },
              {
                id: 'count' as const,
                label: 'Set Repeat Count',
                desc: 'Notify exact number of times',
              },
              {
                id: 'forever' as const,
                label: 'Ongoing',
                desc: 'Keep alerting until turned off',
              },
            ] satisfies Array<{ id: ReminderStopRule; label: string; desc: string }>
          ).map((rule) => {
            const active = stopRule === rule.id;
            return (
              <button
                key={rule.id}
                type="button"
                onClick={() => onStopRuleChange(rule.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-primary bg-primary/15 text-on-surface'
                    : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <div className="font-label text-label-sm text-on-surface">
                  {rule.label}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">
                  {rule.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Count + Repeat Interval Controls */}
      {(stopRule === 'count' || showGapPicker) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-3">
          {stopRule === 'count' && (
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                Total Notifications
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[2, 3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onMaxCountChange(n)}
                    className={`h-8 min-w-[34px] rounded-md border px-2 font-mono text-xs transition-colors ${
                      maxCount === n
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {n}×
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={maxCount}
                  onChange={(e) =>
                    onMaxCountChange(Math.max(1, Number(e.target.value) || 1))
                  }
                  aria-label="Custom repeat count"
                  className="h-8 w-16 rounded-md border border-outline-variant bg-surface-container px-2 text-center font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}

          {showGapPicker && (
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-on-surface-variant">
                {frequency === 'once' ? 'Follow-up Gap (mins)' : 'Repeat Every (mins)'}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[10, 15, 30, 60, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onRepeatIntervalMinutesChange(m)}
                    className={`h-8 rounded-md border px-2 font-mono text-xs transition-colors ${
                      repeatIntervalMinutes === m
                        ? 'border-secondary bg-secondary/20 text-secondary'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {m >= 60 ? `${m / 60}h` : `${m}m`}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={repeatIntervalMinutes}
                  onChange={(e) =>
                    onRepeatIntervalMinutesChange(
                      Math.max(1, Math.min(1440, Number(e.target.value) || 15))
                    )
                  }
                  aria-label="Custom interval minutes"
                  className="h-8 w-16 rounded-md border border-outline-variant bg-surface-container px-2 text-center font-mono text-xs text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Custom Message */}
      <label className="flex flex-col gap-1">
        <span className="font-label text-label-sm text-on-surface-variant">
          Custom Reminder Message (Optional)
        </span>
        <input
          type="text"
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="e.g. Check test build or follow up with team"
          className="h-9 rounded-lg border border-outline-variant bg-surface-container-low px-3 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
        />
      </label>
    </div>
  );
}

interface ReminderModalProps {
  open: boolean;
  targetType: ReminderTargetType;
  targetId: string;
  parentId?: string | null;
  targetTitle: string;
  editingReminder?: ReminderRecord | null;
  onClose: () => void;
  onSaved?: (reminder: ReminderRecord) => void;
}

export function ReminderModal({
  open,
  targetType,
  targetId,
  parentId = null,
  targetTitle,
  editingReminder = null,
  onClose,
  onSaved,
}: ReminderModalProps) {
  const [frequency, setFrequency] = useState<ReminderFrequency>('once');
  const [remindDate, setRemindDate] = useState('');
  const [remindTime, setRemindTime] = useState('');
  const [stopRule, setStopRule] = useState<ReminderStopRule>('once');
  const [maxCount, setMaxCount] = useState(3);
  const [repeatIntervalMinutes, setRepeatIntervalMinutes] = useState(30);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingReminder) {
      setFrequency(editingReminder.frequency);
      setRemindDate(editingReminder.remindDate);
      setRemindTime(editingReminder.remindTime);
      setStopRule(editingReminder.stopRule);
      setMaxCount(editingReminder.maxCount ?? 3);
      setRepeatIntervalMinutes(editingReminder.repeatIntervalMinutes);
      setNote(editingReminder.note);
    } else {
      const def = getDefaultReminderTime(30);
      setFrequency('once');
      setRemindDate(def.remindDate);
      setRemindTime(def.remindTime);
      setStopRule('once');
      setMaxCount(3);
      setRepeatIntervalMinutes(30);
      setNote('');
    }
  }, [open, editingReminder]);

  if (!open) return null;

  const targetBadge =
    targetType === 'subtask'
      ? 'Subtask'
      : targetType === 'project'
      ? 'Project'
      : targetType === 'note'
      ? 'Note'
      : 'Task';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    if (!api) return;
    setSaving(true);
    setError('');
    try {
      let saved: ReminderRecord;
      if (editingReminder) {
        saved = await api.updateReminder(editingReminder.id, {
          title: targetTitle,
          note: note.trim(),
          frequency,
          remindDate,
          remindTime,
          repeatIntervalMinutes,
          stopRule,
          maxCount:
            stopRule === 'count' ? Math.max(1, maxCount) : stopRule === 'once' ? 1 : null,
          isEnabled: true,
          isCompleted: false,
          resetCounter: true,
        });
      } else {
        saved = await api.createReminder({
          targetType,
          targetId,
          parentId,
          title: targetTitle,
          note: note.trim(),
          frequency,
          remindDate,
          remindTime,
          repeatIntervalMinutes,
          stopRule,
          maxCount:
            stopRule === 'count' ? Math.max(1, maxCount) : stopRule === 'once' ? 1 : null,
          isEnabled: true,
        });
      }
      emitDataChanged();
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
      className="fixed inset-0 z-[80] overflow-y-auto flex bg-black/65 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-enter m-auto w-full max-w-lg max-h-[calc(100vh-2rem)] rounded-xl border border-outline bg-surface-container shadow-2xl shadow-primary/25 flex flex-col overflow-hidden">
        <header className="shrink-0 flex items-center justify-between border-b border-outline-variant px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-secondary/35 bg-secondary/15 text-secondary">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                notifications_active
              </span>
            </span>
            <div className="min-w-0">
              <h2
                id="reminder-modal-title"
                className="font-headline text-title-lg text-on-surface truncate"
              >
                {editingReminder ? 'Edit Notification Timing' : 'Set Notification Timing'}
              </h2>
              <p className="font-body text-xs text-on-surface-variant truncate">
                {targetBadge}: {targetTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder modal"
            className="twh-btn-icon h-8 w-8 shrink-0"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 flex flex-col gap-4">
            {error && (
              <div className="rounded-md border border-error/40 bg-error/15 px-3 py-2 font-body text-body-sm text-error">
                {error}
              </div>
            )}

            <ReminderFormFields
              frequency={frequency}
              onFrequencyChange={setFrequency}
              remindDate={remindDate}
              onRemindDateChange={setRemindDate}
              remindTime={remindTime}
              onRemindTimeChange={setRemindTime}
              stopRule={stopRule}
              onStopRuleChange={setStopRule}
              maxCount={maxCount}
              onMaxCountChange={setMaxCount}
              repeatIntervalMinutes={repeatIntervalMinutes}
              onRepeatIntervalMinutesChange={setRepeatIntervalMinutes}
              note={note}
              onNoteChange={setNote}
              targetType={targetType}
            />

            {editingReminder && (
              <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-xs text-on-surface-variant">
                Current Status: {formatReminderSummary(editingReminder)}
              </div>
            )}
          </div>

          <footer className="shrink-0 flex items-center justify-end gap-2 border-t border-outline-variant bg-surface-container px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="twh-btn twh-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="twh-btn twh-btn-primary"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                alarm_on
              </span>
              <span>
                {saving
                  ? 'Saving...'
                  : editingReminder
                  ? 'Update Timing'
                  : 'Save Notification'}
              </span>
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
