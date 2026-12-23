import { useCallback, useEffect, useState } from 'react';
import {
  formatReminderSummary,
  type ReminderRecord,
  type ReminderTargetType,
} from '../../../shared/reminders';
import { DATA_CHANGED_EVENT, emitDataChanged } from '../../utils/data-sync';
import { ReminderModal } from './ReminderModal';

interface TargetRemindersCardProps {
  targetType: ReminderTargetType;
  targetId: string;
  targetTitle: string;
  parentId?: string | null;
  compact?: boolean;
}

export function TargetRemindersCard({
  targetType,
  targetId,
  targetTitle,
  parentId = null,
  compact = false,
}: TargetRemindersCardProps) {
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReminderRecord | null>(null);

  const load = useCallback(async () => {
    const api = window.twhDesk;
    if (!api || !targetId) return;
    try {
      const list = await api.listRemindersByTarget(targetType, targetId);
      setReminders(list);
    } catch {
      // ignore transient IPC error
    }
  }, [targetType, targetId]);

  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChange);
  }, [load]);

  const handleToggleEnabled = async (r: ReminderRecord) => {
    await window.twhDesk?.updateReminder(r.id, {
      isEnabled: !r.isEnabled,
      ...(r.isCompleted && !r.isEnabled
        ? { isCompleted: false, resetCounter: true }
        : {}),
    });
    emitDataChanged();
  };

  const handleMarkDone = async (r: ReminderRecord) => {
    await window.twhDesk?.updateReminder(r.id, {
      isCompleted: !r.isCompleted,
      isEnabled: r.isCompleted,
    });
    emitDataChanged();
  };

  const handleDelete = async (id: string) => {
    await window.twhDesk?.deleteReminder(id);
    emitDataChanged();
  };

  return (
    <section
      aria-label="Notification Timing"
      className={`rounded-lg border border-outline-variant bg-surface-container flex flex-col gap-3 ${
        compact ? 'p-3.5' : 'p-gutter-xl'
      }`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant pb-2">
        <div className="flex items-center gap-2">
          <span
            className="material-symbols-outlined text-base text-secondary"
            aria-hidden="true"
          >
            notifications_active
          </span>
          <h3 className="font-headline text-title-md text-on-surface">
            Notification Timing
          </h3>
          {reminders.filter((r) => r.isEnabled && !r.isCompleted).length > 0 && (
            <span className="rounded-full bg-secondary/15 border border-secondary/35 px-2 py-0.5 font-mono text-[11px] text-secondary">
              {reminders.filter((r) => r.isEnabled && !r.isCompleted).length} active
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="twh-btn twh-btn-secondary h-8 px-2.5 text-xs"
        >
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            alarm_add
          </span>
          <span>Add Timing</span>
        </button>
      </div>

      {reminders.length === 0 ? (
        <p className="font-body text-xs text-on-surface-variant">
          No custom notification timing set. Add a one-time alert, daily schedule, or recurring reminder until completed.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {reminders.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      r.isCompleted
                        ? 'bg-success'
                        : r.isEnabled
                        ? 'bg-secondary'
                        : 'bg-outline'
                    }`}
                  />
                  <span className="font-mono text-xs text-on-surface truncate">
                    {formatReminderSummary(r)}
                  </span>
                </div>
                {r.note && (
                  <p className="mt-0.5 font-body text-[11px] text-on-surface-variant truncate">
                    {r.note}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title={r.isEnabled && !r.isCompleted ? 'Pause reminder' : 'Activate / re-arm'}
                  onClick={() => void handleToggleEnabled(r)}
                  className={`twh-btn-icon h-7 w-7 ${
                    r.isEnabled && !r.isCompleted ? 'text-secondary' : 'text-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {r.isEnabled && !r.isCompleted ? 'notifications_active' : 'notifications_off'}
                  </span>
                </button>
                <button
                  type="button"
                  title={r.isCompleted ? 'Mark active again' : 'Mark completed / stop'}
                  onClick={() => void handleMarkDone(r)}
                  className={`twh-btn-icon h-7 w-7 ${
                    r.isCompleted ? 'text-success' : 'text-on-surface-variant hover:text-success'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">check_circle</span>
                </button>
                <button
                  type="button"
                  title="Edit timing"
                  onClick={() => {
                    setEditing(r);
                    setModalOpen(true);
                  }}
                  className="twh-btn-icon h-7 w-7"
                >
                  <span className="material-symbols-outlined text-base">edit</span>
                </button>
                <button
                  type="button"
                  title="Delete reminder"
                  onClick={() => void handleDelete(r.id)}
                  className="twh-btn-icon h-7 w-7 hover:text-error"
                >
                  <span className="material-symbols-outlined text-base">delete</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReminderModal
        open={modalOpen}
        targetType={targetType}
        targetId={targetId}
        parentId={parentId}
        targetTitle={targetTitle}
        editingReminder={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />
    </section>
  );
}
