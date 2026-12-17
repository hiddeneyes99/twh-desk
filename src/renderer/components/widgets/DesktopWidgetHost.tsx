import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { CalendarEventRecord } from '../../../shared/calendar';
import type { ProjectRecord } from '../../../shared/projects';
import type { DesktopWidgetInstance } from '../../../shared/settings';
import type { TaskRecord } from '../../../shared/tasks';
import { computeProjectProgress } from '../projects/project-utils';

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
  const [telemetry, setTelemetry] = useState({
    cpuPercent: 14,
    ramUsedGb: 6.2,
    ramTotalGb: 16,
    ramPercent: 39,
  });
  const [focusMinutes, setFocusMinutes] = useState<25 | 45>(25);
  const [focusSec, setFocusSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [quickNote, setQuickNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);

  // Make window transparent for true floating Windows desktop overlay
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.overflow = 'hidden';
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

  // 1s clock / timer tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
      setFocusSec((prev) => {
        if (!focusRunning) return prev;
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [focusRunning]);

  // Live SQLite & OS telemetry refresh
  useEffect(() => {
    const api = window.twhDesk;
    if (!api || !inst) return;

    const load = () => {
      if (
        ['briefing', 'tasks', 'priority', 'upcoming', 'agenda', 'project', 'projstack'].includes(
          inst.type
        )
      ) {
        void api.listTasks().then(setTasks).catch(() => undefined);
      }
      if (['briefing', 'agenda'].includes(inst.type)) {
        void api.listCalendarEvents().then(setEvents).catch(() => undefined);
      }
      if (['project', 'projstack', 'milestone'].includes(inst.type)) {
        void api.listProjects().then(setProjects).catch(() => undefined);
      }
      if (['sysmon', 'netmon'].includes(inst.type)) {
        void api.getSystemTelemetry().then(setTelemetry).catch(() => undefined);
      }
    };
    load();
    const interval = window.setInterval(
      load,
      ['sysmon', 'netmon'].includes(inst.type) ? 3000 : 15000
    );
    return () => window.clearInterval(interval);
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
    const topTasks = (dueToday.length > 0 ? dueToday : active).slice(0, 3);
    return {
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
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
  const alpha = Math.max(0.25, Math.min(0.98, inst.opacity / 100));
  const styleBg =
    inst.style === 'Aurora'
      ? `linear-gradient(135deg, rgba(16,24,48,${alpha}), rgba(117,69,245,${
          alpha * 0.45
        }))`
      : inst.style === 'Cyber HUD'
      ? `linear-gradient(145deg, rgba(6,12,26,${alpha}), rgba(14,42,68,${
          alpha * 0.9
        }))`
      : inst.style === 'Minimal'
      ? `rgba(15, 22, 41, ${alpha * 0.85})`
      : `rgba(12, 18, 36, ${alpha})`;

  const dragStyle = { WebkitAppRegion: 'drag' } as CSSProperties;
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as CSSProperties;

  const h12 = now.getHours() % 12 || 12;
  const timeStr = `${String(h12).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const secStr = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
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

  return (
    <div
      style={{
        ...dragStyle,
        background: styleBg,
        borderRadius: `${inst.radius}px`,
        borderColor: `${accent}66`,
      }}
      className="h-screen w-screen overflow-hidden border backdrop-blur-xl p-3.5 text-slate-100 flex flex-col justify-between shadow-2xl select-none"
    >
      {/* Top Bar */}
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

      {/* Widget Body */}
      <div className="flex-1 flex flex-col justify-center min-h-0 py-1.5">
        {inst.type === 'briefing' ? (
          <div className="flex flex-col gap-2 min-h-0">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-white">
                {getGreeting(now.getHours())} — Today&apos;s Plan
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                  {briefingData.dueTodayCount} today
                </span>
                {briefingData.overdueCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                    {briefingData.overdueCount} overdue
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1 overflow-y-auto" style={noDragStyle}>
              {briefingData.topTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={async () => {
                    await window.twhDesk?.completeTask(t.id);
                    setTasks((prev) => prev.filter((x) => x.id !== t.id));
                  }}
                  className="w-full text-left rounded bg-white/5 hover:bg-white/10 px-2 py-1 text-xs flex items-center gap-2"
                >
                  <span className="h-3 w-3 rounded border border-cyan-400 shrink-0" />
                  <span className="truncate">{t.title}</span>
                </button>
              ))}
              {briefingData.topTasks.length === 0 && (
                <span className="text-xs text-emerald-300">
                  All caught up for today!
                </span>
              )}
            </div>

            {briefingData.nextEvent && (
              <div className="text-[11px] text-slate-300 truncate border-t border-white/10 pt-1">
                Next: {briefingData.nextEvent.title}
              </div>
            )}
          </div>
        ) : inst.type === 'clock3d' ? (
          <div className="flex items-center justify-center gap-3">
            <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="#0A1022"
                stroke={accent}
                strokeWidth="3"
              />
              <g
                transform={`rotate(${((now.getHours() % 12) + now.getMinutes() / 60) * 30} 50 50)`}
              >
                <polygon points="48,53 48.8,26 51.2,26 52,53" fill="#F8FAFC" />
              </g>
              <g transform={`rotate(${now.getMinutes() * 6} 50 50)`}>
                <polygon points="48.5,54 49.2,16 50.8,16 51.5,54" fill="#C4B5FD" />
              </g>
              <g transform={`rotate(${now.getSeconds() * 6} 50 50)`}>
                <line
                  x1="50"
                  y1="56"
                  x2="50"
                  y2="12"
                  stroke="#36C5F0"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </g>
              <circle cx="50" cy="50" r="3.5" fill={accent} />
            </svg>
            <div>
              <div className="font-mono text-2xl font-bold">
                {timeStr} <span className="text-xs text-cyan-300">{ampm}</span>
              </div>
              <div className="text-xs text-slate-300">
                {now.toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </div>
            </div>
          </div>
        ) : inst.type === 'neonclock' ? (
          <div className="text-center">
            <div className="font-mono text-4xl font-bold tracking-tight tabular-nums">
              {timeStr}
              <span className="text-lg text-cyan-300">:{secStr}</span>
            </div>
            <div className="text-xs text-slate-300 mt-1">
              {ampm} ·{' '}
              {now.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </div>
          </div>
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
          <div className="flex flex-col gap-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-300">CPU Load</span>
              <span className="font-mono text-cyan-300">
                {telemetry.cpuPercent}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${telemetry.cpuPercent}%` }}
              />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-slate-300">RAM Usage</span>
              <span className="font-mono text-violet-300">
                {telemetry.ramUsedGb} / {telemetry.ramTotalGb} GB (
                {telemetry.ramPercent}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-violet-400 transition-all"
                style={{ width: `${telemetry.ramPercent}%` }}
              />
            </div>
          </div>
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

      {/* Footer */}
      <div className="text-[10px] font-mono text-slate-400 flex justify-between">
        <span>TWH Desk</span>
        <span>{inst.lock ? 'Locked' : 'Drag to move'}</span>
      </div>
    </div>
  );
}
