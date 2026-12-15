import { useState, type ReactNode } from 'react';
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
  onSelectRoute: (route: AppRouteId) => void;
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
  onSelectRoute,
  onSearchChange,
  onToggleTheme,
  onMinimizeWindow,
  onToggleMaximizeWindow,
  onCloseWindow,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentRoute = getRouteById(activeRoute);

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body antialiased selection:bg-primary selection:text-on-primary">
      <Sidebar
        activeRoute={activeRoute}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileOpen}
        isLight={isLight}
        dbReady={dbReady}
        appVersion={appVersion}
        onSelectRoute={onSelectRoute}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onToggleTheme={onToggleTheme}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          currentRoute={currentRoute}
          searchQuery={searchQuery}
          isMaximized={isMaximized}
          onSearchChange={onSearchChange}
          onSelectRoute={onSelectRoute}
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
