import { useRef, useState } from 'react';
import type { AppRouteTarget } from '../../../shared/workspace';
import logoUrl from '../../../../Logo.png';
import cyberShieldUrl from '../../../../Neon Hooded TWH Cyber Shield.png';
import {
  APP_ROUTES,
  type AppRouteId,
  type NavRouteConfig,
} from '../../navigation/routes';

interface SidebarProps {
  activeRoute: AppRouteId;
  collapsed: boolean;
  mobileOpen: boolean;
  isLight: boolean;
  dbReady: boolean;
  appVersion: string;
  onSelectRoute: (route: AppRouteId) => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
  onToggleCollapse: () => void;
  onToggleTheme: (triggerEl: HTMLElement | null) => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeRoute,
  collapsed,
  mobileOpen,
  isLight,
  dbReady,
  appVersion,
  onSelectRoute,
  onNavigateTarget,
  onToggleCollapse,
  onToggleTheme,
  onCloseMobile,
}: SidebarProps) {
  const [popKey, setPopKey] = useState(0);
  const [themeAnimKey, setThemeAnimKey] = useState(0);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const themeIconBtnRef = useRef<HTMLButtonElement>(null);

  const handleCollapseClick = () => {
    setPopKey((k) => k + 1);
    onToggleCollapse();
  };

  const handleThemeTrigger = (el: HTMLElement | null) => {
    setThemeAnimKey((k) => k + 1);
    onToggleTheme(el);
  };

  const renderNavItem = (route: NavRouteConfig, idx: number) => {
    const isActive = activeRoute === route.id;
    return (
      <button
        key={route.id}
        type="button"
        data-nav={route.label}
        aria-current={isActive ? 'page' : undefined}
        title={collapsed ? `${route.label} (${route.shortcut})` : undefined}
        onClick={() => {
          if (onNavigateTarget) {
            onNavigateTarget({ route: route.id });
          } else {
            onSelectRoute(route.id);
          }
          onCloseMobile();
        }}
        className={`nav-item flex items-center gap-gutter-md rounded-lg px-4 py-3 text-left transition-colors duration-state-change ${
          isActive
            ? 'bg-primary text-on-primary shadow-md shadow-primary/30'
            : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <span
          key={`${route.id}-${popKey}`}
          className={`material-symbols-outlined text-[22px] shrink-0 ${
            popKey > 0 ? 'animate-icon-pop' : ''
          }`}
          style={{
            animationDelay: popKey > 0 ? `${idx * 24}ms` : undefined,
            fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0",
          }}
          aria-hidden="true"
        >
          {route.icon}
        </span>
        <span
          data-design-text-token="title-md"
          className={`sidebar-label font-title text-title-md ${
            collapsed ? 'hidden' : ''
          }`}
        >
          {route.label}
        </span>
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-surface/75 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Primary Sidebar"
        className={`fixed md:sticky top-0 left-0 z-40 h-screen shrink-0 border-r border-outline-variant bg-surface-container-low p-gutter-lg transition-transform duration-surface-enter md:translate-x-0 ${
          collapsed ? 'w-20 sidebar-collapsed' : 'w-60'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-full flex flex-col justify-between overflow-y-auto pr-0.5">
          <div className="flex flex-col gap-gutter-lg">
            {/* Brand Hierarchy (Exact Stitch Reference) */}
            <div
              id="sidebar-brand-card"
              className="flex flex-col transition-colors duration-surface-enter"
            >
              <div id="sidebar-logo-row" className="flex items-center justify-between">
                <div
                  id="sidebar-logo-wrap"
                  className="inline-flex items-center justify-center transition-all duration-surface-enter"
                >
                  <img
                    src={logoUrl}
                    alt="TWH Shield Logo"
                    className="h-11 w-11 shrink-0 object-contain"
                  />
                </div>
              </div>

              <div
                className={`sidebar-label mt-2 flex flex-col items-center text-center ${
                  collapsed ? 'hidden' : ''
                }`}
              >
                <div
                  id="sidebar-avatar-wrap"
                  className="inline-flex items-center justify-center transition-all duration-surface-enter"
                >
                  <img
                    src={cyberShieldUrl}
                    alt="TWH Desk Cyber Guardian"
                    className="w-28 h-auto object-contain"
                  />
                </div>
                <div
                  data-design-text-token="headline-md"
                  className="mt-2.5 font-headline text-headline-md text-on-surface leading-tight"
                >
                  TWH Desk
                </div>
                <div
                  data-design-text-token="label-sm"
                  className="mt-0.5 font-label text-label-sm text-on-surface-variant"
                >
                  Your Desktop. Your Command Center.
                </div>
              </div>
            </div>

            {/* Sidebar Collapse / Open Toggle */}
            <div>
              <button
                id="sidebar-toggle"
                type="button"
                onClick={handleCollapseClick}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-outline-variant bg-surface-container/70 px-4 text-on-surface-variant transition-colors duration-state-change hover:border-secondary/40 hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
              >
                <span
                  key={popKey}
                  id="sidebar-toggle-icon"
                  className={`material-symbols-outlined text-[22px] shrink-0 ${
                    popKey > 0 ? 'animate-icon-pop' : ''
                  }`}
                  aria-hidden="true"
                >
                  {collapsed ? 'chevron_right' : 'chevron_left'}
                </span>
                <span
                  data-design-text-token="title-md"
                  className={`sidebar-label font-title text-title-md ${
                    collapsed ? 'hidden' : ''
                  }`}
                >
                  Collapse
                </span>
              </button>
            </div>

            {/* Primary Navigation */}
            <nav aria-label="Primary Navigation" className="flex flex-col gap-1.5">
              {APP_ROUTES.map(renderNavItem)}
            </nav>
          </div>

          {/* Sidebar Footer: Dark/Light Switch + Offline-First Status */}
          <div className="mt-4 flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-md">
            <div
              id="sidebar-footer-theme-row"
              className="flex items-center justify-between px-2"
            >
              <div className="flex items-center gap-gutter-sm text-on-surface-variant">
                <button
                  ref={themeIconBtnRef}
                  id="theme-icon-btn"
                  type="button"
                  onClick={() => handleThemeTrigger(themeIconBtnRef.current)}
                  aria-label="Toggle theme"
                  className="inline-flex items-center justify-center rounded p-1 hover:bg-surface-container-high cursor-pointer"
                >
                  <span
                    key={themeAnimKey}
                    id="theme-icon"
                    className={`material-symbols-outlined text-base shrink-0 ${
                      isLight ? 'text-warning' : 'text-secondary'
                    } ${themeAnimKey > 0 ? 'animate-theme-icon' : ''}`}
                    aria-hidden="true"
                  >
                    {isLight ? 'light_mode' : 'dark_mode'}
                  </span>
                </button>
                <span
                  id="theme-label"
                  data-design-text-token="label-lg"
                  className={`sidebar-label font-label text-label-lg text-on-surface ${
                    collapsed ? 'hidden' : ''
                  }`}
                >
                  {isLight ? 'Light' : 'Dark'}
                </span>
              </div>

              <button
                ref={themeBtnRef}
                id="theme-toggle-btn"
                type="button"
                role="switch"
                aria-checked={!isLight}
                aria-label="Toggle Dark or Light theme"
                onClick={() => handleThemeTrigger(themeBtnRef.current)}
                className={`sidebar-label relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-state-change ${
                  collapsed ? 'hidden' : ''
                } ${isLight ? 'bg-surface-container-highest' : 'bg-primary'}`}
              >
                <span
                  id="theme-toggle-knob"
                  className={`inline-block h-4 w-4 rounded-full transition-transform duration-state-change ${
                    isLight
                      ? 'translate-x-0 bg-primary'
                      : 'translate-x-4 bg-on-primary'
                  }`}
                />
              </button>
            </div>

            <div
              id="sidebar-footer-status-row"
              className="flex items-center justify-between px-2"
            >
              <div className="flex items-center gap-gutter-sm">
                <span
                  data-component-id="badge-dot"
                  data-component-type="badge"
                  data-component-variant="dot"
                  role="status"
                  aria-label={
                    dbReady
                      ? 'Offline-first local workspace active'
                      : 'Initializing local workspace'
                  }
                  className={`inline-block h-2 w-2 rounded-full shrink-0 ${
                    dbReady ? 'bg-tertiary' : 'bg-warning'
                  }`}
                />
                <span
                  data-design-text-token="label-sm"
                  className={`sidebar-label font-label text-label-sm text-on-surface-variant ${
                    collapsed ? 'hidden' : ''
                  }`}
                >
                  Offline-First
                </span>
              </div>
              <span
                data-design-text-token="mono-sm"
                className={`sidebar-label font-mono text-mono-sm text-on-surface-variant tabular-nums ${
                  collapsed ? 'hidden' : ''
                }`}
              >
                v{appVersion}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
