import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { TaskPriority, TaskStatus } from '../../../shared/tasks';
import type { WatchFont } from './Clock3DWidget';

export type TasksFaceId = 'checklist' | 'timeline' | 'kanban' | 'pills';

export const TASKS_FACES: { id: TasksFaceId; label: string }[] = [
  { id: 'checklist', label: 'Minimal Checklist' },
  { id: 'timeline', label: 'Timeline Queue' },
  { id: 'kanban', label: 'Kanban Strip' },
  { id: 'pills', label: 'Floating Pills' },
];

export function normalizeTasksStyle(style?: string): TasksFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('timeline') || s.includes('neon')) return 'timeline';
  if (s.includes('kanban') || s.includes('minimal')) return 'kanban';
  if (s.includes('pill') || s.includes('midnight')) return 'pills';
  return 'checklist';
}

export interface TasksWidgetItem {
  id: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string | null;
  scheduledDate?: string | null;
}

interface TasksWidgetProps {
  tasks: TasksWidgetItem[];
  todayKey: string;
  onCompleteTask?: (taskId: string) => void;
  onQuickAddTask?: (title: string) => Promise<void> | void;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showQuickAdd?: boolean;
  showFilters?: boolean;
  showPriority?: boolean;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
  opacity?: number;
  radius?: number;
}

const FONT_STACK: Record<WatchFont, string> = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  display: "'Mulish', system-ui, sans-serif",
  mono: "'Spline Sans Mono', ui-monospace, monospace",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Mulish', system-ui, sans-serif",
};

function priorityColor(priority: TaskPriority): string {
  if (priority === 'urgent') return '#FB7185';
  if (priority === 'high') return '#F59E0B';
  if (priority === 'medium') return '#38BDF8';
  return '#94A3B8';
}

export function TasksWidget({
  tasks,
  todayKey,
  onCompleteTask,
  onQuickAddTask,
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  showQuickAdd = true,
  showFilters = true,
  showPriority = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 88,
  radius = 18,
}: TasksWidgetProps) {
  const [face, setFace] = useState<TasksFaceId>(() =>
    normalizeTasksStyle(initialStyle)
  );
  const [filterMode, setFilterMode] = useState<'today' | 'all' | 'priority'>(
    'today'
  );
  const [adding, setAdding] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 250 : 340,
    h: compact ? 165 : 220,
  });

  useEffect(() => {
    setFace(normalizeTasksStyle(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeFont = FONT_STACK[font] ?? FONT_STACK.sans;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const effectiveAccent =
    dialColor1 && dialColor1.toLowerCase() !== '#ffffff' ? dialColor1 : accent;

  const alpha = Math.max(0.28, Math.min(0.96, opacity / 100));
  const surfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(145deg, ${c1}, ${c2})`
            : c1.toLowerCase() === '#ffffff'
            ? `rgba(15, 23, 42, ${Math.max(0.82, alpha)})`
            : c1,
          border: '1px solid rgba(255,255,255,0.22)',
          borderRadius: `${radius}px`,
          boxShadow: '0 8px 24px rgba(0,0,0,0.42)',
        }
      : {
          background: isNeutralClear
            ? 'linear-gradient(145deg, rgba(255,255,255,0.12) 0%, rgba(15,23,42,0.32) 100%)'
            : `linear-gradient(145deg, ${c1}33 0%, ${c2}1f 100%)`,
          border: isNeutralClear
            ? '1px solid rgba(255,255,255,0.26)'
            : `1px solid ${c1}75`,
          borderRadius: `${radius}px`,
          backdropFilter: 'blur(10px) saturate(160%)',
          WebkitBackdropFilter: 'blur(10px) saturate(160%)',
          boxShadow:
            'inset 0 1px 2px rgba(255,255,255,0.35), 0 8px 22px rgba(0,0,0,0.28)',
        };

  const pillSurfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(135deg, ${c1}, ${c2})`
            : c1.toLowerCase() === '#ffffff'
            ? 'rgba(15, 23, 42, 0.88)'
            : c1,
          border: '1px solid rgba(255,255,255,0.24)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
        }
      : {
          background: isNeutralClear
            ? 'rgba(15, 23, 42, 0.42)'
            : `linear-gradient(135deg, ${c1}44, ${c2}28)`,
          border: isNeutralClear
            ? '1px solid rgba(255,255,255,0.32)'
            : `1px solid ${c1}80`,
          backdropFilter: 'blur(10px) saturate(160%)',
          WebkitBackdropFilter: 'blur(10px) saturate(160%)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.24)',
        };

  const filteredTasks = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'completed');
    if (filterMode === 'today') {
      const todayList = active.filter(
        (t) =>
          t.dueDate?.slice(0, 10) === todayKey ||
          t.scheduledDate?.slice(0, 10) === todayKey
      );
      return todayList.length > 0 ? todayList : active;
    }
    if (filterMode === 'priority') {
      return active.filter(
        (t) => t.priority === 'urgent' || t.priority === 'high'
      );
    }
    return active;
  }, [tasks, filterMode, todayKey]);

  const maxRows = box.h < 165 ? 3 : box.h < 220 ? 4 : 6;
  const visible = filteredTasks.slice(0, maxRows);

  const submitQuickAdd = async () => {
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setAdding(false);
      return;
    }
    setDraftTitle('');
    setAdding(false);
    await onQuickAddTask?.(trimmed);
  };

  const headerControls = (
    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/12">
      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: effectiveAccent }}
        />
        <span className="text-[11px] font-bold tracking-wide text-white truncate">
          Tasks
        </span>
        <span className="font-mono text-[10px] text-slate-300/90">
          ({filteredTasks.length})
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {showFilters && (
          <div className="flex items-center rounded-full bg-white/8 p-0.5 border border-white/10">
            {(['today', 'all', 'priority'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-1.5 py-0.5 rounded-full text-[9px] font-medium capitalize transition-colors ${
                  filterMode === mode
                    ? 'text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
                style={
                  filterMode === mode
                    ? { backgroundColor: `${effectiveAccent}cc` }
                    : undefined
                }
              >
                {mode === 'priority' ? 'High' : mode}
              </button>
            ))}
          </div>
        )}
        {showQuickAdd && onQuickAddTask && (
          <button
            type="button"
            title="Quick Add Task"
            onClick={() => setAdding((v) => !v)}
            className="h-5 w-5 rounded-full flex items-center justify-center text-xs font-bold text-white transition-transform hover:scale-105"
            style={{ backgroundColor: `${effectiveAccent}cc` }}
          >
            +
          </button>
        )}
      </div>
    </div>
  );

  const quickAddRow = adding && (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submitQuickAdd();
      }}
      className="flex items-center gap-1.5 py-1"
    >
      <input
        type="text"
        autoFocus
        value={draftTitle}
        onChange={(e) => setDraftTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setAdding(false);
            setDraftTitle('');
          }
        }}
        placeholder="New task + Enter..."
        className="flex-1 min-w-0 rounded-md bg-white/12 border border-white/20 px-2 py-1 text-xs text-white placeholder:text-slate-300/70 outline-none focus:border-white/50"
      />
      <button
        type="submit"
        className="px-2 py-1 rounded-md text-[10px] font-semibold text-white"
        style={{ backgroundColor: effectiveAccent }}
      >
        Add
      </button>
    </form>
  );

  // FACE 4: FLOATING PILLS (Borderless individual capsules on desktop — zero outer box!)
  if (face === 'pills') {
    return (
      <div
        ref={containerRef}
        style={{ fontFamily: activeFont }}
        className="relative flex flex-col justify-start gap-1.5 w-full h-full min-w-0 p-1 text-slate-100 select-none overflow-hidden"
      >
        <div className="flex items-center justify-between gap-1.5 px-1">
          <div
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold text-white"
            style={pillSurfaceStyle}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: effectiveAccent }}
            />
            <span>Tasks · {filteredTasks.length}</span>
          </div>
          <div className="flex items-center gap-1">
            {showFilters && (
              <button
                type="button"
                onClick={() =>
                  setFilterMode((m) =>
                    m === 'today' ? 'all' : m === 'all' ? 'priority' : 'today'
                  )
                }
                className="rounded-full px-2 py-1 text-[9px] font-semibold text-white capitalize"
                style={pillSurfaceStyle}
              >
                {filterMode === 'priority' ? 'High' : filterMode}
              </button>
            )}
            {showQuickAdd && onQuickAddTask && (
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className="h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: effectiveAccent }}
              >
                +
              </button>
            )}
          </div>
        </div>

        {quickAddRow}

        <div className="flex flex-col gap-1.5 min-h-0 overflow-hidden">
          {visible.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onCompleteTask?.(t.id)}
              style={pillSurfaceStyle}
              className="group/item w-full text-left rounded-full px-3 py-1.5 text-xs flex items-center gap-2 transition-transform hover:translate-x-0.5"
            >
              <span
                className="h-3.5 w-3.5 rounded-full border-2 shrink-0 group-hover/item:bg-emerald-400/30"
                style={{ borderColor: effectiveAccent }}
              />
              {showPriority && (
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: priorityColor(t.priority) }}
                />
              )}
              <span className="truncate flex-1 font-medium text-white">
                {t.title}
              </span>
            </button>
          ))}
          {visible.length === 0 && (
            <div
              style={pillSurfaceStyle}
              className="rounded-full px-3 py-1.5 text-xs text-emerald-300 font-medium text-center"
            >
              All tasks done!
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ ...surfaceStyle, fontFamily: activeFont }}
      className="relative flex flex-col justify-between w-full h-full min-w-0 p-3 text-slate-100 select-none overflow-hidden"
    >
      {headerControls}
      {quickAddRow}

      {/* FACE 1: MINIMAL CHECKLIST (Hairline dividers, left priority bar) */}
      {face === 'checklist' && (
        <div className="flex-1 flex flex-col justify-start min-h-0 overflow-hidden pt-1">
          {visible.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onCompleteTask?.(t.id)}
              className="group/item w-full text-left py-1.5 px-1 border-b border-white/10 last:border-b-0 flex items-center gap-2 hover:bg-white/6 rounded transition-colors"
            >
              <span
                className="h-3.5 w-3.5 rounded-full border-2 shrink-0 group-hover/item:border-emerald-300 transition-colors"
                style={{ borderColor: effectiveAccent }}
              />
              <span className="truncate flex-1 text-xs font-medium text-white/95">
                {t.title}
              </span>
              {showPriority && (
                <span
                  className="h-2 w-1 rounded-full shrink-0"
                  style={{ backgroundColor: priorityColor(t.priority) }}
                />
              )}
            </button>
          ))}
          {visible.length === 0 && (
            <div className="flex-1 flex items-center justify-center text-xs text-emerald-300 font-medium">
              All tasks completed!
            </div>
          )}
        </div>
      )}

      {/* FACE 2: TIMELINE QUEUE (Vertical rail with milestone nodes) */}
      {face === 'timeline' && (
        <div className="relative flex-1 flex flex-col justify-start gap-1.5 min-h-0 overflow-hidden pt-1.5 pl-3">
          <div
            className="absolute left-[15px] top-3 bottom-3 w-[1.5px] opacity-35"
            style={{ backgroundColor: effectiveAccent }}
          />
          {visible.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onCompleteTask?.(t.id)}
              className="group/item relative w-full text-left flex items-center gap-2.5 py-1 pl-3 pr-1.5 rounded-lg hover:bg-white/8 transition-colors"
            >
              <span
                className="absolute left-0 h-2.5 w-2.5 rounded-full border-2 bg-slate-950 shrink-0 group-hover/item:scale-125 transition-transform"
                style={{ borderColor: priorityColor(t.priority) }}
              />
              <span className="truncate flex-1 text-xs font-medium text-white/95">
                {t.title}
              </span>
              {t.dueDate && (
                <span className="text-[9px] font-mono text-slate-300 shrink-0">
                  {t.dueDate.slice(5, 10)}
                </span>
              )}
            </button>
          ))}
          {visible.length === 0 && (
            <div className="flex-1 flex items-center justify-center text-xs text-emerald-300 font-medium">
              Queue empty!
            </div>
          )}
        </div>
      )}

      {/* FACE 3: KANBAN STRIP (2-Column To Do vs In Progress) */}
      {face === 'kanban' && (
        <div className="flex-1 grid grid-cols-2 gap-2 min-h-0 pt-1.5 overflow-hidden">
          {[
            {
              label: 'To Do',
              items: filteredTasks.filter((t) => t.status === 'todo').slice(0, 3),
            },
            {
              label: 'Active',
              items: filteredTasks
                .filter((t) => t.status !== 'todo')
                .slice(0, 3),
            },
          ].map((col) => (
            <div
              key={col.label}
              className="flex flex-col gap-1 rounded-xl bg-white/6 border border-white/10 p-1.5 min-w-0 min-h-0"
            >
              <div className="flex items-center justify-between px-1 text-[9px] uppercase tracking-wider text-slate-300 font-semibold">
                <span>{col.label}</span>
                <span>{col.items.length}</span>
              </div>
              <div className="flex flex-col gap-1 min-h-0 overflow-hidden">
                {col.items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onCompleteTask?.(t.id)}
                    className="w-full text-left rounded-md bg-white/8 hover:bg-white/16 px-2 py-1 text-[11px] flex items-center gap-1.5 transition-colors"
                  >
                    {showPriority && (
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: priorityColor(t.priority) }}
                      />
                    )}
                    <span className="truncate text-white/95">{t.title}</span>
                  </button>
                ))}
                {col.items.length === 0 && (
                  <span className="text-[10px] text-slate-400 px-1 py-1">
                    Empty
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
