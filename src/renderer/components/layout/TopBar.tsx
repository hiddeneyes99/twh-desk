import { useEffect, useRef, useState } from 'react';
import { APP_ROUTES, type AppRouteId, type NavRouteConfig } from '../../navigation/routes';

interface TopBarProps {
  currentRoute: NavRouteConfig;
  searchQuery: string;
  isMaximized: boolean;
  onSearchChange: (value: string) => void;
  onSelectRoute: (route: AppRouteId) => void;
  onToggleTheme: (triggerEl: HTMLElement | null) => void;
  onOpenMobileMenu: () => void;
  onMinimizeWindow: () => void;
  onToggleMaximizeWindow: () => void;
  onCloseWindow: () => void;
}

export function TopBar({
  currentRoute,
  searchQuery,
  isMaximized,
  onSearchChange,
  onSelectRoute,
  onToggleTheme,
  onOpenMobileMenu,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onCloseWindow,
}: TopBarProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setPaletteOpen(true);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
        searchInputRef.current?.blur();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setPaletteOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const query = searchQuery.trim().toLowerCase();
  const matchingRoutes = APP_ROUTES.filter(
    (r) =>
      !query ||
      r.label.toLowerCase().includes(query) ||
      r.summary.toLowerCase().includes(query)
  );
  const showThemeCommand =
    !query ||
    'toggle dark light appearance theme'.includes(query);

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
                Quick Jump &amp; Commands
              </span>
              <span
                data-design-text-token="mono-sm"
                className="font-mono text-mono-sm text-on-surface-variant"
              >
                Esc to close
              </span>
            </div>

            <ul id="command-palette-list" className="flex flex-col gap-0.5">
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
                      onSelectRoute(route.id);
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
          </div>
        )}
      </div>

      {/* Right: Notifications, Avatar & Custom Windows Controls */}
      <div className="twh-no-drag flex items-center justify-end gap-gutter-md">
        <button
          id="notif-btn"
          type="button"
          aria-label="Notifications"
          title="Notifications (coming in Settings & Inbox phase)"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded border border-outline-variant bg-surface-container text-on-surface-variant transition-colors duration-state-change hover:bg-surface-container-high hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            notifications
          </span>
        </button>

        <button
          type="button"
          aria-label="User profile"
          onClick={() => onSelectRoute('settings')}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-secondary/50 bg-primary-container text-on-primary-container"
        >
          <span data-design-text-token="label-lg" className="font-label text-label-lg">
            A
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
