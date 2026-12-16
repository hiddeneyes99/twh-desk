import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppRouteId } from '../../navigation/routes';
import { useAppSettings } from '../../contexts/SettingsContext';
import { DashboardLeftStack } from './DashboardLeftStack';
import { DashboardMiddleStack } from './DashboardMiddleStack';
import { DashboardRightRail } from './DashboardRightRail';
import { GreetingBanner } from './GreetingBanner';
import {
  INITIAL_PROJECTS,
  INITIAL_QUICK_NOTE,
  INITIAL_TASKS,
  INITIAL_UPCOMING,
  type CaptureTab,
  type DashboardProject,
  type DashboardTask,
  type QuickNoteItem,
} from './types';

interface DashboardProps {
  searchQuery: string;
  onNavigate: (route: AppRouteId) => void;
}

const FOCUS_DURATION_SECONDS = 25 * 60;

export function Dashboard({ searchQuery, onNavigate }: DashboardProps) {
  const { settings } = useAppSettings();
  const [tasks, setTasks] = useState<DashboardTask[]>(INITIAL_TASKS);
  const [projects, setProjects] = useState<DashboardProject[]>(INITIAL_PROJECTS);
  const [quickNote, setQuickNote] = useState<QuickNoteItem>(INITIAL_QUICK_NOTE);
  const [activeCaptureTab, setActiveCaptureTab] = useState<CaptureTab>('Task');
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusSeconds, setFocusSeconds] = useState(FOCUS_DURATION_SECONDS);
  const [focusSessionsCompleted, setFocusSessionsCompleted] = useState(2);
  const [now, setNow] = useState(() => new Date());

  const captureInputRef = useRef<HTMLInputElement>(null);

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

  const totalTasksCount = tasks.length;
  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.completed).length,
    [tasks]
  );
  const completionPercent =
    totalTasksCount > 0
      ? Math.round((completedTasksCount / totalTasksCount) * 100)
      : 0;

  const handleToggleTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task
      )
    );
  }, []);

  const handleToggleFocus = useCallback(() => {
    setFocusRunning((prev) => !prev);
  }, []);

  const handleQuickCaptureSubmit = useCallback(
    (tab: CaptureTab, text: string) => {
      const id = `${tab.toLowerCase()}-${Date.now()}`;
      if (tab === 'Task') {
        setTasks((prev) => [
          ...prev,
          { id, title: text, priority: 'Medium', completed: false },
        ]);
      } else if (tab === 'Note') {
        setQuickNote({ id, text, timeAgo: 'Just now' });
      } else {
        setProjects((prev) => [
          ...prev,
          { id, name: text, progress: 0, barVariant: 'purple' },
        ]);
      }
    },
    []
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
            projects={visibleProjects}
            totalTasksCount={totalTasksCount}
            completedTasksCount={completedTasksCount}
            completionPercent={completionPercent}
            focusRunning={focusRunning}
            onToggleTask={handleToggleTask}
            onToggleFocus={handleToggleFocus}
            onNavigate={onNavigate}
            showProjects={settings.dashboard.showProjects}
          />

          <DashboardMiddleStack
            upcoming={INITIAL_UPCOMING}
            completedTasksCount={completedTasksCount}
            totalTasksCount={totalTasksCount}
            completionPercent={completionPercent}
            activeCaptureTab={activeCaptureTab}
            quickNote={quickNote}
            captureInputRef={captureInputRef}
            onChangeCaptureTab={setActiveCaptureTab}
            onQuickCaptureSubmit={handleQuickCaptureSubmit}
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
