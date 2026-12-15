import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarUnifiedItem } from '../../../shared/calendar';
import type { NoteRecord } from '../../../shared/notes';
import type { ProjectRecord } from '../../../shared/projects';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import type { TaskPriority, TaskRecord } from '../../../shared/tasks';
import type { FocusTimerState } from '../../../shared/widgets';
import type { AppRouteTarget, EntityDomain } from '../../../shared/workspace';
import type { AppRouteId } from '../../navigation/routes';
import { DashboardLeftStack } from './DashboardLeftStack';
import { DashboardMiddleStack } from './DashboardMiddleStack';
import { DashboardRightRail } from './DashboardRightRail';
import { GreetingBanner } from './GreetingBanner';
import {
  formatRelativeTime,
  getLocalIsoDate,
  mapTaskPriorityToLevel,
  type CaptureTab,
  type DashboardFocusTask,
  type DashboardProject,
  type DashboardTask,
  type QuickNoteItem,
  type UpcomingItem,
} from './types';

interface DashboardProps {
  searchQuery: string;
  onNavigate?: (route: AppRouteId) => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  userName?: string;
  timeFormat?: '12h' | '24h';
  focusDurationMinutes?: number;
  showMotivationalBanner?: boolean;
  visibleCards?: string[];
  cardOrder?: string[];
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalIsoDate(d);
}

function isMyDayDashboardTask(task: TaskRecord, todayIso: string): boolean {
  const completedToday =
    task.status === 'completed' &&
    Boolean(task.completedAt && task.completedAt.slice(0, 10) === todayIso);
  if (completedToday) return true;
  if (task.status === 'completed') return false;
  if (task.category === 'My Day') return true;
  if (task.scheduledDate?.slice(0, 10) === todayIso) return true;
  if (task.dueDate?.slice(0, 10) === todayIso) return true;
  if (task.dueDate && task.dueDate.slice(0, 10) < todayIso) return true;
  return false;
}

function mapUpcomingItem(item: CalendarUnifiedItem): UpcomingItem {
  const datePart = (item.date || item.startAt).slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  const day = Number.isNaN(parsed.getTime())
    ? '--'
    : String(parsed.getDate()).padStart(2, '0');
  const month = Number.isNaN(parsed.getTime())
    ? ''
    : parsed.toLocaleDateString('en-GB', { month: 'short' });

  const priority = mapTaskPriorityToLevel(item.priority);
  let subtitle = '';
  let target: AppRouteTarget = { route: 'calendar' };

  if (item.kind === 'event') {
    const timeStr =
      item.allDay || item.startAt.length <= 10
        ? 'All day'
        : item.startAt.slice(11, 16);
    subtitle = item.location ? `${timeStr} · ${item.location}` : timeStr;
    target = { route: 'calendar' };
  } else if (item.kind === 'milestone') {
    subtitle = 'Project Milestone';
    target = item.projectId
      ? { route: 'projects', projectId: item.projectId }
      : { route: 'projects' };
  } else if (item.kind === 'scheduled_task') {
    subtitle =
      priority === 'None' ? 'Scheduled task' : `${priority} · Scheduled`;
    target = { route: 'tasks', taskId: item.entityId };
  } else {
    subtitle =
      priority === 'High' || priority === 'Urgent'
        ? `${priority} Priority`
        : priority === 'None'
        ? 'Due deadline'
        : priority;
    target = { route: 'tasks', taskId: item.entityId };
  }

  return {
    id: item.id,
    day,
    month,
    title: item.title,
    subtitle,
    priority,
    target,
  };
}

export function Dashboard({
  searchQuery,
  onNavigate,
  onNavigateTarget,
  routeTarget,
  onConsumeTarget,
  userName = DEFAULT_SETTINGS.general.userName,
  timeFormat = DEFAULT_SETTINGS.calendar.timeFormat,
  focusDurationMinutes = DEFAULT_SETTINGS.dashboard.focusDurationMinutes,
  showMotivationalBanner = DEFAULT_SETTINGS.dashboard.showMotivationalBanner,
  visibleCards = DEFAULT_SETTINGS.dashboard.visibleCards,
  cardOrder = DEFAULT_SETTINGS.dashboard.cardOrder,
}: DashboardProps) {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [upcomingItems, setUpcomingItems] = useState<UpcomingItem[]>([]);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [focusState, setFocusState] = useState<FocusTimerState>(() => ({
    status: 'idle',
    remainingSeconds: Math.max(1, focusDurationMinutes) * 60,
    durationSeconds: Math.max(1, focusDurationMinutes) * 60,
    completedSessions: 0,
    activeTaskId: null,
    activeTaskTitle: null,
    updatedAt: new Date().toISOString(),
  }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCaptureTab, setActiveCaptureTab] = useState<CaptureTab>('Task');
  const [now, setNow] = useState(() => new Date());

  const captureInputRef = useRef<HTMLInputElement>(null);

  const navigateTarget = useCallback(
    (target: AppRouteTarget) => {
      if (onNavigateTarget) {
        onNavigateTarget(target);
      } else {
        onNavigate?.(target.route);
      }
    },
    [onNavigate, onNavigateTarget]
  );

  useEffect(() => {
    if (routeTarget?.route === 'dashboard') {
      onConsumeTarget?.();
    }
  }, [onConsumeTarget, routeTarget]);

  const loadTasks = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const rows = await api.listTasks();
    setTasks(rows);
  }, []);

  const loadProjects = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const rows = await api.listProjects();
    setProjects(rows);
  }, []);

  const loadUpcoming = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const todayIso = offsetIsoDate(0);
    const horizonIso = offsetIsoDate(30);
    const rows = await api.listCalendarUnified({
      startAt: todayIso,
      endAt: `${horizonIso}T23:59:59`,
    });
    const activeUpcoming = rows
      .filter((item) => item.status !== 'completed')
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .slice(0, 6)
      .map(mapUpcomingItem);
    setUpcomingItems(activeUpcoming);
  }, []);

  const loadNotes = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const rows = await api.listNotes();
    setNotes(rows);
  }, []);

  const loadFocusState = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const state = await api.getFocusState();
    setFocusState(state);
  }, []);

  const loadAllDashboardData = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace IPC bridge is unavailable.');
      setLoading(false);
      return;
    }

    setError(null);
    try {
      await Promise.all([
        loadTasks(),
        loadProjects(),
        loadUpcoming(),
        loadNotes(),
        loadFocusState(),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load dashboard data.'
      );
    } finally {
      setLoading(false);
    }
  }, [loadFocusState, loadNotes, loadProjects, loadTasks, loadUpcoming]);

  useEffect(() => {
    void loadAllDashboardData();
  }, [loadAllDashboardData]);

  // Subscribe to live focus ticks & domain-scoped entity changes
  useEffect(() => {
    const api = window.twhDesk;
    if (!api) return;

    const unsubTick = api.onFocusTick((nextState) => {
      setFocusState(nextState);
    });

    const pendingDomains = new Set<EntityDomain>();
    let flushTimer: number | undefined;

    const flush = () => {
      const domains = new Set(pendingDomains);
      pendingDomains.clear();
      if (domains.has('tasks')) {
        void loadTasks();
        void loadUpcoming();
      }
      if (domains.has('projects') || domains.has('milestones')) {
        void loadProjects();
      }
      if (domains.has('calendar') || domains.has('milestones')) {
        void loadUpcoming();
      }
      if (domains.has('notes')) {
        void loadNotes();
      }
      if (domains.has('focus_state')) {
        void loadFocusState();
      }
    };

    const unsubEntity = api.onEntityChanged((event) => {
      pendingDomains.add(event.domain);
      if (flushTimer !== undefined) window.clearTimeout(flushTimer);
      flushTimer = window.setTimeout(flush, 120);
    });

    return () => {
      if (flushTimer !== undefined) window.clearTimeout(flushTimer);
      unsubTick();
      unsubEntity();
    };
  }, [loadFocusState, loadNotes, loadProjects, loadTasks, loadUpcoming]);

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

  const todayIso = getLocalIsoDate(now);
  const query = searchQuery.trim().toLowerCase();

  const myDayRecords = useMemo(() => {
    const filtered = tasks.filter((t) => isMyDayDashboardTask(t, todayIso));
    return [...filtered].sort((a, b) => {
      const aDone = a.status === 'completed' ? 1 : 0;
      const bDone = b.status === 'completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (prioDiff !== 0) return prioDiff;
      return a.sortOrder - b.sortOrder;
    });
  }, [tasks, todayIso]);

  const myDayTasks: DashboardTask[] = useMemo(
    () =>
      myDayRecords.map((t) => ({
        id: t.id,
        title: t.title,
        priority: mapTaskPriorityToLevel(t.priority),
        rawPriority: t.priority,
        completed: t.status === 'completed',
      })),
    [myDayRecords]
  );

  const visibleTasks = useMemo(
    () =>
      query
        ? myDayTasks.filter((t) => t.title.toLowerCase().includes(query))
        : myDayTasks,
    [myDayTasks, query]
  );

  const dashboardProjects: DashboardProject[] = useMemo(() => {
    const variants: DashboardProject['barVariant'][] = [
      'purple',
      'cyan',
      'emerald',
    ];
    return projects
      .filter((p) => p.status !== 'archived' && p.status !== 'completed')
      .map((p, idx) => ({
        id: p.id,
        name: p.name,
        progress: Math.max(0, Math.min(100, Math.round(p.progressPercent))),
        barVariant: variants[idx % variants.length],
      }));
  }, [projects]);

  const visibleProjects = useMemo(
    () =>
      query
        ? dashboardProjects.filter((p) => p.name.toLowerCase().includes(query))
        : dashboardProjects,
    [dashboardProjects, query]
  );

  const visibleUpcoming = useMemo(
    () =>
      query
        ? upcomingItems.filter((item) =>
            item.title.toLowerCase().includes(query)
          )
        : upcomingItems,
    [query, upcomingItems]
  );

  const focusTask: DashboardFocusTask | null = useMemo(() => {
    const activeTasks = tasks.filter((t) => t.status !== 'completed');
    if (activeTasks.length === 0) return null;

    const linkedTask = focusState.activeTaskId
      ? activeTasks.find((t) => t.id === focusState.activeTaskId)
      : undefined;
    const candidate =
      linkedTask ??
      myDayRecords.find((t) => t.status !== 'completed') ??
      [...activeTasks].sort(
        (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      )[0];

    if (!candidate) return null;
    const subtitle = candidate.dueDate
      ? `Due ${candidate.dueDate.slice(0, 10)}${
          candidate.estimatedMinutes
            ? ` · ${candidate.estimatedMinutes}m estimated`
            : ''
        }`
      : 'This is your most important task for today.';

    return {
      id: candidate.id,
      title: candidate.title,
      priority: mapTaskPriorityToLevel(candidate.priority),
      subtitle,
    };
  }, [focusState.activeTaskId, myDayRecords, tasks]);

  const quickNote: QuickNoteItem | null = useMemo(() => {
    if (notes.length === 0) return null;
    const sorted = [...notes].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    const latest = sorted[0];
    const bodySnippet = latest.contentMarkdown
      .replace(/[#*_`>\-\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const displayText =
      bodySnippet && bodySnippet !== latest.title
        ? `${latest.title} — ${bodySnippet}`
        : latest.title || bodySnippet;

    return {
      id: latest.id,
      title: latest.title,
      text: displayText,
      timeAgo: formatRelativeTime(latest.updatedAt),
    };
  }, [notes]);

  const totalTasksCount = myDayTasks.length;
  const completedTasksCount = useMemo(
    () => myDayTasks.filter((t) => t.completed).length,
    [myDayTasks]
  );
  const completionPercent =
    totalTasksCount > 0
      ? Math.round((completedTasksCount / totalTasksCount) * 100)
      : 0;

  const handleToggleTask = useCallback(
    async (id: string, currentlyCompleted: boolean) => {
      const api = window.twhDesk;
      if (!api) return;
      if (currentlyCompleted) {
        const reopened = await api.reopenTask(id);
        setTasks((prev) => prev.map((t) => (t.id === id ? reopened : t)));
      } else {
        const result = await api.completeTask(id);
        setTasks((prev) => {
          const next = prev.map((t) =>
            t.id === id ? result.completedTask : t
          );
          return result.nextOccurrence
            ? [result.nextOccurrence, ...next]
            : next;
        });
      }
    },
    []
  );

  const handleToggleFocus = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    if (focusState.status === 'running') {
      const next = await api.controlFocusTimer('pause');
      setFocusState(next);
    } else {
      const next = await api.controlFocusTimer('start', {
        taskId: focusTask?.id ?? null,
        taskTitle: focusTask?.title ?? null,
        durationMinutes: focusDurationMinutes,
      });
      setFocusState(next);
    }
  }, [focusDurationMinutes, focusState.status, focusTask]);

  const handleQuickCaptureSubmit = useCallback(
    async (tab: CaptureTab, text: string) => {
      const api = window.twhDesk;
      if (!api) return;

      if (tab === 'Task') {
        const created = await api.createTask({
          title: text,
          priority: 'medium',
          status: 'todo',
          category: 'My Day',
          scheduledDate: getLocalIsoDate(),
        });
        setTasks((prev) => [created, ...prev]);
      } else if (tab === 'Note') {
        const title = text.length > 64 ? `${text.slice(0, 61)}...` : text;
        const created = await api.createNote({
          title,
          contentMarkdown: text,
        });
        setNotes((prev) => [created, ...prev]);
      } else {
        const created = await api.createProject({
          name: text,
          status: 'active',
          priority: 'medium',
        });
        setProjects((prev) => [created, ...prev]);
      }
    },
    []
  );

  const focusQuickCapture = useCallback(
    (tab: CaptureTab) => {
      if (!visibleCards.includes('quick_capture')) {
        navigateTarget({ route: tab === 'Task' ? 'tasks' : 'notes' });
        return;
      }
      setActiveCaptureTab(tab);
      captureInputRef.current?.focus();
    },
    [navigateTarget, visibleCards]
  );

  const visibleCardIds = useMemo(() => new Set(visibleCards), [visibleCards]);
  const focusRunning = focusState.status === 'running';
  const focusSecondsRemaining =
    focusState.status === 'idle'
      ? Math.max(1, focusDurationMinutes) * 60
      : focusState.remainingSeconds;

  return (
    <div className="col-span-12 grid grid-cols-12 gap-gutter-lg items-stretch">
      {error && (
        <div
          role="alert"
          className="col-span-12 rounded-lg border border-error/40 bg-error/15 px-4 py-3 flex items-center justify-between gap-3 text-error"
        >
          <span className="font-body text-body-sm">{error}</span>
          <button
            type="button"
            onClick={() => void loadAllDashboardData()}
            className="twh-btn twh-btn-danger h-8 px-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* Left & Center Workspace (9 cols) */}
      <div className="col-span-12 lg:col-span-9 flex flex-col gap-gutter-lg">
        {visibleCardIds.has('greeting') && (
          <GreetingBanner
            now={now}
            userName={userName}
            timeFormat={timeFormat}
          />
        )}

        <div className="flex-1 grid grid-cols-12 gap-gutter-lg items-stretch">
          <DashboardLeftStack
            focusTask={focusTask}
            tasks={visibleTasks}
            projects={visibleProjects}
            totalTasksCount={totalTasksCount}
            completedTasksCount={completedTasksCount}
            completionPercent={completionPercent}
            focusRunning={focusRunning}
            focusSecondsRemaining={focusSecondsRemaining}
            focusStatus={focusState.status}
            loading={loading}
            visibleCardIds={visibleCardIds}
            cardOrder={cardOrder}
            onToggleTask={(id, done) => void handleToggleTask(id, done)}
            onToggleFocus={() => void handleToggleFocus()}
            onNavigateTarget={navigateTarget}
          />

          <DashboardMiddleStack
            upcoming={visibleUpcoming}
            completedTasksCount={completedTasksCount}
            totalTasksCount={totalTasksCount}
            completionPercent={completionPercent}
            activeCaptureTab={activeCaptureTab}
            quickNote={quickNote}
            captureInputRef={captureInputRef}
            loading={loading}
            visibleCardIds={visibleCardIds}
            cardOrder={cardOrder}
            onChangeCaptureTab={setActiveCaptureTab}
            onQuickCaptureSubmit={handleQuickCaptureSubmit}
            onNavigateTarget={navigateTarget}
          />
        </div>
      </div>

      {/* Right Rail (3 cols) */}
      <DashboardRightRail
        now={now}
        userName={userName}
        timeFormat={timeFormat}
        focusSecondsRemaining={focusSecondsRemaining}
        focusRunning={focusRunning}
        completedTasksCount={completedTasksCount}
        focusSessionsCompleted={focusState.completedSessions}
        showMotivationalBanner={showMotivationalBanner}
        visibleCardIds={visibleCardIds}
        onQuickAddTask={() => focusQuickCapture('Task')}
        onQuickAddNote={() => focusQuickCapture('Note')}
        onToggleFocus={() => void handleToggleFocus()}
        onNavigateTarget={navigateTarget}
      />
    </div>
  );
}
