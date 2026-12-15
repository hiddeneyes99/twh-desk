import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import type {
  AppRouteTarget,
  GlobalSearchHit,
  GlobalSearchHitKind,
  GlobalSearchResult,
  NotificationAlert,
  NotificationAlertKind,
} from '../../../shared/workspace';
import { APP_ROUTES, type AppRouteId, type NavRouteConfig } from '../../navigation/routes';

interface TopBarProps {
  currentRoute: NavRouteConfig;
  searchQuery: string;
  isMaximized: boolean;
  userName?: string;
  onSearchChange: (value: string) => void;
  onSelectRoute: (route: AppRouteId) => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
  onToggleTheme: (triggerEl: HTMLElement | null) => void;
  onOpenMobileMenu: () => void;
  onMinimizeWindow: () => void;
  onToggleMaximizeWindow: () => void;
  onCloseWindow: () => void;
}

function getHitIcon(kind: GlobalSearchHitKind): string {
  switch (kind) {
    case 'task':
      return 'check_circle';
    case 'subtask':
      return 'checklist';
    case 'project':
      return 'folder_open';
    case 'note':
      return 'description';
    case 'file':
      return 'draft';
    case 'calendar_event':
      return 'event';
  }
}

function getHitAccentClass(kind: GlobalSearchHitKind): string {
  switch (kind) {
    case 'task':
      return 'text-tertiary';
    case 'subtask':
      return 'text-secondary';
    case 'project':
      return 'text-primary';
    case 'note':
      return 'text-warning';
    case 'file':
      return 'text-on-surface-variant';
    case 'calendar_event':
      return 'text-success';
  }
}

function getAlertMeta(kind: NotificationAlertKind): {
  icon: string;
  colorClass: string;
  badgeClass: string;
  label: string;
} {
  switch (kind) {
    case 'overdue_task':
      return {
        icon: 'warning',
        colorClass: 'text-error',
        badgeClass: 'border-error/30 bg-error/15 text-error',
        label: 'Overdue',
      };
    case 'due_today_task':
      return {
        icon: 'schedule',
        colorClass: 'text-warning',
        badgeClass: 'border-warning/30 bg-warning/15 text-warning',
        label: 'Due Today',
      };
    case 'upcoming_event':
      return {
        icon: 'event',
        colorClass: 'text-tertiary',
        badgeClass: 'border-tertiary/30 bg-tertiary/15 text-tertiary',
        label: 'Upcoming',
      };
  }
}

export function TopBar({
  currentRoute,
  searchQuery,
  isMaximized,
  userName = DEFAULT_SETTINGS.general.userName,
  onSearchChange,
  onSelectRoute,
  onNavigateTarget,
  onToggleTheme,
  onOpenMobileMenu,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onCloseWindow,
}: TopBarProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchResult, setSearchResult] = useState<GlobalSearchResult | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationAlert[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const searchRequestSeq = useRef(0);

  const navigateToTarget = useCallback(
    (target: AppRouteTarget) => {
      if (onNavigateTarget) {
        onNavigateTarget(target);
      } else {
        onSelectRoute(target.route);
      }
    },
    [onNavigateTarget, onSelectRoute]
  );

  const fetchNotifications = useCallback(async () => {
    const api = window.twhDesk;
    if (!api?.getNotifications) return;
    setNotifLoading(true);
    setNotifError(null);
    try {
      const items = await api.getNotifications();
      setNotifications(items);
    } catch (err) {
      setNotifError(
        err instanceof Error ? err.message : 'Unable to load notifications.'
      );
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
    const api = window.twhDesk;
    if (!api?.onEntityChanged) return;
    let timer: number | undefined;
    const unsubscribe = api.onEntityChanged((event) => {
      if (event.domain === 'tasks' || event.domain === 'calendar') {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          void fetchNotifications();
        }, 180);
      }
    });
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      unsubscribe();
    };
  }, [fetchNotifications]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setNotifOpen(false);
        searchInputRef.current?.focus();
        setPaletteOpen(true);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
        setNotifOpen(false);
        searchInputRef.current?.blur();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setPaletteOpen(false);
      }
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(target)
      ) {
        setNotifOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const trimmedQuery = searchQuery.trim();

  useEffect(() => {
    if (!paletteOpen || !trimmedQuery) {
      setSearchResult(null);
      setSearchLoading(false);
      return;
    }

    const api = window.twhDesk;
    if (!api?.globalSearch) return;

    const seq = ++searchRequestSeq.current;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      api
        .globalSearch(trimmedQuery)
        .then((res) => {
          if (searchRequestSeq.current === seq) {
            setSearchResult(res);
          }
        })
        .catch(() => {
          if (searchRequestSeq.current === seq) {
            setSearchResult(null);
          }
        })
        .finally(() => {
          if (searchRequestSeq.current === seq) {
            setSearchLoading(false);
          }
        });
    }, 150);

    return () => {
      window.clearTimeout(timer);
    };
  }, [paletteOpen, trimmedQuery]);

  const query = trimmedQuery.toLowerCase();
  const matchingRoutes = useMemo(
    () =>
      APP_ROUTES.filter(
        (r) =>
          !query ||
          r.label.toLowerCase().includes(query) ||
          r.summary.toLowerCase().includes(query)
      ),
    [query]
  );
  const showThemeCommand =
    !query || 'toggle dark light appearance theme'.includes(query);

  const searchSections = useMemo(() => {
    if (!searchResult || !trimmedQuery) return [];
    const sections: { label: string; hits: GlobalSearchHit[] }[] = [
      { label: 'Tasks', hits: searchResult.tasks },
      { label: 'Subtasks', hits: searchResult.subtasks },
      { label: 'Projects', hits: searchResult.projects },
      { label: 'Notes', hits: searchResult.notes },
      { label: 'Files', hits: searchResult.files },
      { label: 'Calendar Events', hits: searchResult.events },
    ];
    return sections.filter((s) => s.hits.length > 0);
  }, [searchResult, trimmedQuery]);

  const totalEntityHits = useMemo(
    () => searchSections.reduce((sum, s) => sum + s.hits.length, 0),
    [searchSections]
  );

  const avatarInitial =
    (userName || DEFAULT_SETTINGS.general.userName).trim().charAt(0).toUpperCase() ||
    'A';

  return (
    <header className="twh-drag-region sticky top-0 z-30 h-16 shrink-0 grid grid-cols-[auto_1fr_auto] md:grid-cols-[1fr_minmax(0,36rem)_1fr] items-center gap-gutter-lg border-b border-outline-variant bg-surface/95 backdrop-blur-md px-page-margin">
      {/* Left: Mobile Drawer Trigger + Subtle Active Location Label */}
      <div className="twh-no-drag flex items-center gap-gutter-sm min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            menu
          </span>
        </button>
        <span
          data-design-text-token="label-lg"
          className="hidden lg:inline-flex items-center gap-1.5 font-label text-label-lg text-on-surface-variant truncate"
        >
          <span
            className="material-symbols-outlined text-base text-secondary"
            aria-hidden="true"
          >
            {currentRoute.icon}
          </span>
          <span className="text-on-surface">{currentRoute.label}</span>
        </span>
      </div>

      {/* Center: Stitch Pill Global Command Search + Interactive Dropdown */}
      <div ref={searchContainerRef} className="twh-no-drag relative flex items-center w-full">
        <label
          id="command-search-shell"
          data-component-id="input-field-icon"
          data-component-type="input-field"
          data-component-variant="with-icon"
          className="group relative flex w-full items-center gap-2.5 rounded-full border border-outline bg-surface-container-low/90 px-3.5 py-1.5 shadow-inner transition-all duration-state-change focus-within:border-primary/70 focus-within:bg-surface-container focus-within:ring-2 focus-within:ring-primary/25 focus-within:shadow-lg focus-within:shadow-primary/15"
        >
          <span data-design-text-token="label-lg" className="sr-only font-label text-label-lg">
            Global Search
          </span>
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-secondary transition-colors duration-state-change group-focus-within:bg-primary group-focus-within:text-on-primary">
            <span aria-hidden="true" className="material-symbols-outlined text-base">
              search
            </span>
          </span>
          <input
            ref={searchInputRef}
            id="global-search"
            type="search"
            autoComplete="off"
            value={searchQuery}
            onFocus={() => setPaletteOpen(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setPaletteOpen(true);
            }}
            placeholder="Search tasks, notes, projects or run a command..."
            className="w-full min-w-0 border-0 bg-transparent p-0 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-0"
          />
          <span className="hidden sm:inline-flex shrink-0 items-center gap-1">
            <kbd
              data-design-text-token="mono-sm"
              className="inline-flex items-center rounded border border-outline border-b-2 bg-surface-container-high px-1.5 py-0.5 font-mono text-mono-sm text-on-surface-variant"
            >
              Ctrl
            </kbd>
            <kbd
              data-design-text-token="mono-sm"
              className="inline-flex items-center rounded border border-outline border-b-2 bg-surface-container-high px-1.5 py-0.5 font-mono text-mono-sm text-secondary"
            >
              K
            </kbd>
          </span>
        </label>

        {paletteOpen && (
          <div
            id="command-palette-dropdown"
            className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-lg border border-outline bg-surface-container p-2 shadow-xl shadow-primary/15"
          >
            <div className="px-2.5 py-1.5 flex items-center justify-between">
              <span
                data-design-text-token="label-sm"
                className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider"
              >
                {trimmedQuery
                  ? searchLoading
                    ? 'Searching Workspace...'
                    : `Workspace Results (${totalEntityHits})`
                  : 'Quick Jump & Commands'}
              </span>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-on-surface-variant"
              >
                Esc to close
              </span>
            </div>

            <div className="max-h-[400px] overflow-y-auto flex flex-col gap-2 pr-0.5">
              {trimmedQuery && searchSections.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {searchSections.map((section) => (
                    <div key={section.label} className="flex flex-col gap-0.5">
                      <div className="px-2.5 pt-1 font-label text-label-sm text-secondary">
                        {section.label}
                      </div>
                      {section.hits.map((hit) => (
                        <button
                          key={`${hit.kind}-${hit.id}`}
                          type="button"
                          onClick={() => {
                            navigateToTarget(hit.target);
                            setPaletteOpen(false);
                          }}
                          className="cmd-item flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left hover:bg-surface-container-high"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`material-symbols-outlined text-lg shrink-0 ${getHitAccentClass(
                                hit.kind
                              )}`}
                              aria-hidden="true"
                            >
                              {getHitIcon(hit.kind)}
                            </span>
                            <span className="min-w-0 flex flex-col">
                              <span
                                data-design-text-token="body-sm"
                                className="font-body text-body-sm text-on-surface truncate"
                              >
                                {hit.title}
                              </span>
                              {hit.subtitle && (
                                <span className="font-body text-[11px] text-on-surface-variant truncate">
                                  {hit.subtitle}
                                </span>
                              )}
                            </span>
                          </span>
                          {hit.badge && (
                            <span className="shrink-0 rounded-full border border-outline-variant bg-surface-container-low px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant">
                              {hit.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {(showThemeCommand || matchingRoutes.length > 0) && (
                <ul id="command-palette-list" className="flex flex-col gap-0.5">
                  {trimmedQuery && searchSections.length > 0 && (
                    <li className="px-2.5 pt-1 border-t border-outline-variant font-label text-label-sm text-on-surface-variant">
                      Commands &amp; Navigation
                    </li>
                  )}

                  {showThemeCommand && (
                    <li>
                      <button
                        type="button"
                        onClick={(e) => {
                          setPaletteOpen(false);
                          onToggleTheme(e.currentTarget);
                        }}
                        className="cmd-item flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-surface-container-high"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="material-symbols-outlined text-lg text-tertiary"
                            aria-hidden="true"
                          >
                            contrast
                          </span>
                          <span
                            data-design-text-token="body-sm"
                            className="font-body text-body-sm text-on-surface"
                          >
                            Toggle Dark / Light Appearance
                          </span>
                        </span>
                        <span
                          data-design-text-token="label-sm"
                          className="font-label text-label-sm text-tertiary"
                        >
                          Theme
                        </span>
                      </button>
                    </li>
                  )}

                  {matchingRoutes.map((route) => (
                    <li key={route.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigateToTarget({ route: route.id });
                          setPaletteOpen(false);
                        }}
                        className="cmd-item flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-surface-container-high"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="material-symbols-outlined text-lg text-secondary"
                            aria-hidden="true"
                          >
                            {route.icon}
                          </span>
                          <span
                            data-design-text-token="body-sm"
                            className="font-body text-body-sm text-on-surface"
                          >
                            Go to {route.label}
                          </span>
                        </span>
                        <span
                          data-design-text-token="mono-sm"
                          className="font-mono text-mono-sm text-on-surface-variant"
                        >
                          {route.shortcut}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {trimmedQuery &&
                !searchLoading &&
                searchSections.length === 0 &&
                !showThemeCommand &&
                matchingRoutes.length === 0 && (
                  <div className="px-3 py-6 text-center font-body text-body-sm text-on-surface-variant">
                    No matching tasks, notes, projects, files, or commands for &ldquo;{trimmedQuery}&rdquo;.
                  </div>
                )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Notifications, Avatar & Custom Windows Controls */}
      <div className="twh-no-drag flex items-center justify-end gap-gutter-md">
        <div ref={notifContainerRef} className="relative">
          <button
            id="notif-btn"
            type="button"
            aria-label={
              notifications.length > 0
                ? `Notifications (${notifications.length} alerts)`
                : 'Notifications'
            }
            aria-expanded={notifOpen}
            title="Notifications"
            onClick={() => {
              setNotifOpen((prev) => {
                const next = !prev;
                if (next) {
                  void fetchNotifications();
                }
                return next;
              });
            }}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant transition-colors duration-state-change hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              notifications
            </span>
            {notifications.length > 0 && (
              <span
                data-component-id="badge-numeric"
                data-component-type="badge"
                data-component-variant="numeric"
                aria-hidden="true"
                className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-on-error"
              >
                <span
                  data-design-text-token="label-sm"
                  className="font-label text-label-sm tabular-nums"
                >
                  {notifications.length > 99 ? '99+' : notifications.length}
                </span>
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label="Workspace notifications"
              className="animate-modal-enter absolute right-0 top-full z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-lg border border-outline bg-surface-container shadow-xl shadow-primary/15"
            >
              <header className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-base text-secondary"
                    aria-hidden="true"
                  >
                    notifications_active
                  </span>
                  <span className="font-headline text-title-md text-on-surface">
                    Notifications
                  </span>
                  {notifications.length > 0 && (
                    <span className="rounded-full bg-error/15 px-2 py-0.5 font-mono text-mono-sm text-error tabular-nums">
                      {notifications.length}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void fetchNotifications()}
                  aria-label="Refresh notifications"
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <span
                    className={`material-symbols-outlined text-base ${
                      notifLoading ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                </button>
              </header>

              <div className="max-h-80 overflow-y-auto p-1.5">
                {notifError ? (
                  <div className="rounded-md border border-error/30 bg-error/10 p-3 font-body text-body-sm text-error">
                    {notifError}
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
                    <span
                      className="material-symbols-outlined text-2xl text-success"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <p className="font-title text-title-md text-on-surface">
                      All caught up
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No overdue tasks, due-today deadlines, or upcoming events.
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {notifications.map((alert) => {
                      const meta = getAlertMeta(alert.kind);
                      return (
                        <li key={alert.id}>
                          <button
                            type="button"
                            onClick={() => {
                              navigateToTarget(alert.target);
                              setNotifOpen(false);
                            }}
                            className="flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors duration-state-change hover:bg-surface-container-high"
                          >
                            <span
                              className={`material-symbols-outlined text-lg mt-0.5 shrink-0 ${meta.colorClass}`}
                              aria-hidden="true"
                            >
                              {meta.icon}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-title text-title-md text-on-surface truncate">
                                  {alert.title}
                                </span>
                                <span
                                  className={`shrink-0 rounded-full border px-1.5 py-0.5 font-label text-[10px] ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                              <p className="font-body text-body-sm text-on-surface-variant truncate">
                                {alert.subtitle}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <footer className="flex items-center justify-between border-t border-outline-variant bg-surface-container-low px-3.5 py-2">
                <button
                  type="button"
                  onClick={() => {
                    navigateToTarget({ route: 'tasks' });
                    setNotifOpen(false);
                  }}
                  className="font-label text-label-sm text-secondary hover:underline"
                >
                  Open My Tasks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigateToTarget({ route: 'calendar' });
                    setNotifOpen(false);
                  }}
                  className="font-label text-label-sm text-tertiary hover:underline"
                >
                  Open Calendar
                </button>
              </footer>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label="User profile"
          title={`${userName || 'User'} — Open Settings`}
          onClick={() => navigateToTarget({ route: 'settings' })}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-secondary/50 bg-primary-container text-on-primary-container"
        >
          <span data-design-text-token="label-lg" className="font-label text-label-lg">
            {avatarInitial}
          </span>
        </button>

        <div
          className="ml-2 flex items-center border-l border-outline-variant pl-3 gap-1"
          aria-label="Window controls"
        >
          <button
            type="button"
            onClick={onMinimizeWindow}
            aria-label="Minimize window"
            className="inline-flex h-8 w-8 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              minimize
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleMaximizeWindow}
            aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
            className="inline-flex h-8 w-8 items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {isMaximized ? 'filter_none' : 'crop_square'}
            </span>
          </button>
          <button
            type="button"
            onClick={onCloseWindow}
            aria-label="Close window"
            className="inline-flex h-8 w-8 items-center justify-center rounded text-on-surface-variant hover:bg-error/20 hover:text-error"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
