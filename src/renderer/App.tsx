import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AppInfo, DatabaseHealthSummary } from '../shared/ipc';
import type { ExplorerLocation } from '../shared/explorer';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './components/dashboard/Dashboard';
import { ModulePlaceholder } from './components/layout/ModulePlaceholder';
import { useAppSettings } from './contexts/SettingsContext';
import { APP_ROUTES, getRouteById, type AppRouteId } from './navigation/routes';
import { emitDataChanged } from './utils/data-sync';
import { NotificationEngine } from './utils/notifications';

interface NavEntry {
  route: AppRouteId;
  taskId: string | null;
  projectId: string | null;
  noteId: string | null;
  explorerLocation?: ExplorerLocation;
  explorerPreviewKey?: string | null;
}

interface NavHistoryState {
  stack: NavEntry[];
  index: number;
}

const TasksPage = lazy(() =>
  import('./components/tasks/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const ProjectsPage = lazy(() =>
  import('./components/projects/ProjectsPage').then((m) => ({
    default: m.ProjectsPage,
  }))
);
const NotesPage = lazy(() =>
  import('./components/notes/NotesPage').then((m) => ({ default: m.NotesPage }))
);
const FileExplorerPage = lazy(() =>
  import('./components/explorer/FileExplorerPage').then((m) => ({
    default: m.FileExplorerPage,
  }))
);
const CalendarPage = lazy(() =>
  import('./components/calendar/CalendarPage').then((m) => ({
    default: m.CalendarPage,
  }))
);
const SettingsPage = lazy(() =>
  import('./components/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);
const DesktopWidgetsPage = lazy(() =>
  import('./components/widgets/DesktopWidgetsPage').then((m) => ({
    default: m.DesktopWidgetsPage,
  }))
);

function triggerThemeChoreography(x: number, y: number, nextLight: boolean): void {
  const wave = document.createElement('div');
  wave.className = 'theme-ripple-wave';
  const maxR = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );
  const size = maxR * 2;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.background = nextLight
    ? 'radial-gradient(circle, rgba(255,255,255,0) 58%, rgba(167,139,250,0.28) 78%, rgba(54,197,240,0.18) 92%, rgba(255,255,255,0) 100%)'
    : 'radial-gradient(circle, rgba(8,13,27,0) 58%, rgba(117,69,245,0.32) 78%, rgba(54,197,240,0.20) 92%, rgba(8,13,27,0) 100%)';
  document.body.appendChild(wave);
  requestAnimationFrame(() => {
    wave.style.transform = 'translate(-50%, -50%) scale(1)';
    wave.style.opacity = '0';
  });
  setTimeout(() => {
    wave.remove();
  }, 750);

  const cards = document.querySelectorAll('main section, main article');
  cards.forEach((card, idx) => {
    const el = card as HTMLElement;
    el.classList.remove('animate-theme-settle');
    void el.offsetWidth;
    el.style.animationDelay = `${idx * 25}ms`;
    el.classList.add('animate-theme-settle');
  });
}

export function App() {
  const [navHistory, setNavHistory] = useState<NavHistoryState>({
    stack: [{ route: 'dashboard', taskId: null, projectId: null, noteId: null }],
    index: 0,
  });
  const lastNavCommandAtRef = useRef(0);
  const currentNav = navHistory.stack[navHistory.index] ?? {
    route: 'dashboard' as AppRouteId,
    taskId: null,
    projectId: null,
    noteId: null,
  };
  const activeRoute = currentNav.route;

  const navigateTo = useCallback(
    (
      route: AppRouteId,
      taskId: string | null = null,
      projectId: string | null = null,
      noteId: string | null = null,
      explorerLocation?: ExplorerLocation,
      explorerPreviewKey: string | null = null
    ) => {
      const nextExplorerLoc =
        route === 'explorer' ? explorerLocation ?? { kind: 'root' } : undefined;
      const nextPreviewKey = route === 'explorer' ? explorerPreviewKey : null;
      setNavHistory((prev) => {
        const curr = prev.stack[prev.index];
        if (
          curr &&
          curr.route === route &&
          curr.taskId === taskId &&
          curr.projectId === projectId &&
          curr.noteId === noteId &&
          JSON.stringify(curr.explorerLocation ?? null) ===
            JSON.stringify(nextExplorerLoc ?? null) &&
          (curr.explorerPreviewKey ?? null) === nextPreviewKey
        ) {
          return prev;
        }
        const nextStack = [
          ...prev.stack.slice(0, prev.index + 1),
          {
            route,
            taskId,
            projectId,
            noteId,
            explorerLocation: nextExplorerLoc,
            explorerPreviewKey: nextPreviewKey,
          },
        ];
        return { stack: nextStack, index: nextStack.length - 1 };
      });
    },
    []
  );

  const handleSelectRoute = useCallback(
    (route: AppRouteId) => {
      navigateTo(route, null, null, null);
    },
    [navigateTo]
  );

  const handleSelectTaskId = useCallback(
    (taskId: string | null) => {
      navigateTo('tasks', taskId, null, null);
    },
    [navigateTo]
  );

  const handleSelectProjectId = useCallback(
    (projectId: string | null) => {
      navigateTo('projects', null, projectId, null);
    },
    [navigateTo]
  );

  const handleSelectNoteId = useCallback(
    (noteId: string | null) => {
      navigateTo('notes', null, null, noteId);
    },
    [navigateTo]
  );

  const handleNavDirection = useCallback((direction: 'back' | 'forward') => {
    const now = performance.now();
    if (now - lastNavCommandAtRef.current < 120) {
      return;
    }
    lastNavCommandAtRef.current = now;
    setNavHistory((prev) => {
      if (direction === 'back') {
        if (prev.index <= 0) return prev;
        return { ...prev, index: prev.index - 1 };
      }
      if (prev.index >= prev.stack.length - 1) return prev;
      return { ...prev, index: prev.index + 1 };
    });
  }, []);

  const { settings, isLight, updateSettings, loading: settingsLoading } =
    useAppSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [isMaximized, setIsMaximized] = useState(false);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [dbHealth, setDbHealth] = useState<DatabaseHealthSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const appliedInitialSettingsRef = useRef(false);

  // Apply default landing page and initial App Lock once settings finish loading
  useEffect(() => {
    if (settingsLoading || appliedInitialSettingsRef.current) return;
    appliedInitialSettingsRef.current = true;

    const pageMap: Record<string, AppRouteId> = {
      Dashboard: 'dashboard',
      'My Tasks': 'tasks',
      Projects: 'projects',
      Notes: 'notes',
      'File Explorer': 'explorer',
      Calendar: 'calendar',
    };
    const targetRoute = pageMap[settings.general.defaultPage] ?? 'dashboard';
    if (targetRoute !== 'dashboard') {
      setNavHistory({
        stack: [{ route: targetRoute, taskId: null, projectId: null, noteId: null }],
        index: 0,
      });
    }
    if (settings.privacy.appLockEnabled && settings.privacy.pinConfigured) {
      setLocked(true);
    }
  }, [settingsLoading, settings.general.defaultPage, settings.privacy.appLockEnabled, settings.privacy.pinConfigured]);

  // Inactivity auto-lock timer
  useEffect(() => {
    if (
      !settings.privacy.appLockEnabled ||
      !settings.privacy.pinConfigured ||
      settings.privacy.autoLock === 'Never' ||
      locked
    ) {
      return;
    }
    const minsMap: Record<string, number> = {
      '5 minutes': 5,
      '15 minutes': 15,
      '30 minutes': 30,
    };
    const mins = minsMap[settings.privacy.autoLock];
    if (!mins) return;
    const ms = mins * 60_000;
    let timer = window.setTimeout(() => setLocked(true), ms);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLocked(true), ms);
    };
    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('mousedown', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('mousedown', resetTimer);
    };
  }, [
    settings.privacy.appLockEnabled,
    settings.privacy.pinConfigured,
    settings.privacy.autoLock,
    locked,
  ]);

  useEffect(() => {
    let active = true;
    const api = window.twhDesk;

    if (!api) {
      setError('Preload bridge (window.twhDesk) is unavailable.');
      return;
    }

    Promise.all([
      api.getAppInfo(),
      api.getDatabaseHealth(),
      api.isWindowMaximized(),
    ])
      .then(([info, health, maximized]) => {
        if (active) {
          setAppInfo(info);
          setDbHealth(health);
          setIsMaximized(maximized);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load runtime status.'
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          handleNavDirection('back');
          return;
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          handleNavDirection('forward');
          return;
        }
      }

      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) {
        return;
      }
      const num = Number(event.key);
      if (num >= 1 && num <= APP_ROUTES.length) {
        event.preventDefault();
        handleSelectRoute(APP_ROUTES[num - 1].id);
      }
    };

    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 3) {
        event.preventDefault();
        handleNavDirection('back');
      } else if (event.button === 4) {
        event.preventDefault();
        handleNavDirection('forward');
      }
    };

    const unsubscribeNav = window.twhDesk?.onNavCommand((dir) => {
      handleNavDirection(dir);
    });
    const unsubscribeData = window.twhDesk?.onDataChanged?.(() => {
      emitDataChanged();
    });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      unsubscribeNav?.();
      unsubscribeData?.();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [handleNavDirection, handleSelectRoute]);

  const handleToggleTheme = useCallback(
    (triggerEl: HTMLElement | null) => {
      const nextLight = !isLight;
      const rect = triggerEl?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (typeof docWithTransition.startViewTransition === 'function') {
        const transition = docWithTransition.startViewTransition(() => {
          document.body.classList.toggle('theme-light', nextLight);
          updateSettings((prev) => ({
            ...prev,
            appearance: {
              ...prev.appearance,
              theme: nextLight ? 'light' : 'dark',
            },
          }));
        });
        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 650,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
            triggerThemeChoreography(x, y, nextLight);
          })
          .catch(() => {
            triggerThemeChoreography(x, y, nextLight);
          });
      } else {
        updateSettings((prev) => ({
          ...prev,
          appearance: {
            ...prev.appearance,
            theme: nextLight ? 'light' : 'dark',
          },
        }));
        triggerThemeChoreography(x, y, nextLight);
      }
    },
    [isLight, updateSettings]
  );

  const handleMinimizeWindow = useCallback(() => {
    void window.twhDesk?.minimizeWindow();
  }, []);

  const handleToggleMaximizeWindow = useCallback(() => {
    void window.twhDesk?.toggleMaximizeWindow().then((maximized) => {
      setIsMaximized(maximized);
    });
  }, []);

  const handleCloseWindow = useCallback(() => {
    void window.twhDesk?.closeWindow();
  }, []);

  const currentRoute = getRouteById(activeRoute);

  return (
    <AppShell
      activeRoute={activeRoute}
      isLight={isLight}
      dbReady={Boolean(dbHealth?.ok)}
      appVersion={appInfo?.version ?? '0.1.0'}
      searchQuery={searchQuery}
      isMaximized={isMaximized}
      onSelectRoute={handleSelectRoute}
      onSearchChange={setSearchQuery}
      onToggleTheme={handleToggleTheme}
      onMinimizeWindow={handleMinimizeWindow}
      onToggleMaximizeWindow={handleToggleMaximizeWindow}
      onCloseWindow={handleCloseWindow}
    >
      {activeRoute === 'dashboard' ? (
        <Dashboard searchQuery={searchQuery} onNavigate={handleSelectRoute} />
      ) : activeRoute === 'tasks' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading My Tasks...
            </div>
          }
        >
          <TasksPage
            searchQuery={searchQuery}
            selectedTaskId={currentNav.taskId}
            onSelectTaskId={handleSelectTaskId}
          />
        </Suspense>
      ) : activeRoute === 'projects' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading Projects...
            </div>
          }
        >
          <ProjectsPage
            searchQuery={searchQuery}
            selectedProjectId={currentNav.projectId}
            onSelectProjectId={handleSelectProjectId}
            onOpenTask={(tid) => navigateTo('tasks', tid, null)}
          />
        </Suspense>
      ) : activeRoute === 'notes' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading Notes...
            </div>
          }
        >
          <NotesPage
            searchQuery={searchQuery}
            selectedNoteId={currentNav.noteId}
            onSelectNoteId={handleSelectNoteId}
          />
        </Suspense>
      ) : activeRoute === 'explorer' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading File Explorer...
            </div>
          }
        >
          <FileExplorerPage
            searchQuery={searchQuery}
            location={currentNav.explorerLocation ?? { kind: 'root' }}
            previewKey={currentNav.explorerPreviewKey ?? null}
            canGoBack={navHistory.index > 0}
            canGoForward={navHistory.index < navHistory.stack.length - 1}
            onNavigateExplorer={(loc, pKey = null) =>
              navigateTo('explorer', null, null, null, loc, pKey)
            }
            onGoBack={() => handleNavDirection('back')}
            onGoForward={() => handleNavDirection('forward')}
            onOpenProject={(pid) => navigateTo('projects', null, pid, null)}
            onOpenTask={(tid) => navigateTo('tasks', tid, null, null)}
            onOpenNote={(nid) => navigateTo('notes', null, null, nid)}
          />
        </Suspense>
      ) : activeRoute === 'calendar' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading Calendar...
            </div>
          }
        >
          <CalendarPage
            searchQuery={searchQuery}
            onOpenTask={(tid) => navigateTo('tasks', tid, null, null)}
            onOpenProject={(pid) => navigateTo('projects', null, pid, null)}
            onNavigateTasks={() => handleSelectRoute('tasks')}
            onNavigateNotes={() => handleSelectRoute('notes')}
          />
        </Suspense>
      ) : activeRoute === 'widgets' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading Desktop Widgets...
            </div>
          }
        >
          <DesktopWidgetsPage
            onNavigateIntegrations={() => handleSelectRoute('settings')}
          />
        </Suspense>
      ) : activeRoute === 'settings' ? (
        <Suspense
          fallback={
            <div className="col-span-12 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl font-body text-body-md text-on-surface-variant">
              Loading Settings...
            </div>
          }
        >
          <SettingsPage
            appInfo={appInfo}
            dbHealth={dbHealth}
            onOpenWidgets={() => handleSelectRoute('widgets')}
          />
        </Suspense>
      ) : (
        <ModulePlaceholder
          route={currentRoute}
          searchQuery={searchQuery}
          appInfo={appInfo}
          dbHealth={dbHealth}
          error={error}
        />
      )}
      {locked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface/95 backdrop-blur-md p-4">
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              const ok = await window.twhDesk?.verifyAppPin(unlockPin);
              if (ok) {
                setLocked(false);
                setUnlockPin('');
                setUnlockError('');
              } else {
                setUnlockError('Incorrect PIN. Please try again.');
              }
            }}
            className="w-full max-w-sm rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4 text-center"
          >
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/35">
              <span className="material-symbols-outlined text-2xl">lock</span>
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                TWH Desk Locked
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Enter your local PIN to unlock your workspace.
              </p>
            </div>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              required
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              placeholder="••••"
              className="rounded-lg border border-outline bg-surface-container-low px-4 py-2.5 text-center font-mono text-lg tracking-widest text-on-surface focus:border-primary focus:outline-none"
            />
            {unlockError && (
              <p className="font-body text-body-sm text-error">{unlockError}</p>
            )}
            <button type="submit" className="twh-btn twh-btn-primary w-full">
              Unlock Workspace
            </button>
          </form>
        </div>
      )}
      <NotificationEngine />
    </AppShell>
  );
}
