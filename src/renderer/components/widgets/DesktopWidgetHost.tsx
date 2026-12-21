import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { CalendarEventRecord } from '../../../shared/calendar';
import type { SystemTelemetrySnapshot } from '../../../shared/ipc';
import type { ProjectRecord } from '../../../shared/projects';
import type { DesktopWidgetInstance } from '../../../shared/settings';
import type { TaskRecord } from '../../../shared/tasks';
import { computeProjectProgress } from '../projects/project-utils';
import { BriefingWidget } from './BriefingWidget';
import { Clock3DWidget } from './Clock3DWidget';
import { TasksWidget } from './TasksWidget';
import { DigitalClockWidget } from './DigitalClockWidget';
import { SysmonWidget } from './SysmonWidget';
import { startTelemetryPoller } from './telemetry-poller';

interface DesktopWidgetHostProps {
  widgetId: string;
}

function getTodayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function DesktopWidgetHost({ widgetId }: DesktopWidgetHostProps) {
  const [inst, setInst] = useState<DesktopWidgetInstance | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [events, setEvents] = useState<CalendarEventRecord[]>([]);
  const [telemetry, setTelemetry] = useState<SystemTelemetrySnapshot>({
    cpuPercent: 0,
    cpuCores: 4,
    ramUsedGb: 0,
    ramTotalGb: 16,
    ramPercent: 0,
    uptimeSeconds: 0,
    hostname: '',
  });
  const [focusMinutes, setFocusMinutes] = useState<25 | 45>(25);
  const [focusSec, setFocusSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [quickNote, setQuickNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [resizeMode, setResizeMode] = useState(false);
  const resizeTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const activateResizeBorder = useCallback(() => {
    setResizeMode(true);
    if (resizeTimerRef.current !== null) {
      window.clearTimeout(resizeTimerRef.current);
    }
    resizeTimerRef.current = window.setTimeout(() => {
      setResizeMode(false);
      resizeTimerRef.current = null;
    }, 10000);
  }, []);

  useEffect(() => {
    return () => {
      if (resizeTimerRef.current !== null) {
        window.clearTimeout(resizeTimerRef.current);
      }
    };
  }, []);

  // Ctrl + Mouse Wheel smooth resize when hovering over any widget
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey || !inst || inst.lock || e.deltaY === 0) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.06 : 0.94;
      const nextW = Math.round(
        Math.max(160, Math.min(900, window.innerWidth * factor))
      );
      const nextH = Math.round(
        Math.max(110, Math.min(750, window.innerHeight * factor))
      );
      void window.twhDesk?.resizeDesktopWidget(inst.id, nextW, nextH, 0, 0);
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [inst]);

  const startResizeDrag = (
    edge: 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se',
    e: React.MouseEvent
  ) => {
    if (!inst || inst.lock) return;
    e.preventDefault();
    e.stopPropagation();
    activateResizeBorder();

    let lastX = e.screenX;
    let lastY = e.screenY;
    let curW = window.innerWidth;
    let curH = window.innerHeight;

    const onMove = (ev: MouseEvent) => {
      const moveDx = ev.screenX - lastX;
      const moveDy = ev.screenY - lastY;
      lastX = ev.screenX;
      lastY = ev.screenY;
      if (moveDx === 0 && moveDy === 0) return;

      let winDx = 0;
      let winDy = 0;

      if (edge.includes('e')) {
        curW = Math.max(160, Math.min(900, curW + moveDx));
      }
      if (edge.includes('w')) {
        const nextW = Math.max(160, Math.min(900, curW - moveDx));
        winDx = curW - nextW;
        curW = nextW;
      }
      if (edge.includes('s')) {
        curH = Math.max(110, Math.min(750, curH + moveDy));
      }
      if (edge.includes('n')) {
        const nextH = Math.max(110, Math.min(750, curH - moveDy));
        winDy = curH - nextH;
        curH = nextH;
      }

      void window.twhDesk?.resizeDesktopWidget(inst.id, curW, curH, winDx, winDy);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      activateResizeBorder();
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Make window transparent for true floating Windows desktop overlay
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
    const rootEl = document.getElementById('root');
    if (rootEl) rootEl.style.background = 'transparent';
  }, []);

  useEffect(() => {
    const api = window.twhDesk;
    if (!api) return;

    void api.getSettings().then((s) => {
      const list = s.widgets.savedLayouts[s.widgets.activeLayoutName] ?? [];
      const found = list.find((w) => w.id === widgetId) ?? null;
      if (found) setInst(found);
    });

    const unsub = api.onWidgetUpdated((updated) => {
      if (updated.id === widgetId) {
        setInst(updated);
      }
    });
    return () => unsub();
  }, [widgetId]);

  // Smart clock/timer tick: only 1s when widget displays seconds/active timer; 60s otherwise
  useEffect(() => {
    const needs1s =
      inst?.type === 'neonclock' ||
      inst?.type === 'flipclock' ||
      (inst?.type === 'focus' && focusRunning);
    if (inst?.type === 'clock3d') return;

    const timer = window.setInterval(
      () => {
        if (document.hidden && !focusRunning) return;
        setNow(new Date());
        if (focusRunning) {
          setFocusSec((prev) => {
            if (prev <= 1) {
              setFocusRunning(false);
              return 0;
            }
            return prev - 1;
          });
        }
      },
      needs1s ? 1000 : 60000
    );
    return () => window.clearInterval(timer);
  }, [inst?.type, focusRunning]);

  // Live SQLite & OS telemetry refresh (paused when hidden to save CPU/RAM)
  useEffect(() => {
    const api = window.twhDesk;
    if (!api || !inst) return;

    let active = true;

    if (['sysmon', 'netmon'].includes(inst.type)) {
      const stopPoller = startTelemetryPoller({
        intervalMs: 5000,
        isHidden: () => document.hidden,
        subscribeVisibility: (cb) => {
          document.addEventListener('visibilitychange', cb);
          return () => document.removeEventListener('visibilitychange', cb);
        },
        onTick: () => {
          void api
            .getSystemTelemetry()
            .then((snapshot) => {
              if (active) setTelemetry(snapshot);
            })
            .catch(() => undefined);
        },
      });
      return () => {
        active = false;
        stopPoller();
      };
    }

    const load = () => {
      if (document.hidden) return;
      if (
        ['briefing', 'tasks', 'priority', 'upcoming', 'agenda', 'project', 'projstack'].includes(
          inst.type
        )
      ) {
        void api
          .listTasks()
          .then((list) => {
            if (active) setTasks(list);
          })
          .catch(() => undefined);
      }
      if (['briefing', 'agenda'].includes(inst.type)) {
        void api
          .listCalendarEvents()
          .then((list) => {
            if (active) setEvents(list);
          })
          .catch(() => undefined);
      }
      if (['project', 'projstack', 'milestone'].includes(inst.type)) {
        void api
          .listProjects()
          .then((list) => {
            if (active) setProjects(list);
          })
          .catch(() => undefined);
      }
    };
    load();
    const interval = window.setInterval(load, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [inst?.type]);

  const todayKey = useMemo(() => getTodayKey(now), [now]);

  const briefingData = useMemo(() => {
    const active = tasks.filter((t) => t.status !== 'completed');
    const dueToday = active.filter(
      (t) =>
        t.dueDate?.slice(0, 10) === todayKey ||
        t.scheduledDate?.slice(0, 10) === todayKey
    );
    const overdue = active.filter(
      (t) => t.dueDate && t.dueDate.slice(0, 10) < todayKey
    );
    const todayEvents = events.filter((e) => e.eventDate === todayKey);
    const completedTodayCount = tasks.filter(
      (t) =>
        t.status === 'completed' &&
        (t.completedAt?.slice(0, 10) === todayKey ||
          t.dueDate?.slice(0, 10) === todayKey)
    ).length;
    const topTasks = (dueToday.length > 0 ? dueToday : active).slice(0, 3);
    return {
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      completedTodayCount,
      todayEventsCount: todayEvents.length,
      nextEvent: todayEvents[0] ?? null,
      topTasks,
    };
  }, [tasks, events, todayKey]);

  const agendaItems = useMemo(() => {
    const rows: { id: string; date: string; title: string; tag: string }[] = [];
    for (const ev of events) {
      if (ev.eventDate >= todayKey) {
        rows.push({
          id: `ev-${ev.id}`,
          date: ev.eventDate,
          title: ev.title,
          tag: ev.isAllDay ? 'All day' : ev.startTime ?? 'Event',
        });
      }
    }
    for (const t of tasks) {
      if (t.status === 'completed') continue;
      const d = t.scheduledDate?.slice(0, 10) ?? t.dueDate?.slice(0, 10);
      if (d && d >= todayKey) {
        rows.push({
          id: `t-${t.id}`,
          date: d,
          title: t.title,
          tag: t.dueDate?.slice(0, 10) === d ? 'Due' : 'Scheduled',
        });
      }
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  }, [events, tasks, todayKey]);

  if (!inst) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-transparent text-xs text-slate-300">
        Loading widget...
      </div>
    );
  }

  const accent = inst.accent || '#7545F5';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !inst || inst.lock) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, textarea, select, a, [data-resize-handle="true"]'
      )
    ) {
      return;
    }
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    dragRef.current = { active: true, lastX: e.screenX, lastY: e.screenY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !inst) return;
    const dx = Math.round(e.screenX - dragRef.current.lastX);
    const dy = Math.round(e.screenY - dragRef.current.lastY);
    if (dx !== 0 || dy !== 0) {
      dragRef.current.lastX += dx;
      dragRef.current.lastY += dy;
      window.twhDesk?.moveDesktopWidget(inst.id, dx, dy, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !inst) return;
    dragRef.current.active = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    window.twhDesk?.moveDesktopWidget(inst.id, 0, 0, true);
  };

  const noDragStyle = {} as CSSProperties;

  const activeTasks = tasks.filter((t) => t.status !== 'completed');

  const labelMap: Record<string, string> = {
    briefing: "Today's Briefing",
    tasks: "Today's Tasks",
    focus: 'Focus Timer',
    agenda: 'Agenda & Schedule',
    project: 'Project Progress',
    notes: 'Quick Notes',
    clock3d: '3D Clock',
    neonclock: 'Digital Clock',
    sysmon: 'System Monitor',
  };

  const isCleanWidget =
    inst.type === 'clock3d' ||
    inst.type === 'neonclock' ||
    inst.type === 'sysmon' ||
    inst.type === 'briefing' ||
    inst.type === 'tasks';

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!inst.lock) {
          activateResizeBorder();
        }
      }}
      style={{
        background: 'transparent',
        borderRadius: `${inst.radius}px`,
        borderColor: resizeMode ? accent : 'transparent',
        boxShadow: resizeMode ? `inset 0 0 12px ${accent}55` : undefined,
        textShadow: '0 2px 8px rgba(0,0,0,0.85), 0 1px 2px rgba(0,0,0,0.95)',
      }}
      className={`group relative h-screen w-screen overflow-hidden bg-transparent p-2.5 text-slate-100 flex flex-col justify-between select-none ${
        resizeMode ? 'border-2 border-dashed' : ''
      }`}
    >
      {/* 10s Auto-Hiding Free-Resize Handles (Right-click to activate) */}
      {resizeMode && (
        <>
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('n', e)}
            className="absolute top-0 left-3 right-3 h-2.5 cursor-ns-resize z-30"
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('s', e)}
            className="absolute bottom-0 left-3 right-3 h-2.5 cursor-ns-resize z-30"
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('w', e)}
            className="absolute left-0 top-3 bottom-3 w-2.5 cursor-ew-resize z-30"
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('e', e)}
            className="absolute right-0 top-3 bottom-3 w-2.5 cursor-ew-resize z-30"
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('nw', e)}
            className="absolute top-0 left-0 h-3.5 w-3.5 cursor-nwse-resize z-30 rounded-tl"
            style={{ backgroundColor: `${accent}88` }}
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('ne', e)}
            className="absolute top-0 right-0 h-3.5 w-3.5 cursor-nesw-resize z-30 rounded-tr"
            style={{ backgroundColor: `${accent}88` }}
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('sw', e)}
            className="absolute bottom-0 left-0 h-3.5 w-3.5 cursor-nesw-resize z-30 rounded-bl"
            style={{ backgroundColor: `${accent}88` }}
          />
          <div
            data-resize-handle="true"
            onMouseDown={(e) => startResizeDrag('se', e)}
            className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize z-30 rounded-br"
            style={{ backgroundColor: `${accent}88` }}
          />
        </>
      )}
      {/* Top Bar (Clean overlay close button for frameless widgets; full header for other widgets) */}
      {isCleanWidget ? (
        <button
          type="button"
          style={noDragStyle}
          title="Hide from Desktop"
          onClick={() => void window.twhDesk?.closeDesktopWidget(inst.id)}
          className="absolute top-2.5 right-2.5 z-20 h-5 w-5 rounded-full bg-white/10 hover:bg-rose-500/80 text-white/80 hover:text-white flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
        >
          ×
        </button>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded"
            style={{ backgroundColor: `${accent}33`, color: '#E9D5FF' }}
          >
            {labelMap[inst.type] ?? inst.type}
          </span>
          <button
            type="button"
            style={noDragStyle}
            title="Hide from Desktop"
            onClick={() => void window.twhDesk?.closeDesktopWidget(inst.id)}
            className="h-5 w-5 rounded-full bg-white/10 hover:bg-rose-500/80 text-white/80 hover:text-white flex items-center justify-center text-xs transition-colors"
          >
            ×
          </button>
        </div>
      )}

      {/* Widget Body */}
      <div className={`flex-1 flex flex-col justify-center min-h-0 ${isCleanWidget ? 'py-0' : 'py-1.5'}`}>
        {inst.type === 'briefing' ? (
          <BriefingWidget
            greeting={getGreeting(now.getHours())}
            dateLabel={now.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}
            dueTodayCount={briefingData.dueTodayCount}
            overdueCount={briefingData.overdueCount}
            completedTodayCount={briefingData.completedTodayCount}
            topTasks={briefingData.topTasks}
            nextEvent={briefingData.nextEvent}
            todayEventsCount={briefingData.todayEventsCount}
            onCompleteTask={async (taskId) => {
              await window.twhDesk?.completeTask(taskId);
              setTasks((prev) => prev.filter((x) => x.id !== taskId));
            }}
            initialStyle={inst.style}
            accent={accent}
            compact={inst.size === 'S'}
            font={inst.font}
            showGreeting={inst.showDate ?? true}
            showNextEvent={inst.showDigitalTime ?? true}
            showStats={inst.extra ?? true}
            dialMode={inst.dialMode}
            dialColor1={inst.dialColor1}
            dialColor2={inst.dialColor2}
            useGradient={inst.useGradient}
            opacity={inst.opacity}
            radius={inst.radius}
          />
        ) : inst.type === 'clock3d' ? (
          <Clock3DWidget
            initialStyle={inst.style}
            accent={accent}
            compact={inst.size === 'S'}
            font={inst.font}
            showDigitalTime={inst.showDigitalTime ?? true}
            showDate={inst.showDate ?? true}
            use24Hour={inst.extra}
            dialMode={inst.dialMode}
            dialColor1={inst.dialColor1}
            dialColor2={inst.dialColor2}
            useGradient={inst.useGradient}
            interactive
          />
        ) : inst.type === 'neonclock' ? (
          <DigitalClockWidget
            initialStyle={inst.style}
            accent={accent}
            compact={inst.size === 'S'}
            font={inst.font}
            showSeconds={inst.showDigitalTime ?? true}
            showDate={inst.showDate ?? true}
            use24Hour={inst.extra}
            dialMode={inst.dialMode}
            dialColor1={inst.dialColor1}
            dialColor2={inst.dialColor2}
            useGradient={inst.useGradient}
          />
        ) : inst.type === 'focus' ? (
          <div className="flex flex-col items-center gap-2">
            <div className="font-mono text-3xl font-bold tabular-nums">
              {String(Math.floor(focusSec / 60)).padStart(2, '0')}:
              {String(focusSec % 60).padStart(2, '0')}
            </div>
            <div className="flex items-center gap-1.5" style={noDragStyle}>
              <button
                type="button"
                onClick={() => setFocusRunning((v) => !v)}
                className="px-3 py-1 rounded bg-violet-600 hover:bg-violet-500 text-xs font-semibold"
              >
                {focusRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextMin = focusMinutes === 25 ? 45 : 25;
                  setFocusMinutes(nextMin);
                  setFocusRunning(false);
                  setFocusSec(nextMin * 60);
                }}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-mono"
              >
                {focusMinutes}m
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusRunning(false);
                  setFocusSec(focusMinutes * 60);
                }}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs"
              >
                Reset
              </button>
            </div>
          </div>
        ) : inst.type === 'agenda' ? (
          <div className="flex flex-col gap-1.5 overflow-y-auto">
            {agendaItems.map((item) => (
              <div
                key={item.id}
                className="rounded bg-white/5 px-2.5 py-1.5 flex items-center justify-between text-xs gap-2"
              >
                <span className="truncate font-medium">{item.title}</span>
                <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                  {item.date.slice(5)} · {item.tag}
                </span>
              </div>
            ))}
            {agendaItems.length === 0 && (
              <span className="text-xs text-slate-400">
                No upcoming events or deadlines.
              </span>
            )}
          </div>
        ) : inst.type === 'notes' ? (
          <div className="flex flex-col gap-1.5 h-full" style={noDragStyle}>
            <textarea
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Quick desktop note..."
              className="flex-1 w-full rounded bg-black/30 border border-white/10 p-2 text-xs text-white resize-none focus:outline-none focus:border-violet-400"
            />
            <button
              type="button"
              onClick={async () => {
                if (!quickNote.trim()) return;
                await window.twhDesk?.createNote({
                  title: `Desktop Note (${now.toLocaleTimeString()})`,
                  content: quickNote.trim(),
                });
                setQuickNote('');
                setNoteSaved(true);
                window.setTimeout(() => setNoteSaved(false), 2000);
              }}
              className="self-end px-2.5 py-1 rounded bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold"
            >
              {noteSaved ? 'Saved!' : 'Save to Notes'}
            </button>
          </div>
        ) : inst.type === 'sysmon' ? (
          <SysmonWidget
            telemetry={telemetry}
            initialStyle={inst.style}
            accent={accent}
            compact={inst.size === 'S'}
            font={inst.font}
            showDetails={inst.extra}
            dialMode={inst.dialMode}
            dialColor1={inst.dialColor1}
            dialColor2={inst.dialColor2}
            useGradient={inst.useGradient}
            opacity={inst.opacity}
            radius={inst.radius}
            anim={inst.anim}
          />
        ) : inst.type === 'project' ? (
          <div className="flex flex-col gap-2 overflow-y-auto">
            {projects.slice(0, 3).map((p) => {
              const stats = computeProjectProgress(p, tasks);
              return (
                <div key={p.id} className="rounded bg-white/5 px-2.5 py-1.5 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                      {stats.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-cyan-400"
                      style={{ width: `${stats.percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {projects.length === 0 && (
              <span className="text-xs text-slate-400">No active projects</span>
            )}
          </div>
        ) : inst.type === 'tasks' ? (
          <TasksWidget
            tasks={tasks}
            todayKey={todayKey}
            onCompleteTask={async (taskId) => {
              await window.twhDesk?.completeTask(taskId);
              setTasks((prev) => prev.filter((x) => x.id !== taskId));
            }}
            onQuickAddTask={async (title) => {
              const created = await window.twhDesk?.createTask({
                title,
                scheduledDate: todayKey,
                dueDate: todayKey,
                priority: 'medium',
              });
              if (created) {
                setTasks((prev) => [created, ...prev]);
              }
            }}
            initialStyle={inst.style}
            accent={accent}
            compact={inst.size === 'S'}
            font={inst.font}
            showQuickAdd={inst.showDigitalTime ?? true}
            showFilters={inst.showDate ?? true}
            showPriority={inst.extra ?? true}
            dialMode={inst.dialMode}
            dialColor1={inst.dialColor1}
            dialColor2={inst.dialColor2}
            useGradient={inst.useGradient}
            opacity={inst.opacity}
            radius={inst.radius}
          />
        ) : (
          <div
            className="flex flex-col gap-1.5 overflow-y-auto"
            style={noDragStyle}
          >
            {activeTasks.slice(0, 4).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={async () => {
                  await window.twhDesk?.completeTask(t.id);
                  setTasks((prev) => prev.filter((x) => x.id !== t.id));
                }}
                className="w-full text-left rounded bg-white/5 hover:bg-white/10 px-2.5 py-1.5 text-xs flex items-center gap-2"
              >
                <span className="h-3 w-3 rounded border border-cyan-400 shrink-0" />
                <span className="truncate">{t.title}</span>
              </button>
            ))}
            {activeTasks.length === 0 && (
              <span className="text-xs text-slate-300">
                All tasks completed!
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer (hidden on clean frameless widgets) */}
      {!isCleanWidget && (
        <div className="text-[10px] font-mono text-slate-400 flex justify-between">
          <span>TWH Desk</span>
          <span>{inst.lock ? 'Locked' : 'Drag to move'}</span>
        </div>
      )}
    </div>
  );
}
