import { useCallback, useState, type ReactNode } from 'react';
import type { AppRouteTarget } from '../../../shared/workspace';
import { getRouteById, type AppRouteId } from '../../navigation/routes';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppShellProps {
  activeRoute: AppRouteId;
  isLight: boolean;
  dbReady: boolean;
  appVersion: string;
  searchQuery: string;
  isMaximized: boolean;
  sidebarCollapsed?: boolean;
  userName?: string;
  onToggleSidebarCollapse?: () => void;
  onSelectRoute: (route: AppRouteId) => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
  onSearchChange: (value: string) => void;
  onToggleTheme: (triggerEl: HTMLElement | null) => void;
  onMinimizeWindow: () => void;
  onToggleMaximizeWindow: () => void;
  onCloseWindow: () => void;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  isLight,
  dbReady,
  appVersion,
  searchQuery,
  isMaximized,
  sidebarCollapsed,
  userName,
  onToggleSidebarCollapse,
  onSelectRoute,
  onNavigateTarget,
  onSearchChange,
  onToggleTheme,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onCloseWindow,
  children,
}: AppShellProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isCollapsed = sidebarCollapsed ?? internalCollapsed;
  const handleToggleCollapse = useCallback(() => {
    if (onToggleSidebarCollapse) {
      onToggleSidebarCollapse();
    } else {
      setInternalCollapsed((prev) => !prev);
    }
  }, [onToggleSidebarCollapse]);

  const currentRoute = getRouteById(activeRoute);

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body antialiased selection:bg-primary selection:text-on-primary">
      <Sidebar
        activeRoute={activeRoute}
        collapsed={isCollapsed}
        mobileOpen={mobileOpen}
        isLight={isLight}
        dbReady={dbReady}
        appVersion={appVersion}
        onSelectRoute={onSelectRoute}
        onNavigateTarget={onNavigateTarget}
        onToggleCollapse={handleToggleCollapse}
        onToggleTheme={onToggleTheme}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          currentRoute={currentRoute}
          searchQuery={searchQuery}
          isMaximized={isMaximized}
          userName={userName}
          onSearchChange={onSearchChange}
          onSelectRoute={onSelectRoute}
          onNavigateTarget={onNavigateTarget}
          onToggleTheme={onToggleTheme}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onMinimizeWindow={onMinimizeWindow}
          onToggleMaximizeWindow={onToggleMaximizeWindow}
          onCloseWindow={onCloseWindow}
        />

        <main
          className="flex-1 p-page-margin grid grid-cols-12 gap-gutter-lg content-start"
          aria-label={currentRoute.label}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
