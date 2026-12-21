import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarEventRecord } from '../../../shared/calendar';
import type { NoteRecord } from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import type { TaskRecord } from '../../../shared/tasks';
import { useAppSettings } from '../../contexts/SettingsContext';
import type { AppRouteId } from '../../navigation/routes';
import { DATA_CHANGED_EVENT, emitDataChanged } from '../../utils/data-sync';
import { computeProjectProgress } from '../projects/project-utils';
import { DashboardLeftStack } from './DashboardLeftStack';
import { DashboardMiddleStack } from './DashboardMiddleStack';
import { DashboardRightRail } from './DashboardRightRail';
import { GreetingBanner } from './GreetingBanner';
import type {
  CaptureTab,
  DashboardProject,
  DashboardTask,
  PriorityLevel,
  QuickNoteItem,
  UpcomingItem,
} from './types';

interface DashboardProps {
  searchQuery: string;
  onNavigate: (route: AppRouteId) => void;
}

const FOCUS_DURATION_SECONDS = 25 * 60;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function mapPriority(p: string): PriorityLevel {
  if (p === 'urgent' || p === 'high') return 'High';
  if (p === 'low' || p === 'none') return 'Low';
  return 'Medium';
}

function formatRelativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function Dashboard({ searchQuery, onNavigate }: DashboardProps) {
  const { settings } = useAppSettings();
  const [rawTasks, setRawTasks] = useState<TaskRecord[]>([]);
  const [rawProjects, setRawProjects] = useState<ProjectRecord[]>([]);
  const [rawNotes, setRawNotes] = useState<NoteRecord[]>([]);
  const [rawEvents, setRawEvents] = useState<CalendarEventRecord[]>([]);
  const [activeCaptureTab, setActiveCaptureTab] = useState<CaptureTab>('Task');
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSeconds, setFocusSeconds] = useState(FOCUS_DURATION_SECONDS);
  const [focusSessionsCompleted, setFocusSessionsCompleted] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const captureInputRef = useRef<HTMLInputElement>(null);

  const loadDashboardData = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const [taskList, projList, noteList, eventList] = await Promise.all([
        api.listTasks(),
        api.listProjects(),
        api.listNotes(),
        api.listCalendarEvents(),
      ]);
      setRawTasks(taskList);
      setRawProjects(projList);
      setRawNotes(noteList);
      setRawEvents(eventList);
    } catch {
      // ignore transient IPC error
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();
    const onDataChanged = () => void loadDashboardData();
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [loadDashboardData]);

  // Align clock refresh to minute ticks to minimize idle CPU on moderate hardware
  useEffect(() => {
    let intervalId: number | undefined;
    const msUntilNextMinute = (60 - new Date().getSeconds()) * 1000 + 50;
    const timeoutId = window.setTimeout(() => {
      setNow(new Date());
      intervalId = window.setInterval(() => setNow(new Date()), 60_000);
    }, msUntilNextMinute);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  // Run 1s timer only while Focus Mode is active
  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusSeconds((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          setFocusSessionsCompleted((s) => s + 1);
          return FOCUS_DURATION_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  const query = searchQuery.trim().toLowerCase();

  const tasks = useMemo<DashboardTask[]>(() => {
    const prioScore: Record<string, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
      none: 4,
    };
    const sorted = [...rawTasks].sort((a, b) => {
      const aDone = a.status === 'completed' ? 1 : 0;
      const bDone = b.status === 'completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (prioScore[a.priority] ?? 4) - (prioScore[b.priority] ?? 4);
    });
    return sorted.slice(0, 6).map((t) => ({
      id: t.id,
      title: t.title,
      priority: mapPriority(t.priority),
      completed: t.status === 'completed',
    }));
  }, [rawTasks]);

  const focusTask = useMemo(() => {
    const active = tasks.find((t) => !t.completed);
    return active ?? null;
  }, [tasks]);

  const projects = useMemo<DashboardProject[]>(() => {
    const active = rawProjects.filter(
      (p) => p.status !== 'archived' && p.status !== 'completed'
    );
    const barVariants: readonly DashboardProject['barVariant'][] = [
      'purple',
      'cyan',
      'emerald',
    ];
    return active.slice(0, 4).map((p, idx) => ({
      id: p.id,
      name: p.name,
      progress: computeProjectProgress(
        p,
        rawTasks,
        settings.projects.progressCalc
      ).percent,
      barVariant: barVariants[idx % barVariants.length],
    }));
  }, [rawProjects, rawTasks, settings.projects.progressCalc]);

  const upcoming = useMemo<UpcomingItem[]>(() => {
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;

    const items: Array<UpcomingItem & { sortKey: string }> = [];
    for (const ev of rawEvents) {
      if (ev.eventDate < todayKey) continue;
      const parts = ev.eventDate.split('-');
      const monthIdx = Number(parts[1]) - 1;
      items.push({
        id: `ev-${ev.id}`,
        day: parts[2] ?? '01',
        month: SHORT_MONTHS[monthIdx] ?? 'Jan',
        title: ev.title,
        priority: ev.category === 'deadline' ? 'High' : 'Medium',
        sortKey: ev.eventDate,
      });
    }
    for (const t of rawTasks) {
      if (t.status === 'completed' || !t.dueDate) continue;
      const dateStr = t.dueDate.slice(0, 10);
      if (dateStr < todayKey) continue;
      const parts = dateStr.split('-');
      const monthIdx = Number(parts[1]) - 1;
      items.push({
        id: `task-${t.id}`,
        day: parts[2] ?? '01',
        month: SHORT_MONTHS[monthIdx] ?? 'Jan',
        title: t.title,
        priority: mapPriority(t.priority),
        sortKey: dateStr,
      });
    }

    items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const filtered = query
      ? items.filter((i) => i.title.toLowerCase().includes(query))
      : items;
    return filtered.slice(0, 4).map(({ sortKey: _s, ...rest }) => rest);
  }, [rawEvents, rawTasks, now, query]);

  const quickNote = useMemo<QuickNoteItem | null>(() => {
    const sorted = [...rawNotes].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    const top = sorted[0];
    if (!top) return null;
    const snippet =
      top.content.trim().replace(/^#+\s*/gm, '').split(/\r?\n/)[0] || top.title;
    return {
      id: top.id,
      text: top.title ? `${top.title} — ${snippet}` : snippet,
      timeAgo: formatRelativeTime(top.updatedAt),
    };
  }, [rawNotes]);

  const visibleTasks = useMemo(
    () =>
      query
        ? tasks.filter((t) => t.title.toLowerCase().includes(query))
        : tasks,
    [tasks, query]
  );

  const visibleProjects = useMemo(
    () =>
      query
        ? projects.filter((p) => p.name.toLowerCase().includes(query))
        : projects,
    [projects, query]
  );

  const totalTasksCount = rawTasks.length;
  const completedTasksCount = useMemo(
    () => rawTasks.filter((t) => t.status === 'completed').length,
    [rawTasks]
  );
  const completionPercent =
    totalTasksCount > 0
      ? Math.round((completedTasksCount / totalTasksCount) * 100)
      : 0;

  const handleToggleTask = useCallback(
    async (id: string) => {
      const target = rawTasks.find((t) => t.id === id);
      const api = window.twhDesk;
      if (!target || !api) return;
      if (target.status === 'completed') {
        await api.reopenTask(id);
      } else {
        await api.completeTask(id);
      }
      emitDataChanged();
    },
    [rawTasks]
  );

  const handleToggleFocus = useCallback(() => {
    setFocusRunning((prev) => !prev);
  }, []);

  const handleQuickCaptureSubmit = useCallback(
    async (tab: CaptureTab, text: string) => {
      const api = window.twhDesk;
      if (!api) return;
      if (tab === 'Task') {
        await api.createTask({
          title: text,
          priority: settings.tasks.defaultPriority,
          status:
            settings.tasks.defaultStatus === 'in_progress'
              ? 'in_progress'
              : 'todo',
          estimatedMinutes: settings.tasks.defaultDurationMinutes,
        });
      } else if (tab === 'Note') {
        await api.createNote({
          title: text,
          content: '',
        });
      } else {
        const prio =
          settings.projects.defaultPriority === 'critical'
            ? 'urgent'
            : settings.projects.defaultPriority;
        await api.createProject({
          name: text,
          priority: prio,
          status: 'active',
        });
      }
      emitDataChanged();
    },
    [
      settings.tasks.defaultPriority,
      settings.tasks.defaultStatus,
      settings.tasks.defaultDurationMinutes,
      settings.projects.defaultPriority,
    ]
  );

  const focusQuickCapture = useCallback((tab: CaptureTab) => {
    setActiveCaptureTab(tab);
    captureInputRef.current?.focus();
  }, []);

  const gapCls =
    settings.dashboard.layout === 'Compact Overview'
      ? 'gap-gutter-md'
      : 'gap-gutter-lg';
  const mainColsCls =
    settings.dashboard.layout === 'Focus Split'
      ? 'col-span-12 lg:col-span-8'
      : 'col-span-12 lg:col-span-9';

  return (
    <div className={`col-span-12 grid grid-cols-12 ${gapCls} items-stretch`}>
      {/* Left & Center Workspace */}
      <div className={`${mainColsCls} flex flex-col ${gapCls}`}>
        {settings.dashboard.showBanner && <GreetingBanner now={now} />}

        <div className={`flex-1 grid grid-cols-12 ${gapCls} items-stretch`}>
          <DashboardLeftStack
            tasks={visibleTasks}
            focusTask={focusTask}
            projects={visibleProjects}
            totalTasksCount={totalTasksCount}
            completedTasksCount={completedTasksCount}
            completionPercent={completionPercent}
            focusRunning={focusRunning}
            onToggleTask={(id) => void handleToggleTask(id)}
            onToggleFocus={handleToggleFocus}
            onNavigate={onNavigate}
            showProjects={settings.dashboard.showProjects}
          />

          <DashboardMiddleStack
            upcoming={upcoming}
            completedTasksCount={completedTasksCount}
            totalTasksCount={totalTasksCount}
            completionPercent={completionPercent}
            activeCaptureTab={activeCaptureTab}
            quickNote={quickNote}
            captureInputRef={captureInputRef}
            onChangeCaptureTab={setActiveCaptureTab}
            onQuickCaptureSubmit={(tab, text) =>
              void handleQuickCaptureSubmit(tab, text)
            }
            onNavigate={onNavigate}
            showUpcoming={settings.dashboard.showUpcoming}
            showSummary={settings.dashboard.showSummary}
            showNotes={settings.dashboard.showNotes}
          />
        </div>
      </div>

      {/* Right Rail (3 cols) */}
      <DashboardRightRail
        now={now}
        userName={settings.dashboard.userName}
        focusSecondsRemaining={focusSeconds}
        focusRunning={focusRunning}
        completedTasksCount={completedTasksCount}
        focusSessionsCompleted={focusSessionsCompleted}
        onQuickAddTask={() => focusQuickCapture('Task')}
        onQuickAddNote={() => focusQuickCapture('Note')}
        onToggleFocus={handleToggleFocus}
        onNavigate={onNavigate}
      />
    </div>
  );
}
