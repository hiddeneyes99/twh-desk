import { useCallback, useEffect, useMemo, useState } from 'react';
import logoUrl from '../../../../Logo.png';
import cyberShieldUrl from '../../../../Neon Hooded TWH Cyber Shield.png';
import type { AppInfo } from '../../../shared/ipc';
import type { NoteExportFormat } from '../../../shared/notes';
import type { ProjectProgressMode } from '../../../shared/projects';
import {
  DEFAULT_SETTINGS,
  type BackupInfo,
  type IntegrityCheckResult,
  type SettingsSectionKey,
  type SettingsState,
  type StorageUsageReport,
} from '../../../shared/settings';
import type { TaskPriority } from '../../../shared/tasks';
import type { WidgetZMode } from '../../../shared/widgets';
import type { AppRouteTarget, PrimaryRouteId } from '../../../shared/workspace';
import { APP_ROUTES } from '../../navigation/routes';
import { ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';

interface SettingsPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

type SettingsCategoryId =
  | 'general'
  | 'appearance'
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'notesFiles'
  | 'calendar'
  | 'notifications'
  | 'widgets'
  | 'dataStorage'
  | 'privacySecurity'
  | 'integrations'
  | 'about';

interface CategoryNavItem {
  id: SettingsCategoryId;
  sectionKey: SettingsSectionKey;
  label: string;
  icon: string;
  description: string;
}

const CATEGORIES: readonly CategoryNavItem[] = [
  {
    id: 'general',
    sectionKey: 'general',
    label: 'General',
    icon: 'tune',
    description: 'Profile, startup behavior, tray behavior, and default route.',
  },
  {
    id: 'appearance',
    sectionKey: 'appearance',
    label: 'Appearance',
    icon: 'palette',
    description: 'Theme mode, density, sidebar state, animations, and accent.',
  },
  {
    id: 'dashboard',
    sectionKey: 'dashboard',
    label: 'Dashboard',
    icon: 'dashboard',
    description: 'Card visibility, card ordering, focus duration, and banner.',
  },
  {
    id: 'tasks',
    sectionKey: 'tasks',
    label: 'Tasks',
    icon: 'check_circle',
    description: 'Default view, priority, category, sorting, and confirmations.',
  },
  {
    id: 'projects',
    sectionKey: 'projects',
    label: 'Projects',
    icon: 'folder_open',
    description: 'Default workspace layout, progress mode, and archive view.',
  },
  {
    id: 'notesFiles',
    sectionKey: 'notesFiles',
    label: 'Notes & Files',
    icon: 'description',
    description: 'TipTap editor mode, autosave debounce, spellcheck, and exports.',
  },
  {
    id: 'calendar',
    sectionKey: 'calendar',
    label: 'Calendar',
    icon: 'calendar_today',
    description: 'Week start, clock format, 3D clock toggle, and task overlay.',
  },
  {
    id: 'notifications',
    sectionKey: 'notifications',
    label: 'Notifications',
    icon: 'notifications',
    description: 'Native Windows toasts, lead times, sound, and focus alerts.',
  },
  {
    id: 'widgets',
    sectionKey: 'widgets',
    label: 'Desktop Widgets',
    icon: 'widgets',
    description: 'Global widget visibility, opacity, layering, and metrics polling.',
  },
  {
    id: 'dataStorage',
    sectionKey: 'dataStorage',
    label: 'Data & Storage',
    icon: 'database',
    description: 'Storage location migration, backups, integrity, export/import, reset.',
  },
  {
    id: 'privacySecurity',
    sectionKey: 'privacySecurity',
    label: 'Privacy & Security',
    icon: 'shield_lock',
    description: 'Offline-first policy, external link guards, and preview privacy.',
  },
  {
    id: 'integrations',
    sectionKey: 'integrations',
    label: 'Integrations',
    icon: 'extension',
    description: 'Local ICS calendar exports, export folder, and JSON import rules.',
  },
  {
    id: 'about',
    sectionKey: 'aboutUpdates',
    label: 'About & Updates',
    icon: 'info',
    description: 'TWH Desk build metadata, local branding, and release channel.',
  },
];

const DASHBOARD_CARD_LABELS: Record<string, string> = {
  greeting: 'Greeting & Workspace Banner',
  todays_tasks: "Today's Focus & My Day Tasks",
  projects_overview: 'Active Projects Overview',
  upcoming: 'Upcoming Schedule & Deadlines',
  progress_summary: 'Daily Progress Ring',
  quick_capture: 'Quick Capture Input',
  quick_notes: 'Quick Note Preview',
  focus_mode: 'Focus Mode & Local Command Time',
  daily_stats: "Today's Goals & Stats",
  quick_actions: 'Quick Actions & Keep Going Banner',
};

const ACCENT_SWATCHES = [
  '#7545F5',
  '#36C5F0',
  '#A78BFA',
  '#34D399',
  '#FBBF24',
  '#F87171',
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function ToggleRow({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md border border-outline-variant bg-surface-container-low px-4 py-3">
      <div className="min-w-0">
        <div className="font-label text-label-lg text-on-surface">{label}</div>
        {description && (
          <div className="font-body text-body-sm text-on-surface-variant">
            {description}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:opacity-40 ${
          checked ? 'bg-primary' : 'bg-surface-container-highest'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full transition-transform ${
            checked
              ? 'translate-x-5 bg-on-primary'
              : 'translate-x-0 bg-on-surface-variant'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsPage({
  searchQuery = '',
  routeTarget,
  onConsumeTarget,
  onNavigateTarget,
}: SettingsPageProps) {
  const [activeCategory, setActiveCategory] =
    useState<SettingsCategoryId>('general');
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [storageUsage, setStorageUsage] = useState<StorageUsageReport | null>(
    null
  );
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [integrityResult, setIntegrityResult] =
    useState<IntegrityCheckResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [migrationDest, setMigrationDest] = useState('');
  const [pendingRestoreBackup, setPendingRestoreBackup] =
    useState<BackupInfo | null>(null);
  const [pendingResetSettings, setPendingResetSettings] = useState(false);
  const [resetWorkspaceOpen, setResetWorkspaceOpen] = useState(false);
  const [resetConfirmPhrase, setResetConfirmPhrase] = useState('');

  useEffect(() => {
    if (routeTarget?.route === 'settings') {
      onConsumeTarget?.();
    }
  }, [onConsumeTarget, routeTarget]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadStorageInfo = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    try {
      const [usage, backupList] = await Promise.all([
        api.getStorageUsage(),
        api.listBackups(),
      ]);
      setStorageUsage(usage);
      setBackups(backupList);
    } catch {
      // ignore if storage temporarily unavailable
    }
  }, []);

  const loadAll = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge (window.twhDesk) is unavailable.');
      setLoading(false);
      return;
    }

    try {
      const [loadedSettings, info] = await Promise.all([
        api.getAllSettings(),
        api.getAppInfo(),
      ]);
      setSettings(loadedSettings);
      setAppInfo(info);
      await loadStorageInfo();
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load settings.'
      );
    } finally {
      setLoading(false);
    }
  }, [loadStorageInfo]);

  useEffect(() => {
    void loadAll();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'settings') {
        void window.twhDesk?.getAllSettings().then(setSettings).catch(() => undefined);
      }
    });
    return () => unsub?.();
  }, [loadAll]);

  const patchSection = useCallback(
    async <K extends SettingsSectionKey>(
      section: K,
      patch: Partial<SettingsState[K]>,
      toastMsg?: string
    ) => {
      const api = window.twhDesk;
      if (!api) return;
      setSettings((prev) => ({
        ...prev,
        [section]: { ...prev[section], ...patch },
      }));
      try {
        const updated = await api.updateSettingsSection(section, patch);
        setSettings(updated);
        setError(null);
        if (toastMsg) showNotice(toastMsg);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to save setting.'
        );
      }
    },
    [showNotice]
  );

  // Restrict general.defaultRoute strictly to the 8 active APP_ROUTES
  const defaultRouteOptions: DropdownOption<PrimaryRouteId>[] = useMemo(
    () =>
      APP_ROUTES.map((route) => ({
        value: route.id as PrimaryRouteId,
        label: route.label,
        icon: route.icon,
      })),
    []
  );

  const safeDefaultRoute: PrimaryRouteId = useMemo(() => {
    const activeIds = new Set(APP_ROUTES.map((r) => r.id));
    return activeIds.has(settings.general.defaultRoute)
      ? (settings.general.defaultRoute as PrimaryRouteId)
      : 'dashboard';
  }, [settings.general.defaultRoute]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (cat) =>
        cat.label.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const activeCategoryMeta =
    CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0];

  const handleToggleDashboardCard = (cardId: string) => {
    const exists = settings.dashboard.visibleCards.includes(cardId);
    const nextVisible = exists
      ? settings.dashboard.visibleCards.filter((id) => id !== cardId)
      : [...settings.dashboard.visibleCards, cardId];
    void patchSection('dashboard', { visibleCards: nextVisible });
  };

  const handleMoveDashboardCard = (cardId: string, delta: -1 | 1) => {
    const order = [...settings.dashboard.cardOrder];
    const idx = order.indexOf(cardId);
    if (idx < 0) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= order.length) return;
    [order[idx], order[targetIdx]] = [order[targetIdx], order[idx]];
    void patchSection('dashboard', { cardOrder: order });
  };

  const handleSendTestNotification = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('test-notif');
    try {
      const ok = await api.sendTestNotification();
      showNotice(
        ok
          ? 'Test notification sent via Windows Notification center.'
          : 'Notifications are unavailable or disabled on this host.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to send test notification.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickMigrationFolder = async () => {
    const api = window.twhDesk;
    if (!api) return;
    const picked = await api.pickDirectory();
    if (picked) setMigrationDest(picked);
  };

  const handleMigrateDataLocation = async () => {
    const api = window.twhDesk;
    const dest = migrationDest.trim();
    if (!api || !dest) return;
    setBusyAction('migrate');
    try {
      const res = await api.migrateDataLocation(dest);
      setMigrationDest('');
      await loadStorageInfo();
      showNotice(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Data location migration failed.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBackup = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('backup');
    try {
      const info = await api.createBackup();
      await loadStorageInfo();
      showNotice(`Created SQLite backup "${info.fileName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup creation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmRestoreBackup = async () => {
    const api = window.twhDesk;
    if (!api || !pendingRestoreBackup) return;
    setBusyAction('restore');
    try {
      await api.restoreBackup(pendingRestoreBackup.filePath);
      const name = pendingRestoreBackup.fileName;
      setPendingRestoreBackup(null);
      await loadAll();
      showNotice(`Restored database from "${name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup restore failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunIntegrityCheck = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('integrity');
    try {
      const result = await api.runIntegrityCheck();
      setIntegrityResult(result);
      showNotice(
        result.ok
          ? 'SQLite PRAGMA integrity_check passed.'
          : 'Integrity check reported warnings.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Integrity check failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportAll = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('export');
    try {
      const res = await api.exportAllData();
      if (!res.cancelled && res.filePath) {
        showNotice(`Exported workspace JSON to "${res.filePath}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportAll = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('import');
    try {
      const res = await api.importAllData();
      if (!res.cancelled) {
        await loadAll();
        showNotice('Imported workspace data from JSON archive.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetWorkspace = async () => {
    const api = window.twhDesk;
    if (!api || resetConfirmPhrase.trim() !== 'RESET WORKSPACE') return;
    setBusyAction('reset-workspace');
    try {
      const ok = await api.resetWorkspace(resetConfirmPhrase.trim());
      if (ok) {
        setResetWorkspaceOpen(false);
        setResetConfirmPhrase('');
        await loadAll();
        showNotice('Workspace data reset to clean defaults.');
      } else {
        setError('Confirmation phrase mismatch. Type RESET WORKSPACE.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workspace reset failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetAllSettings = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyAction('reset-settings');
    try {
      const reset = await api.resetSettings();
      setSettings(reset);
      setPendingResetSettings(false);
      showNotice('All 13 settings sections restored to defaults.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset settings.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/35 bg-primary-container text-secondary">
            <span className="material-symbols-outlined text-xl" aria-hidden="true">
              settings
            </span>
          </div>
          <div>
            <h1 className="font-headline text-headline-md text-on-surface">
              Settings
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              13 offline-first configuration sections persisted locally in SQLite.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onNavigateTarget && (
            <button
              type="button"
              onClick={() => onNavigateTarget({ route: 'widgets' })}
              className="twh-btn twh-btn-secondary"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                widgets
              </span>
              <span>Desktop Widgets</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPendingResetSettings(true)}
            className="twh-btn twh-btn-ghost"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              restart_alt
            </span>
            <span>Reset Defaults</span>
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={() => void loadAll()} />}

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-success/40 bg-success/15 px-4 py-2.5 flex items-center gap-2 text-success font-body text-body-sm"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            check_circle
          </span>
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={6} label="Loading workspace settings..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left Category Rail */}
          <nav
            aria-label="Settings Categories"
            className="lg:col-span-3 rounded-lg border border-outline-variant bg-surface-container p-2 flex flex-col gap-1"
          >
            {filteredCategories.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors duration-state-change ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-lg shrink-0"
                    aria-hidden="true"
                  >
                    {cat.icon}
                  </span>
                  <span className="font-label text-label-lg truncate">
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Category Content Panel */}
          <section className="lg:col-span-9 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="border-b border-outline-variant pb-gutter-md flex items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-title-lg text-on-surface flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-xl text-secondary"
                    aria-hidden="true"
                  >
                    {activeCategoryMeta.icon}
                  </span>
                  <span>{activeCategoryMeta.label}</span>
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {activeCategoryMeta.description}
                </p>
              </div>
            </header>

            {/* 1. General */}
            {activeCategory === 'general' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Display Name
                    </span>
                    <input
                      type="text"
                      value={settings.general.userName}
                      onChange={(e) =>
                        void patchSection('general', { userName: e.target.value })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Startup Page
                    </span>
                    <CustomDropdown
                      value={safeDefaultRoute}
                      options={defaultRouteOptions}
                      fullWidth
                      ariaLabel="Default Startup Page"
                      onChange={(route) =>
                        void patchSection('general', { defaultRoute: route })
                      }
                    />
                  </div>
                </div>

                <ToggleRow
                  label="Start with Windows"
                  description="Launch TWH Desk automatically when you sign in to Windows."
                  checked={settings.general.startWithWindows}
                  onChange={(v) =>
                    void patchSection('general', { startWithWindows: v })
                  }
                />
                <ToggleRow
                  label="Close to System Tray"
                  description="Keep background reminders, Focus Timer, and desktop widgets active when closing the main window."
                  checked={settings.general.closeToTray}
                  onChange={(v) =>
                    void patchSection('general', { closeToTray: v })
                  }
                />
                <ToggleRow
                  label="Launch Minimized"
                  description="Start minimized to the system tray on boot."
                  checked={settings.general.launchMinimized}
                  onChange={(v) =>
                    void patchSection('general', { launchMinimized: v })
                  }
                />
                <ToggleRow
                  label="Confirm Before Delete"
                  description="Show confirmation dialogs before permanently deleting items."
                  checked={settings.general.confirmBeforeDelete}
                  onChange={(v) =>
                    void patchSection('general', { confirmBeforeDelete: v })
                  }
                />
              </div>
            )}

            {/* 2. Appearance */}
            {activeCategory === 'appearance' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Color Theme
                    </span>
                    <CustomDropdown<'dark' | 'light'>
                      value={settings.appearance.theme}
                      options={[
                        { value: 'dark', label: 'Nocturnal Dark', icon: 'dark_mode' },
                        { value: 'light', label: 'Daylight Light', icon: 'light_mode' },
                      ]}
                      fullWidth
                      ariaLabel="Color Theme"
                      onChange={(theme) =>
                        void patchSection('appearance', { theme })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Accent Color ({settings.appearance.accentColor})
                    </span>
                    <div className="flex items-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2">
                      {ACCENT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Select accent ${hex}`}
                          onClick={() =>
                            void patchSection('appearance', { accentColor: hex })
                          }
                          className={`h-6 w-6 rounded-full border-2 transition-transform ${
                            settings.appearance.accentColor.toUpperCase() === hex
                              ? 'scale-110 border-white'
                              : 'border-transparent opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <ToggleRow
                  label="Collapse Sidebar by Default"
                  description="Start with the compact icon-only left navigation rail."
                  checked={settings.appearance.sidebarCollapsed}
                  onChange={(v) =>
                    void patchSection('appearance', { sidebarCollapsed: v })
                  }
                />
                <ToggleRow
                  label="Compact Density"
                  description="Reduce vertical padding inside dense tables and task lists."
                  checked={settings.appearance.compactDensity}
                  onChange={(v) =>
                    void patchSection('appearance', { compactDensity: v })
                  }
                />
                <ToggleRow
                  label="Enable Animations"
                  description="Play smooth surface transitions and theme switch choreography."
                  checked={settings.appearance.animationsEnabled}
                  onChange={(v) =>
                    void patchSection('appearance', { animationsEnabled: v })
                  }
                />
              </div>
            )}

            {/* 3. Dashboard */}
            {activeCategory === 'dashboard' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Focus Session Duration (minutes)
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={settings.dashboard.focusDurationMinutes}
                      onChange={(e) =>
                        void patchSection('dashboard', {
                          focusDurationMinutes: Math.min(
                            120,
                            Math.max(5, Number(e.target.value) || 25)
                          ),
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                <ToggleRow
                  label="Show Greeting & Motivational Banner"
                  description="Display the scenic time-of-day hero banner at the top of the Dashboard."
                  checked={settings.dashboard.showMotivationalBanner}
                  onChange={(v) =>
                    void patchSection('dashboard', {
                      showMotivationalBanner: v,
                    })
                  }
                />

                <div className="flex items-center justify-between pt-2">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Visible Cards & Order
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      void patchSection('dashboard', {
                        visibleCards: [...DEFAULT_SETTINGS.dashboard.visibleCards],
                        cardOrder: [...DEFAULT_SETTINGS.dashboard.cardOrder],
                      })
                    }
                    className="twh-btn twh-btn-ghost h-8 text-label-sm"
                  >
                    Reset Card Layout
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {settings.dashboard.cardOrder.map((cardId, idx) => {
                    const visible =
                      settings.dashboard.visibleCards.includes(cardId);
                    return (
                      <div
                        key={cardId}
                        className="flex items-center justify-between gap-3 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={visible}
                            onChange={() => handleToggleDashboardCard(cardId)}
                            className="h-4 w-4 accent-primary"
                          />
                          <span className="font-body text-body-sm text-on-surface truncate">
                            {DASHBOARD_CARD_LABELS[cardId] ?? cardId}
                          </span>
                        </label>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Move ${cardId} up`}
                            onClick={() => handleMoveDashboardCard(cardId, -1)}
                            className="twh-btn-icon h-7 w-7"
                          >
                            <span className="material-symbols-outlined text-sm">
                              arrow_upward
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={
                              idx === settings.dashboard.cardOrder.length - 1
                            }
                            aria-label={`Move ${cardId} down`}
                            onClick={() => handleMoveDashboardCard(cardId, 1)}
                            className="twh-btn-icon h-7 w-7"
                          >
                            <span className="material-symbols-outlined text-sm">
                              arrow_downward
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Tasks */}
            {activeCategory === 'tasks' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Tasks View
                    </span>
                    <CustomDropdown<'list' | 'board' | 'calendar'>
                      value={settings.tasks.defaultView}
                      options={[
                        { value: 'list', label: 'List View', icon: 'view_list' },
                        { value: 'board', label: 'Board View', icon: 'view_kanban' },
                        { value: 'calendar', label: 'Calendar View', icon: 'calendar_month' },
                      ]}
                      fullWidth
                      onChange={(defaultView) =>
                        void patchSection('tasks', { defaultView })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Priority
                    </span>
                    <CustomDropdown<TaskPriority>
                      value={settings.tasks.defaultPriority}
                      options={[
                        { value: 'urgent', label: 'Urgent', dotColor: '#F87171' },
                        { value: 'high', label: 'High', dotColor: '#FB923C' },
                        { value: 'medium', label: 'Medium', dotColor: '#FBBF24' },
                        { value: 'low', label: 'Low', dotColor: '#34D399' },
                        { value: 'none', label: 'None', dotColor: '#929BB0' },
                      ]}
                      fullWidth
                      onChange={(defaultPriority) =>
                        void patchSection('tasks', { defaultPriority })
                      }
                    />
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Category
                    </span>
                    <input
                      type="text"
                      value={settings.tasks.defaultCategory}
                      onChange={(e) =>
                        void patchSection('tasks', {
                          defaultCategory: e.target.value,
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Sort Order
                    </span>
                    <CustomDropdown<SettingsState['tasks']['autoSortBy']>
                      value={settings.tasks.autoSortBy}
                      options={[
                        { value: 'manual', label: 'Manual Order' },
                        { value: 'priority', label: 'Priority' },
                        { value: 'dueDate', label: 'Due Date' },
                        { value: 'scheduledDate', label: 'Scheduled Date' },
                        { value: 'updatedAt', label: 'Recently Updated' },
                      ]}
                      fullWidth
                      onChange={(autoSortBy) =>
                        void patchSection('tasks', { autoSortBy })
                      }
                    />
                  </div>
                </div>

                <ToggleRow
                  label="Show Completed Tasks in All Tasks"
                  description="Keep completed tasks accessible in the Completed tab while hiding them from active queues."
                  checked={settings.tasks.showCompletedInAllTasks}
                  onChange={(v) =>
                    void patchSection('tasks', { showCompletedInAllTasks: v })
                  }
                />
                <ToggleRow
                  label="Confirm Task Deletion"
                  description="Prompt before permanently removing tasks or subtasks."
                  checked={settings.tasks.confirmTaskDelete}
                  onChange={(v) =>
                    void patchSection('tasks', { confirmTaskDelete: v })
                  }
                />
              </div>
            )}

            {/* 5. Projects */}
            {activeCategory === 'projects' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Projects Layout
                    </span>
                    <CustomDropdown<'grid' | 'board' | 'list'>
                      value={settings.projects.defaultView}
                      options={[
                        { value: 'grid', label: 'Grid Cards', icon: 'grid_view' },
                        { value: 'board', label: 'Status Board', icon: 'view_kanban' },
                        { value: 'list', label: 'Compact List', icon: 'view_list' },
                      ]}
                      fullWidth
                      onChange={(defaultView) =>
                        void patchSection('projects', { defaultView })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Progress Calculation
                    </span>
                    <CustomDropdown<ProjectProgressMode>
                      value={settings.projects.defaultProgressMode}
                      options={[
                        { value: 'tasks', label: 'Linked Tasks Completion' },
                        { value: 'milestones', label: 'Milestones Completion' },
                        { value: 'manual', label: 'Manual Override' },
                      ]}
                      fullWidth
                      onChange={(defaultProgressMode) =>
                        void patchSection('projects', { defaultProgressMode })
                      }
                    />
                  </div>
                </div>

                <ToggleRow
                  label="Show Archived Projects"
                  description="Include archived workspaces in the Projects directory by default."
                  checked={settings.projects.showArchivedProjects}
                  onChange={(v) =>
                    void patchSection('projects', { showArchivedProjects: v })
                  }
                />
              </div>
            )}

            {/* 6. Notes & Files */}
            {activeCategory === 'notesFiles' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Editor Mode
                    </span>
                    <CustomDropdown<'wysiwyg' | 'markdown'>
                      value={settings.notesFiles.defaultEditorMode}
                      options={[
                        { value: 'wysiwyg', label: 'TipTap Rich Text' },
                        { value: 'markdown', label: 'Raw Markdown' },
                      ]}
                      fullWidth
                      onChange={(defaultEditorMode) =>
                        void patchSection('notesFiles', { defaultEditorMode })
                      }
                    />
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Autosave Debounce (ms)
                    </span>
                    <input
                      type="number"
                      min={150}
                      max={5000}
                      step={50}
                      value={settings.notesFiles.autosaveDebounceMs}
                      onChange={(e) =>
                        void patchSection('notesFiles', {
                          autosaveDebounceMs: Math.min(
                            5000,
                            Math.max(150, Number(e.target.value) || 500)
                          ),
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Note Export
                    </span>
                    <CustomDropdown<NoteExportFormat>
                      value={settings.notesFiles.defaultExportFormat}
                      options={[
                        { value: 'md', label: 'Markdown (.md)' },
                        { value: 'txt', label: 'Plain Text (.txt)' },
                        { value: 'html', label: 'HTML (.html)' },
                        { value: 'pdf', label: 'PDF Document (.pdf)' },
                      ]}
                      fullWidth
                      onChange={(defaultExportFormat) =>
                        void patchSection('notesFiles', { defaultExportFormat })
                      }
                    />
                  </div>
                </div>

                <ToggleRow
                  label="Enable Editor Spellcheck"
                  description="Highlight spelling errors inside the TipTap note editor."
                  checked={settings.notesFiles.spellcheck}
                  onChange={(v) =>
                    void patchSection('notesFiles', { spellcheck: v })
                  }
                />
                <ToggleRow
                  label="Show File Extensions in Explorer"
                  description="Display full file extensions alongside names in File Explorer."
                  checked={settings.notesFiles.showHiddenFileExtensions}
                  onChange={(v) =>
                    void patchSection('notesFiles', {
                      showHiddenFileExtensions: v,
                    })
                  }
                />
              </div>
            )}

            {/* 7. Calendar */}
            {activeCategory === 'calendar' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Week Starts On
                    </span>
                    <CustomDropdown<'monday' | 'sunday'>
                      value={settings.calendar.weekStartsOn}
                      options={[
                        { value: 'monday', label: 'Monday' },
                        { value: 'sunday', label: 'Sunday' },
                      ]}
                      fullWidth
                      onChange={(weekStartsOn) =>
                        void patchSection('calendar', { weekStartsOn })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Calendar View
                    </span>
                    <CustomDropdown<'month' | 'week' | 'day' | 'agenda'>
                      value={settings.calendar.defaultView}
                      options={[
                        { value: 'month', label: 'Month Grid' },
                        { value: 'week', label: 'Week Schedule' },
                        { value: 'day', label: 'Day Timeline' },
                        { value: 'agenda', label: 'Agenda List' },
                      ]}
                      fullWidth
                      onChange={(defaultView) =>
                        void patchSection('calendar', { defaultView })
                      }
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Time Format
                    </span>
                    <CustomDropdown<'12h' | '24h'>
                      value={settings.calendar.timeFormat}
                      options={[
                        { value: '12h', label: '12-Hour (AM/PM)' },
                        { value: '24h', label: '24-Hour' },
                      ]}
                      fullWidth
                      onChange={(timeFormat) =>
                        void patchSection('calendar', { timeFormat })
                      }
                    />
                  </div>
                </div>

                <ToggleRow
                  label="Show 3D Analog Clock"
                  description="Display the animated 3D analog timepiece beside the digital clock in Calendar."
                  checked={settings.calendar.showClock3D}
                  onChange={(v) =>
                    void patchSection('calendar', { showClock3D: v })
                  }
                />
                <ToggleRow
                  label="Show Completed Tasks on Calendar"
                  description="Keep completed scheduled and due tasks visible on calendar grids."
                  checked={settings.calendar.showCompletedTasksOnCalendar}
                  onChange={(v) =>
                    void patchSection('calendar', {
                      showCompletedTasksOnCalendar: v,
                    })
                  }
                />
              </div>
            )}

            {/* 8. Notifications */}
            {activeCategory === 'notifications' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/35 bg-primary-container/25 px-4 py-3">
                  <div>
                    <div className="font-headline text-title-md text-on-surface">
                      Windows Native Toast Integration
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      Verify desktop toast delivery for task deadlines and Focus Mode.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction === 'test-notif'}
                    onClick={() => void handleSendTestNotification()}
                    className="twh-btn twh-btn-primary"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      notifications_active
                    </span>
                    <span>
                      {busyAction === 'test-notif'
                        ? 'Sending...'
                        : 'Send Test Notification'}
                    </span>
                  </button>
                </div>

                <label className="flex flex-col gap-1.5 max-w-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    Due Reminder Lead Time (minutes)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={settings.notifications.dueReminderLeadMinutes}
                    onChange={(e) =>
                      void patchSection('notifications', {
                        dueReminderLeadMinutes: Math.min(
                          240,
                          Math.max(5, Number(e.target.value) || 30)
                        ),
                      })
                    }
                    className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>

                <ToggleRow
                  label="Native Notifications Enabled"
                  description="Deliver reminders through Windows Action Center."
                  checked={settings.notifications.nativeNotificationsEnabled}
                  onChange={(v) =>
                    void patchSection('notifications', {
                      nativeNotificationsEnabled: v,
                    })
                  }
                />
                <ToggleRow
                  label="Notification Sound"
                  description="Play system chime with native alerts."
                  checked={settings.notifications.soundEnabled}
                  onChange={(v) =>
                    void patchSection('notifications', { soundEnabled: v })
                  }
                />
                <ToggleRow
                  label="Notify Overdue Tasks on Launch"
                  description="Surface a summary alert if overdue tasks are waiting at startup."
                  checked={settings.notifications.notifyOverdueOnLaunch}
                  onChange={(v) =>
                    void patchSection('notifications', {
                      notifyOverdueOnLaunch: v,
                    })
                  }
                />
                <ToggleRow
                  label="Focus Session Complete Alert"
                  description="Notify when a Focus Mode countdown finishes."
                  checked={settings.notifications.focusCompleteAlert}
                  onChange={(v) =>
                    void patchSection('notifications', {
                      focusCompleteAlert: v,
                    })
                  }
                />
              </div>
            )}

            {/* 9. Desktop Widgets */}
            {activeCategory === 'widgets' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/35 bg-primary-container/25 px-4 py-3">
                  <div>
                    <div className="font-headline text-title-md text-on-surface">
                      Desktop Widgets Manager
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      Launch local clocks, task queues, focus timers, and system monitors.
                    </div>
                  </div>
                  {onNavigateTarget && (
                    <button
                      type="button"
                      onClick={() => onNavigateTarget({ route: 'widgets' })}
                      className="twh-btn twh-btn-primary"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Manage Widgets</span>
                    </button>
                  )}
                </div>

                <ToggleRow
                  label="Show Desktop Widgets Globally"
                  description="Master overlay switch (also toggled via Ctrl + Alt + W)."
                  checked={settings.widgets.globalWidgetsVisible}
                  onChange={(v) =>
                    void patchSection('widgets', { globalWidgetsVisible: v })
                  }
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Default Window Layering
                    </span>
                    <CustomDropdown<WidgetZMode>
                      value={settings.widgets.defaultZMode}
                      options={[
                        { value: 'always_on_top', label: 'Always on Top' },
                        { value: 'desktop', label: 'Desktop Level' },
                        { value: 'normal', label: 'Normal Window' },
                      ]}
                      fullWidth
                      onChange={(defaultZMode) =>
                        void patchSection('widgets', { defaultZMode })
                      }
                    />
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      System Metrics Polling Interval (ms)
                    </span>
                    <input
                      type="number"
                      min={1000}
                      max={10000}
                      step={500}
                      value={settings.widgets.metricsPollingIntervalMs}
                      onChange={(e) =>
                        void patchSection('widgets', {
                          metricsPollingIntervalMs: Math.min(
                            10000,
                            Math.max(1000, Number(e.target.value) || 2000)
                          ),
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-md border border-outline-variant bg-surface-container-low px-4 py-3">
                  <div>
                    <div className="font-label text-label-lg text-on-surface">
                      Default Opacity ({Math.round(settings.widgets.defaultOpacity * 100)}%)
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      Initial transparency applied to newly spawned widgets.
                    </div>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round(settings.widgets.defaultOpacity * 100)}
                    onChange={(e) =>
                      void patchSection('widgets', {
                        defaultOpacity: Number(e.target.value) / 100,
                      })
                    }
                    className="w-48 accent-primary cursor-pointer"
                  />
                </div>

                <ToggleRow
                  label="Snap Widgets to Grid"
                  description="Align widget coordinates cleanly across multi-monitor boundaries."
                  checked={settings.widgets.snapToGrid}
                  onChange={(v) =>
                    void patchSection('widgets', { snapToGrid: v })
                  }
                />
              </div>
            )}

            {/* 10. Data & Storage */}
            {activeCategory === 'dataStorage' && (
              <div className="flex flex-col gap-gutter-lg">
                {/* Live Storage Usage */}
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-lg flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-title-md text-on-surface">
                        Local Storage Usage
                      </h3>
                      <p className="font-mono text-mono-sm text-on-surface-variant break-all">
                        {storageUsage?.dataRoot ?? 'Inspecting...'}
                      </p>
                    </div>
                    <span className="rounded-full border border-tertiary/35 bg-tertiary/15 px-3 py-1 font-mono text-mono-sm text-tertiary tabular-nums">
                      {storageUsage
                        ? `${formatBytes(storageUsage.totalSizeBytes)} · ${
                            storageUsage.totalFiles
                          } files`
                        : '—'}
                    </span>
                  </div>

                  {storageUsage && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {storageUsage.directories.map((dir) => (
                        <div
                          key={dir.name}
                          className="rounded border border-outline-variant bg-surface-container px-3 py-2"
                        >
                          <div className="font-label text-label-sm text-on-surface truncate">
                            {dir.name}
                          </div>
                          <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {formatBytes(dir.sizeBytes)} ({dir.fileCount})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Data Location Migration */}
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-lg flex flex-col gap-3">
                  <div>
                    <h3 className="font-headline text-title-md text-on-surface">
                      Migrate Data Location
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Safely snapshots SQLite via VACUUM INTO, copies all 7 asset folders, verifies PRAGMA integrity_check, switches pointer, and preserves original files intact.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={migrationDest}
                      onChange={(e) => setMigrationDest(e.target.value)}
                      placeholder="Select or enter new destination directory..."
                      className="flex-1 min-w-[220px] rounded-md border border-outline-variant bg-surface-container px-3 py-2 font-mono text-body-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handlePickMigrationFolder()}
                      className="twh-btn twh-btn-secondary"
                    >
                      Browse...
                    </button>
                    <button
                      type="button"
                      disabled={!migrationDest.trim() || busyAction === 'migrate'}
                      onClick={() => void handleMigrateDataLocation()}
                      className="twh-btn twh-btn-primary"
                    >
                      {busyAction === 'migrate' ? 'Migrating...' : 'Migrate Data'}
                    </button>
                  </div>
                </div>

                {/* Backups & Integrity */}
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-gutter-lg flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-headline text-title-md text-on-surface">
                        Backups, Integrity & Portability
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Create SQLite snapshots, verify database integrity, or export/import JSON archives.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction === 'backup'}
                        onClick={() => void handleCreateBackup()}
                        className="twh-btn twh-btn-primary"
                      >
                        {busyAction === 'backup' ? 'Backing up...' : 'Create Backup'}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'integrity'}
                        onClick={() => void handleRunIntegrityCheck()}
                        className="twh-btn twh-btn-secondary"
                      >
                        {busyAction === 'integrity' ? 'Checking...' : 'Integrity Check'}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'export'}
                        onClick={() => void handleExportAll()}
                        className="twh-btn twh-btn-secondary"
                      >
                        Export JSON
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'import'}
                        onClick={() => void handleImportAll()}
                        className="twh-btn twh-btn-secondary"
                      >
                        Import JSON
                      </button>
                    </div>
                  </div>

                  {integrityResult && (
                    <div
                      className={`rounded border px-3 py-2 font-mono text-mono-sm ${
                        integrityResult.ok
                          ? 'border-success/40 bg-success/10 text-success'
                          : 'border-error/40 bg-error/10 text-error'
                      }`}
                    >
                      {integrityResult.messages.join(' · ')}
                    </div>
                  )}

                  {backups.length > 0 && (
                    <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
                      {backups.map((b) => (
                        <div
                          key={b.filePath}
                          className="flex items-center justify-between gap-3 rounded border border-outline-variant bg-surface-container px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-body-sm text-on-surface truncate">
                              {b.fileName}
                            </div>
                            <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                              {formatBytes(b.sizeBytes)} ·{' '}
                              {new Date(b.createdAt).toLocaleString('en-GB')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPendingRestoreBackup(b)}
                            className="twh-btn twh-btn-secondary h-8 px-3 shrink-0"
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Auto-backup settings */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Auto-Backup Interval (hours)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={settings.dataStorage.autoBackupIntervalHours}
                      onChange={(e) =>
                        void patchSection('dataStorage', {
                          autoBackupIntervalHours: Math.max(
                            1,
                            Number(e.target.value) || 24
                          ),
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg text-on-surface">
                      Retained Backups Max Count
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.dataStorage.maxBackupCount}
                      onChange={(e) =>
                        void patchSection('dataStorage', {
                          maxBackupCount: Math.max(
                            1,
                            Number(e.target.value) || 10
                          ),
                        })
                      }
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </label>
                </div>

                <ToggleRow
                  label="Automatic Local Backups"
                  description="Periodically create verified SQLite snapshots in Backups."
                  checked={settings.dataStorage.autoBackupEnabled}
                  onChange={(v) =>
                    void patchSection('dataStorage', { autoBackupEnabled: v })
                  }
                />

                {/* Danger Zone */}
                <div className="rounded-lg border border-error/40 bg-error/10 p-gutter-lg flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-headline text-title-md text-error">
                      Danger Zone — Reset Workspace
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Clears all tasks, projects, notes, calendar events, and widget layouts from the active database.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResetConfirmPhrase('');
                      setResetWorkspaceOpen(true);
                    }}
                    className="twh-btn twh-btn-danger"
                  >
                    Reset Workspace...
                  </button>
                </div>
              </div>
            )}

            {/* 11. Privacy & Security */}
            {activeCategory === 'privacySecurity' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="rounded-md border border-success/35 bg-success/10 px-4 py-3 flex items-center gap-3">
                  <span
                    className="material-symbols-outlined text-xl text-success"
                    aria-hidden="true"
                  >
                    verified_user
                  </span>
                  <div>
                    <div className="font-label text-label-lg text-on-surface">
                      Telemetry Permanently Disabled (Offline-First)
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      TWH Desk stores 100% of your workspace locally and never transmits analytics or telemetry.
                    </div>
                  </div>
                </div>

                <ToggleRow
                  label="Guard External Links"
                  description="Restrict external URL opening to verified http/https/mailto protocols."
                  checked={settings.privacySecurity.lockExternalLinks}
                  onChange={(v) =>
                    void patchSection('privacySecurity', {
                      lockExternalLinks: v,
                    })
                  }
                />
                <ToggleRow
                  label="Redact Sensitive Previews"
                  description="Mask sensitive file snippets and note previews in quick search results."
                  checked={settings.privacySecurity.redactSensitivePreviews}
                  onChange={(v) =>
                    void patchSection('privacySecurity', {
                      redactSensitivePreviews: v,
                    })
                  }
                />
                <ToggleRow
                  label="Clear Temporary Cache on Exit"
                  description="Remove transient preview caches when quitting TWH Desk."
                  checked={settings.privacySecurity.clearCacheOnExit}
                  onChange={(v) =>
                    void patchSection('privacySecurity', {
                      clearCacheOnExit: v,
                    })
                  }
                />
              </div>
            )}

            {/* 12. Integrations */}
            {activeCategory === 'integrations' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg text-on-surface">
                    Default Export Directory
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.integrations.defaultExportDirectory}
                      onChange={(e) =>
                        void patchSection('integrations', {
                          defaultExportDirectory: e.target.value,
                        })
                      }
                      placeholder="Uses Workspace Exports folder when empty"
                      className="flex-1 rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-mono text-body-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void window.twhDesk?.pickDirectory().then((dir) => {
                          if (dir) {
                            void patchSection('integrations', {
                              defaultExportDirectory: dir,
                            });
                          }
                        });
                      }}
                      className="twh-btn twh-btn-secondary"
                    >
                      Browse...
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 max-w-sm">
                  <span className="font-label text-label-lg text-on-surface">
                    JSON Import Conflict Strategy
                  </span>
                  <CustomDropdown<'skip' | 'overwrite'>
                    value={settings.integrations.jsonImportConflictStrategy}
                    options={[
                      { value: 'skip', label: 'Skip Existing Records' },
                      { value: 'overwrite', label: 'Overwrite Matching IDs' },
                    ]}
                    fullWidth
                    onChange={(jsonImportConflictStrategy) =>
                      void patchSection('integrations', {
                        jsonImportConflictStrategy,
                      })
                    }
                  />
                </div>

                <ToggleRow
                  label="Include Completed Tasks in ICS Exports"
                  description="Export completed scheduled/due tasks when generating local calendar archives."
                  checked={settings.integrations.calendarIcsExportIncludeCompleted}
                  onChange={(v) =>
                    void patchSection('integrations', {
                      calendarIcsExportIncludeCompleted: v,
                    })
                  }
                />
              </div>
            )}

            {/* 13. About & Updates */}
            {activeCategory === 'about' && (
              <div className="flex flex-col gap-gutter-lg">
                <div className="rounded-lg border border-primary/35 bg-gradient-to-br from-primary-container/50 via-surface-container to-surface-container-low p-gutter-xl flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <img
                      src={logoUrl}
                      alt="TWH Desk Emblem"
                      className="h-16 w-16 object-contain shrink-0"
                    />
                    <div>
                      <h3 className="font-headline text-headline-md text-on-surface">
                        {appInfo?.name ?? 'TWH Desk'}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Your Desktop. Your Command Center.
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="rounded-full border border-tertiary/35 bg-tertiary/15 px-2.5 py-0.5 font-mono text-mono-sm text-tertiary tabular-nums">
                          v{appInfo?.version ?? '0.1.0'}
                        </span>
                        <span className="rounded-full border border-outline bg-surface-container-low px-2.5 py-0.5 font-label text-label-sm text-on-surface-variant">
                          {settings.aboutUpdates.releaseChannel.toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <img
                    src={cyberShieldUrl}
                    alt="TWH Cyber Shield"
                    className="h-24 w-auto object-contain"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                  {[
                    { label: 'Platform', value: appInfo?.platform ?? 'win32' },
                    { label: 'Architecture', value: appInfo?.arch ?? 'x64' },
                    { label: 'Electron', value: appInfo?.electronVersion ?? '—' },
                    { label: 'Chromium', value: appInfo?.chromiumVersion ?? '—' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2.5"
                    >
                      <div className="font-label text-label-sm text-on-surface-variant">
                        {item.label}
                      </div>
                      <div className="font-mono text-body-sm text-on-surface tabular-nums mt-0.5">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-1.5 max-w-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    Release Channel
                  </span>
                  <CustomDropdown<'stable' | 'beta'>
                    value={settings.aboutUpdates.releaseChannel}
                    options={[
                      { value: 'stable', label: 'Stable Channel' },
                      { value: 'beta', label: 'Beta Channel' },
                    ]}
                    fullWidth
                    onChange={(releaseChannel) =>
                      void patchSection('aboutUpdates', { releaseChannel })
                    }
                  />
                </div>

                <ToggleRow
                  label="Dismiss Offline Update Notice"
                  description="TWH Desk runs fully offline without automatic background update checks."
                  checked={settings.aboutUpdates.checkOfflineNoticeDismissed}
                  onChange={(v) =>
                    void patchSection('aboutUpdates', {
                      checkOfflineNoticeDismissed: v,
                    })
                  }
                />
              </div>
            )}
          </section>
        </div>
      )}

      {/* Restore Backup Confirmation */}
      <ConfirmDialog
        open={pendingRestoreBackup !== null}
        title="Restore Database Backup"
        message={`Replace your active workspace database with "${
          pendingRestoreBackup?.fileName ?? ''
        }"? Current unsaved changes since that snapshot will be overwritten.`}
        confirmLabel="Restore Snapshot"
        busy={busyAction === 'restore'}
        onConfirm={() => void handleConfirmRestoreBackup()}
        onCancel={() => setPendingRestoreBackup(null)}
      />

      {/* Reset Settings Confirmation */}
      <ConfirmDialog
        open={pendingResetSettings}
        title="Reset All Settings"
        message="Restore all 13 Settings sections to their factory defaults? Your tasks, projects, notes, and files will not be deleted."
        confirmLabel="Reset Settings"
        busy={busyAction === 'reset-settings'}
        onConfirm={() => void handleResetAllSettings()}
        onCancel={() => setPendingResetSettings(false)}
      />

      {/* Double-confirmed Reset Workspace Modal */}
      {resetWorkspaceOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-surface/80 backdrop-blur-sm p-4"
        >
          <div className="animate-modal-enter w-full max-w-md rounded-lg border border-error/50 bg-surface-container p-gutter-xl shadow-2xl flex flex-col gap-gutter-md">
            <div className="flex items-center gap-2 text-error">
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                warning
              </span>
              <h3 className="font-headline text-title-lg text-on-surface">
                Confirm Workspace Reset
              </h3>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              This permanently erases all tasks, projects, milestones, notes, calendar events, and widget layouts. Type{' '}
              <code className="rounded bg-surface-container-low px-1.5 py-0.5 font-mono text-error">
                RESET WORKSPACE
              </code>{' '}
              below to confirm.
            </p>
            <input
              type="text"
              value={resetConfirmPhrase}
              onChange={(e) => setResetConfirmPhrase(e.target.value)}
              placeholder="Type RESET WORKSPACE"
              className="rounded-md border border-error/40 bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface focus:border-error focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction === 'reset-workspace'}
                onClick={() => setResetWorkspaceOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busyAction === 'reset-workspace' ||
                  resetConfirmPhrase.trim() !== 'RESET WORKSPACE'
                }
                onClick={() => void handleResetWorkspace()}
                className="twh-btn twh-btn-danger"
              >
                {busyAction === 'reset-workspace'
                  ? 'Resetting...'
                  : 'Erase & Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
