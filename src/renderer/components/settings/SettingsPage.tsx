import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppInfo, DatabaseHealthSummary } from '../../../shared/ipc';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type SettingsCategoryId,
  type StorageStatsSummary,
} from '../../../shared/settings';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { formatBytes } from '../notes/note-utils';

interface SettingsPageProps {
  isLight: boolean;
  onSetLight: (light: boolean) => void;
  appInfo: AppInfo | null;
  dbHealth: DatabaseHealthSummary | null;
}

interface CategoryMeta {
  id: SettingsCategoryId;
  label: string;
  icon: string;
  desc: string;
  keywords: string;
}

const CATEGORIES: CategoryMeta[] = [
  {
    id: 'general',
    label: 'General',
    icon: 'tune',
    desc: 'Startup, regional & behaviour',
    keywords: 'startup tray close default page date time format animations',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: 'palette',
    desc: 'Theme, accents, density & preview',
    keywords: 'dark light theme color accent purple cyan density radius',
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'dashboard_customize',
    desc: 'In-app cards & banner',
    keywords: 'greeting summary upcoming projects notes banner',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: 'check_circle',
    desc: 'Views, priority & completion rules',
    keywords: 'tasks list board priority completed overdue duration',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'folder_open',
    desc: 'Progress math & cover banners',
    keywords: 'projects grid list board milestones progress cover',
  },
  {
    id: 'notes',
    label: 'Notes & Files',
    icon: 'description',
    desc: 'Editor, Explorer & drag-drop',
    keywords: 'notes autosave export markdown explorer drag drop link copy',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: 'calendar_today',
    desc: 'Default view, week start & clock',
    keywords: 'calendar month week day agenda sunday monday 3d analog clock',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: 'notifications',
    desc: 'Reminders & quiet hours',
    keywords: 'notifications toast deadlines reminders quiet hours test',
  },
  {
    id: 'widgets',
    label: 'Desktop Widgets',
    icon: 'widgets',
    desc: 'Windows 11 desktop overlays',
    keywords: 'widgets desktop overlay clock focus timer',
  },
  {
    id: 'storage',
    label: 'Data & Storage',
    icon: 'database',
    desc: 'SQLite vault, backups & export',
    keywords: 'sqlite database backup integrity export folder storage path',
  },
  {
    id: 'privacy',
    label: 'Privacy & Security',
    icon: 'shield_lock',
    desc: 'Offline-first & local privacy',
    keywords: 'privacy offline telemetry local security',
  },
  {
    id: 'integrations',
    label: 'Integrations',
    icon: 'hub',
    desc: 'Windows Explorer & external apps',
    keywords: 'windows explorer shell youtube integrations',
  },
  {
    id: 'about',
    label: 'About & Updates',
    icon: 'info',
    desc: 'Version, runtime & environment',
    keywords: 'about version electron react chromium license',
  },
];

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-4">
      <div className="min-w-0">
        <div className="font-title text-title-sm text-on-surface">{title}</div>
        <div className="font-body text-body-sm text-on-surface-variant">
          {description}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? 'border-primary bg-primary'
          : 'border-outline bg-surface-container-highest'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SettingsPage({
  isLight,
  onSetLight,
  appInfo,
  dbHealth,
}: SettingsPageProps) {
  const [activeCategory, setActiveCategory] =
    useState<SettingsCategoryId>('general');
  const [search, setSearch] = useState('');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [storageStats, setStorageStats] = useState<StorageStatsSummary | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const loadSettingsAndStats = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setLoading(false);
      return;
    }
    try {
      const [loaded, stats] = await Promise.all([
        api.getSettings(),
        api.getStorageStats().catch(() => null),
      ]);
      setSettings(loaded);
      setStorageStats(stats);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettingsAndStats();
  }, [loadSettingsAndStats]);

  const updateSettings = useCallback(
    async (updater: (prev: AppSettings) => AppSettings) => {
      setSettings((prev) => {
        const next = updater(prev);
        setSaving(true);
        void window.twhDesk
          ?.saveSettings(next)
          .catch(() => {
            pushToast('Failed to persist settings.', 'error');
          })
          .finally(() => setSaving(false));
        return next;
      });
    },
    [pushToast]
  );

  const visibleCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter((c) =>
      `${c.label} ${c.desc} ${c.keywords}`.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    if (
      visibleCategories.length > 0 &&
      !visibleCategories.some((c) => c.id === activeCategory)
    ) {
      setActiveCategory(visibleCategories[0].id);
    }
  }, [visibleCategories, activeCategory]);

  const activeMeta =
    CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0];

  return (
    <div
      id="page-settings"
      className="col-span-12 flex-1 flex flex-col gap-5 animate-page-enter"
    >
      {/* Top Control Center Header (Stitch 1:1) */}
      <section
        aria-label="Settings Control Center Header"
        className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/35">
            <span className="material-symbols-outlined text-2xl">settings</span>
          </span>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Settings &amp; Preferences
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Persistent local configuration stored in SQLite
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-on-surface-variant">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a setting (e.g. theme, backup...)"
              className="h-9 w-64 rounded-lg border border-outline-variant bg-surface-container-low pl-9 pr-3 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 font-mono text-[11px] text-secondary">
            <span
              className={`h-2 w-2 rounded-full ${
                saving ? 'bg-warning animate-pulse' : 'bg-success'
              }`}
            />
            {saving ? 'Saving...' : 'Saved Locally'}
          </span>

          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="twh-btn twh-btn-secondary h-9 px-3"
          >
            Reset Defaults
          </button>
        </div>
      </section>

      {/* 2-Pane Settings Body: Left 13-Category Nav + Right Panel */}
      <div className="flex-1 flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Settings Navigation */}
        <aside
          aria-label="Settings Categories"
          className="w-full lg:w-64 shrink-0 rounded-lg border border-outline-variant bg-surface-container p-3 flex flex-col gap-1"
        >
          {visibleCategories.map((cat) => {
            const active = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${
                  active
                    ? 'bg-primary/20 text-secondary font-semibold border border-primary/35'
                    : 'text-on-surface-variant hover:bg-surface-container-high/50 hover:text-on-surface border border-transparent'
                }`}
              >
                <span className="material-symbols-outlined text-lg shrink-0">
                  {cat.icon}
                </span>
                <span className="font-body text-body-sm truncate">
                  {cat.label}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Selected Category Panel */}
        <section
          aria-label="Selected Settings Category"
          className="flex-1 w-full rounded-lg border border-outline-variant bg-surface-container p-5 md:p-6 flex flex-col gap-4 min-h-[520px]"
        >
          <div className="flex items-center gap-3 border-b border-outline-variant pb-4">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-secondary">
              <span className="material-symbols-outlined text-xl">
                {activeMeta.icon}
              </span>
            </span>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                {activeMeta.label}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {activeMeta.desc}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-16 rounded-lg bg-surface-container-high skeleton-bar"
                />
              ))}
            </div>
          ) : activeCategory === 'general' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Default Landing Page"
                description="Module opened when TWH Desk starts"
              >
                <CustomDropdown
                  value={settings.general.defaultPage}
                  options={[
                    { value: 'Dashboard', label: 'Dashboard' },
                    { value: 'My Tasks', label: 'My Tasks' },
                    { value: 'Projects', label: 'Projects' },
                    { value: 'Notes', label: 'Notes' },
                    { value: 'File Explorer', label: 'File Explorer' },
                    { value: 'Calendar', label: 'Calendar' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      general: { ...p.general, defaultPage: v },
                    }))
                  }
                />
              </SettingRow>

              <SettingRow
                title="Confirm Before Deleting"
                description="Show confirmation dialog before deleting tasks, projects, notes, or files"
              >
                <ToggleSwitch
                  checked={settings.general.confirmDelete}
                  label="Confirm before deleting"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      general: { ...p.general, confirmDelete: v },
                    }))
                  }
                />
              </SettingRow>

              <SettingRow
                title="Time Format"
                description="Used in Calendar, Clocks, and task schedules"
              >
                <CustomDropdown
                  value={settings.general.timeFormat}
                  options={[
                    { value: '12-hour', label: '12-hour (AM/PM)' },
                    { value: '24-hour', label: '24-hour' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      general: { ...p.general, timeFormat: v },
                    }))
                  }
                />
              </SettingRow>

              <SettingRow
                title="Reduce Animations"
                description="Minimize motion effects on lower-power hardware"
              >
                <ToggleSwitch
                  checked={settings.general.reduceAnimations}
                  label="Reduce animations"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      general: { ...p.general, reduceAnimations: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'appearance' ? (
            <div className="flex flex-col gap-4">
              <SettingRow
                title="Color Theme"
                description="Switch between Obsidian Dark and Daylight Light mode"
              >
                <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container p-1 gap-1">
                  {(['dark', 'light'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        onSetLight(t === 'light');
                        void updateSettings((p) => ({
                          ...p,
                          appearance: { ...p.appearance, theme: t },
                        }));
                      }}
                      className={`rounded-md px-3 py-1 font-label text-label-sm capitalize ${
                        (isLight ? 'light' : 'dark') === t
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </SettingRow>

              <SettingRow
                title="Layout Density"
                description="Control spacing across cards, lists, and tables"
              >
                <CustomDropdown
                  value={settings.appearance.density}
                  options={[
                    { value: 'Comfortable', label: 'Comfortable' },
                    { value: 'Compact', label: 'Compact' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      appearance: { ...p.appearance, density: v },
                    }))
                  }
                />
              </SettingRow>

              {/* Live Appearance Preview */}
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2">
                <span className="font-label text-label-sm uppercase tracking-wider text-secondary">
                  Live Appearance Preview
                </span>
                <div className="rounded-lg border border-primary/40 bg-surface-container p-4 flex items-center justify-between">
                  <div>
                    <div className="font-headline text-title-md text-on-surface">
                      TWH Desk Workspace Card
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      Theme: {isLight ? 'Light' : 'Dark'} · Density:{' '}
                      {settings.appearance.density}
                    </div>
                  </div>
                  <span className="twh-btn twh-btn-primary h-8 px-3">
                    Primary Action
                  </span>
                </div>
              </div>
            </div>
          ) : activeCategory === 'dashboard' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Show Hero Banner"
                description="Display top visual command banner on Dashboard"
              >
                <ToggleSwitch
                  checked={settings.dashboard.showBanner}
                  label="Show hero banner"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      dashboard: { ...p.dashboard, showBanner: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Show Summary Metrics"
                description="Today's tasks, active projects, and productivity overview"
              >
                <ToggleSwitch
                  checked={settings.dashboard.showSummary}
                  label="Show summary metrics"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      dashboard: { ...p.dashboard, showSummary: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Show Active Projects & Recent Notes"
                description="Display linked projects and recent notes on Dashboard"
              >
                <ToggleSwitch
                  checked={settings.dashboard.showProjects}
                  label="Show projects and notes"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      dashboard: {
                        ...p.dashboard,
                        showProjects: v,
                        showNotes: v,
                      },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'tasks' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Default Tasks View"
                description="Preferred layout when opening My Tasks"
              >
                <CustomDropdown
                  value={settings.tasks.defaultView}
                  options={[
                    { value: 'List', label: 'List' },
                    { value: 'Board', label: 'Board' },
                    { value: 'Calendar', label: 'Calendar' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      tasks: { ...p.tasks, defaultView: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Highlight Overdue Tasks"
                description="Show red deadline indicators on overdue tasks"
              >
                <ToggleSwitch
                  checked={settings.tasks.overdueHighlight}
                  label="Highlight overdue tasks"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      tasks: { ...p.tasks, overdueHighlight: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'projects' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Default Projects View"
                description="Preferred layout on the Projects page"
              >
                <CustomDropdown
                  value={settings.projects.defaultView}
                  options={[
                    { value: 'Grid', label: 'Grid' },
                    { value: 'List', label: 'List' },
                    { value: 'Board', label: 'Board' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      projects: { ...p.projects, defaultView: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Show Project Cover Banners"
                description="Render custom cropped cover banners on project cards and headers"
              >
                <ToggleSwitch
                  checked={settings.projects.coverVisibility}
                  label="Show cover banners"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      projects: { ...p.projects, coverVisibility: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'notes' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Note Editor Autosave"
                description="Automatically save Markdown changes while typing"
              >
                <ToggleSwitch
                  checked={settings.notes.autoSave}
                  label="Note autosave"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      notes: { ...p.notes, autoSave: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="File Explorer Drag & Drop Default"
                description="Default action when dropping files from Windows Explorer"
              >
                <CustomDropdown
                  value={settings.notes.dragDropDefaultMode}
                  options={[
                    { value: 'link', label: 'Link from PC (No Duplicate)' },
                    { value: 'copy', label: 'Copy into Workspace' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      notes: { ...p.notes, dragDropDefaultMode: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'calendar' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Default Calendar View"
                description="Initial view when opening Calendar"
              >
                <CustomDropdown
                  value={settings.calendar.defaultView}
                  options={[
                    { value: 'month', label: 'Month' },
                    { value: 'week', label: 'Week' },
                    { value: 'day', label: 'Day' },
                    { value: 'agenda', label: 'Agenda' },
                  ]}
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      calendar: { ...p.calendar, defaultView: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Show Project Milestones"
                description="Display project milestone target dates on the calendar"
              >
                <ToggleSwitch
                  checked={settings.calendar.showMilestones}
                  label="Show project milestones"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      calendar: { ...p.calendar, showMilestones: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'notifications' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Desktop Notifications"
                description="Enable native Windows toast notifications for reminders"
              >
                <ToggleSwitch
                  checked={settings.notifications.enabled}
                  label="Enable notifications"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      notifications: { ...p.notifications, enabled: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Task Deadlines & Milestones"
                description="Notify before task due dates and project milestones"
              >
                <ToggleSwitch
                  checked={settings.notifications.taskDeadlines}
                  label="Deadline reminders"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        taskDeadlines: v,
                        milestones: v,
                      },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Test Windows Notification"
                description="Send a live Windows desktop notification right now"
              >
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await window.twhDesk?.sendTestNotification();
                    pushToast(
                      ok
                        ? 'Windows notification sent!'
                        : 'Desktop notifications are not supported.',
                      ok ? 'success' : 'error'
                    );
                  }}
                  className="twh-btn twh-btn-primary h-9 px-3.5"
                >
                  Send Test Notification
                </button>
              </SettingRow>
            </div>
          ) : activeCategory === 'widgets' ? (
            <div className="rounded-xl border border-outline-variant bg-surface-container-low p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-secondary font-title text-title-md">
                <span className="material-symbols-outlined">widgets</span>
                <span>Windows Desktop Widgets (Phase 9)</span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Desktop Widgets (3D Analog Clock, Digital Clock, Today&apos;s Tasks, Focus Timer, System Monitor, and Layout Presets) will be built in Phase 9 with genuine Windows desktop overlay integration.
              </p>
            </div>
          ) : activeCategory === 'storage' ? (
            <div className="flex flex-col gap-4">
              {storageStats && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4">
                    <div className="font-label text-label-sm text-on-surface-variant">
                      Data Directory
                    </div>
                    <div className="font-mono text-xs text-on-surface break-all mt-1">
                      {storageStats.dataRoot}
                    </div>
                  </div>
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4">
                    <div className="font-label text-label-sm text-on-surface-variant">
                      SQLite Database ({storageStats.journalMode.toUpperCase()} · v
                      {storageStats.schemaVersion})
                    </div>
                    <div className="font-mono text-xs text-secondary mt-1">
                      {formatBytes(storageStats.databaseBytes)} ·{' '}
                      {storageStats.backupsCount} backups ·{' '}
                      {storageStats.integrityOk ? 'Integrity OK' : 'Issue'}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const dest = await window.twhDesk?.createDatabaseBackup();
                    if (dest) {
                      pushToast('SQLite backup created');
                      void loadSettingsAndStats();
                    }
                  }}
                  className="twh-btn twh-btn-primary h-10"
                >
                  Create SQLite Backup
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await window.twhDesk?.verifyDatabaseIntegrity();
                    if (res) {
                      pushToast(res.message, res.ok ? 'success' : 'error');
                    }
                  }}
                  className="twh-btn twh-btn-secondary h-10"
                >
                  Verify Database Integrity
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const saved = await window.twhDesk?.exportWorkspaceJson();
                    if (saved) pushToast('Exported full workspace JSON');
                  }}
                  className="twh-btn twh-btn-secondary h-10"
                >
                  Export Workspace JSON
                </button>
                <button
                  type="button"
                  onClick={() => void window.twhDesk?.openDataFolder()}
                  className="twh-btn twh-btn-secondary h-10"
                >
                  Open Data Folder in Explorer
                </button>
              </div>
            </div>
          ) : activeCategory === 'privacy' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Offline-First Local Mode"
                description="Keep all tasks, projects, notes, and files 100% on your local machine"
              >
                <ToggleSwitch
                  checked={settings.privacy.localOnlyMode}
                  label="Offline-first local mode"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      privacy: { ...p.privacy, localOnlyMode: v },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : activeCategory === 'integrations' ? (
            <div className="flex flex-col gap-3">
              <SettingRow
                title="Windows Explorer Shell Integration"
                description="Allow Reveal in Explorer and Open with Windows Default App"
              >
                <ToggleSwitch
                  checked={settings.integrations.windowsExplorerShell}
                  label="Windows Explorer shell integration"
                  onChange={(v) =>
                    void updateSettings((p) => ({
                      ...p,
                      integrations: {
                        ...p.integrations,
                        windowsExplorerShell: v,
                      },
                    }))
                  }
                />
              </SettingRow>
            </div>
          ) : (
            <div className="rounded-xl border border-outline-variant bg-surface-container-low p-5 flex flex-col gap-2 font-mono text-xs text-on-surface-variant">
              <div className="font-headline text-title-md text-on-surface">
                {appInfo?.name ?? 'TWH Desk'} v{appInfo?.version ?? '0.1.0'}
              </div>
              <div>
                Electron {appInfo?.electronVersion ?? '—'} · Chromium{' '}
                {appInfo?.chromiumVersion ?? '—'} · Node{' '}
                {appInfo?.nodeVersion ?? '—'}
              </div>
              <div>
                Database: {dbHealth?.dialect ?? 'sqlite'} · Schema v
                {dbHealth?.schemaVersion ?? '—'} ·{' '}
                {dbHealth?.ok ? 'Healthy' : 'Check Needed'}
              </div>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={resetOpen}
        title="Reset Settings to Defaults"
        message="Restore all TWH Desk preferences to their default values?"
        onCancel={() => setResetOpen(false)}
        onConfirm={async () => {
          setResetOpen(false);
          const reset = await window.twhDesk?.resetSettings();
          if (reset) {
            setSettings(reset);
            onSetLight(reset.appearance.theme === 'light');
            pushToast('Settings reset to defaults');
          }
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
