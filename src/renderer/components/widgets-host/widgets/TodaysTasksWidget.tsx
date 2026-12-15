import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TaskPriority, TaskRecord } from '../../../../shared/tasks';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface TodaysTasksWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPriorityColor(priority: TaskPriority): string {
  switch (priority) {
    case 'urgent':
      return '#F87171';
    case 'high':
      return '#FB923C';
    case 'medium':
      return '#FBBF24';
    case 'low':
      return '#34D399';
    case 'none':
      return '#929BB0';
  }
}

export function TodaysTasksWidget({
  settings,
  styleConfig,
}: TodaysTasksWidgetProps) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const maxItems =
    typeof settings.maxItems === 'number' && settings.maxItems > 0
      ? Math.min(20, Math.floor(settings.maxItems))
      : 6;

  const loadTasks = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge unavailable.');
      setLoading(false);
      return;
    }
    try {
      const list = await api.listTasks();
      setTasks(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'tasks' || ev.domain === 'projects') {
        void loadTasks();
      }
    });
    return () => unsub?.();
  }, [loadTasks]);

  const todayIso = getTodayIso();

  const { visibleTasks, completedTodayCount, totalTodayCount } = useMemo(() => {
    const todayRelated = tasks.filter(
      (t) =>
        t.scheduledDate === todayIso ||
        t.dueDate === todayIso ||
        (t.dueDate !== null && t.dueDate < todayIso && t.status !== 'completed') ||
        (t.completedAt !== null && t.completedAt.slice(0, 10) === todayIso)
    );
    const activeToday = todayRelated.filter((t) => t.status !== 'completed');
    const completedToday = todayRelated.filter((t) => t.status === 'completed');

    const fallbackActive =
      activeToday.length > 0
        ? activeToday
        : tasks.filter((t) => t.status !== 'completed');

    return {
      visibleTasks: fallbackActive.slice(0, maxItems),
      completedTodayCount: completedToday.length,
      totalTodayCount: activeToday.length + completedToday.length,
    };
  }, [maxItems, tasks, todayIso]);

  const handleToggle = async (task: TaskRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      if (task.status === 'completed') {
        await api.reopenTask(task.id);
      } else {
        await api.completeTask(task.id);
      }
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    const api = window.twhDesk;
    if (!title || !api || submitting) return;
    setSubmitting(true);
    try {
      await api.createTask({
        title,
        scheduledDate: todayIso,
        priority: 'medium',
      });
      setQuickTitle('');
      await loadTasks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] opacity-75">
        <span className="font-label">My Day Queue</span>
        <span className="font-mono tabular-nums">
          {completedTodayCount}/{totalTodayCount} done
        </span>
      </div>

      <form onSubmit={(e) => void handleQuickAdd(e)} className="flex items-center gap-1.5">
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Add task for today..."
          className="min-w-0 flex-1 rounded border border-white/15 bg-black/25 px-2 py-1 text-[11px] placeholder:opacity-50 focus:outline-none focus:border-white/40"
        />
        <button
          type="submit"
          disabled={submitting || !quickTitle.trim()}
          className="inline-flex h-6 items-center justify-center rounded px-2 text-[11px] font-semibold text-white disabled:opacity-40"
          style={{ backgroundColor: styleConfig.accentColor }}
        >
          Add
        </button>
      </form>

      {error && (
        <div className="rounded border border-error/40 bg-error/15 px-2 py-1 text-[11px] text-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-[11px] opacity-60">
          Loading tasks...
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center opacity-65">
          <span className="material-symbols-outlined text-2xl" aria-hidden="true">
            task_alt
          </span>
          <span className="text-[11px]">All caught up for today</span>
        </div>
      ) : (
        <ul className="flex flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {visibleTasks.map((task) => {
            const isOverdue =
              task.dueDate !== null &&
              task.dueDate < todayIso &&
              task.status !== 'completed';
            return (
              <li
                key={task.id}
                className="flex items-center gap-2 rounded-md border border-white/10 bg-black/20 px-2 py-1.5 hover:bg-white/5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => void handleToggle(task)}
                  aria-label={
                    task.status === 'completed'
                      ? `Reopen ${task.title}`
                      : `Complete ${task.title}`
                  }
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-white/30 hover:border-white/70"
                  style={
                    task.status === 'completed'
                      ? { backgroundColor: '#34D399', borderColor: '#34D399' }
                      : undefined
                  }
                >
                  {task.status === 'completed' && (
                    <span
                      className="material-symbols-outlined text-[11px] text-surface"
                      aria-hidden="true"
                    >
                      check
                    </span>
                  )}
                </button>

                <span
                  className={`min-w-0 flex-1 truncate text-[12px] ${
                    task.status === 'completed' ? 'line-through opacity-55' : ''
                  }`}
                >
                  {task.title}
                </span>

                {isOverdue && (
                  <span className="rounded bg-error/20 px-1 py-0.5 font-mono text-[9px] text-error shrink-0">
                    Due
                  </span>
                )}

                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: getPriorityColor(task.priority) }}
                  title={`Priority: ${task.priority}`}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
