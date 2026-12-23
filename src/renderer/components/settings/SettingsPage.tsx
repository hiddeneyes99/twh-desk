import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { AppInfo, DatabaseHealthSummary } from '../../../shared/ipc';
import {
  formatReminderSummary,
  type ReminderRecord,
} from '../../../shared/reminders';
import {
  DEFAULT_APP_SETTINGS,
  type SettingsCategoryId,
  type StorageBackupItem,
  type StorageStatsSummary,
} from '../../../shared/settings';
import { useAppSettings } from '../../contexts/SettingsContext';
import { DATA_CHANGED_EVENT, emitDataChanged } from '../../utils/data-sync';
import { playNotificationSound } from '../../utils/notifications';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown } from '../common/CustomDropdown';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { formatBytes } from '../notes/note-utils';
import { ReminderModal } from '../reminders/ReminderModal';
import {
  getBannerBackgroundStyle,
  resolveBannerImageUrl,
  SettingGroup,
  SettingRow,
  SliderControl,
  ToggleSwitch,
} from './SettingsPrimitives';

interface SettingsPageProps {
  appInfo: AppInfo | null;
  dbHealth: DatabaseHealthSummary | null;
  onOpenWidgets?: () => void;
}

interface CategoryMeta {
  id: SettingsCategoryId;
  label: string;
  icon: string;
  desc: string;
  badge?: string;
  keywords: string;
}

const CATEGORIES: CategoryMeta[] = [
  { id: 'general', label: 'General', icon: 'tune', desc: 'Startup, regional & accessibility', keywords: 'startup tray close default page language date time timezone scale font animations contrast' },
  { id: 'appearance', label: 'Appearance', icon: 'palette', desc: 'Theme, accents, density & preview', keywords: 'dark light system theme color accent purple blue cyan green custom density sidebar card radius background' },
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard_customize', desc: 'In-app cards, banner & section order', keywords: 'greeting banner presets upload section spotlight layout summary upcoming projects notes reorder' },
  { id: 'tasks', label: 'Tasks', icon: 'check_circle', desc: 'Views, sorting & completion rules', keywords: 'tasks list board calendar sort priority status completed recurring overdue reminder duration' },
  { id: 'projects', label: 'Projects', icon: 'folder_open', desc: 'Progress math, cards & archiving', keywords: 'projects grid list board sort card priority progress milestones archive cover icon' },
  { id: 'notes', label: 'Notes & Files', icon: 'description', desc: 'Editor, Explorer & attachments', keywords: 'notes template autosave export markdown html pdf monospace wordcount explorer sort preview folder trash storage drag drop' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar_today', desc: 'Work hours, week start & clock', keywords: 'calendar month week day agenda sunday monday timezone working days hours duration completed milestones color 3d analog clock' },
  { id: 'notifications', label: 'Notifications', icon: 'notifications', desc: 'Reminders, sounds & quiet hours', keywords: 'notifications toast deadlines events milestones timing sound quiet hours test history' },
  { id: 'storage', label: 'Data & Storage', icon: 'database', desc: 'SQLite vault, backups & cache', keywords: 'sqlite database backup restore integrity cache attachments export import folder storage path' },
  { id: 'privacy', label: 'Privacy & Security', icon: 'shield_lock', desc: 'App lock, PIN & privacy', keywords: 'privacy offline pin lock inactivity sensitive telemetry crash activity' },
  { id: 'integrations', label: 'Integrations', icon: 'hub', desc: 'Local sync & connected apps', keywords: 'windows explorer shell github youtube google calendar notion integrations' },
  { id: 'about', label: 'About & Updates', icon: 'info', desc: 'Version, licenses & feedback', keywords: 'about version electron react chromium updates release notes github licenses bug feature' },
];

const ACCENT_MAP: Record<string, string> = {
  purple: '#7545F5',
  blue: '#3B82F6',
  cyan: '#36C5F0',
  green: '#34D399',
};

export function SettingsPage({
  appInfo,
  dbHealth,
  onOpenWidgets,
}: SettingsPageProps) {
  const {
    settings,
    loading,
    saving,
    isLight,
    updateSettings,
    replaceSettings,
    resetSettings,
  } = useAppSettings();

  const [activeCategory, setActiveCategory] =
    useState<SettingsCategoryId>('general');
  const [search, setSearch] = useState('');
  const [storageStats, setStorageStats] = useState<StorageStatsSummary | null>(
    null
  );
  const [backups, setBackups] = useState<StorageBackupItem[]>([]);
  const [scheduledReminders, setScheduledReminders] = useState<ReminderRecord[]>([]);
  const [editingReminder, setEditingReminder] = useState<ReminderRecord | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => undefined,
  });

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const [infoModal, setInfoModal] = useState<{
    open: boolean;
    title: string;
    lines: string[];
  }>({ open: false, title: '', lines: [] });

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

  const loadStorageData = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) return;
    const [stats, backupList, remList] = await Promise.all([
      api.getStorageStats().catch(() => null),
      api.listDatabaseBackups().catch(() => []),
      api.listReminders().catch(() => []),
    ]);
    setStorageStats(stats);
    setBackups(backupList);
    setScheduledReminders(remList);
  }, []);

  useEffect(() => {
    void loadStorageData();
    const onChanged = () => void loadStorageData();
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [loadStorageData]);

  const q = search.trim().toLowerCase();
  const matchesQuery = useCallback(
    (text: string) => (q ? text.toLowerCase().includes(q) : false),
    [q]
  );

  const visibleCategories = useMemo(() => {
    if (!q) return CATEGORIES;
    return CATEGORIES.filter((c) =>
      `${c.label} ${c.desc} ${c.keywords}`.toLowerCase().includes(q)
    );
  }, [q]);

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

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(pinInput)) {
      setPinError('PIN must be 4 to 8 numeric digits.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError('PIN entries do not match.');
      return;
    }
    const ok = await window.twhDesk?.setAppPin(pinInput);
    if (ok) {
      updateSettings((prev) => ({
        ...prev,
        privacy: {
          ...prev.privacy,
          pinConfigured: true,
          appLockEnabled: true,
        },
      }));
      setPinModalOpen(false);
      setPinInput('');
      setPinConfirm('');
      setPinError('');
      pushToast('Application PIN configured and App Lock enabled');
    } else {
      setPinError('Failed to store PIN securely.');
    }
  };

  const openInfoKind = (
    kind: 'release' | 'github' | 'licenses' | 'bug' | 'feature' | 'attachments'
  ) => {
    if (kind === 'release') {
      setInfoModal({
        open: true,
        title: `Release Notes — v${appInfo?.version ?? '1.1.0'}`,
        lines: [
          '• v1.1.0 Smart Notification Timing: Schedule exact date/time, daily, or repeating alerts on Tasks, Subtasks, Projects, and Notes — stop after N notifications or auto-stop on completion.',
          '• v1.1.0 Modal Viewport Polish: Portaled, scroll-safe dialogs prevent top clipping on all screen sizes.',
          '• v1.0.0 Core Suite: Dashboard, Tasks, Projects, Notes, File Explorer, Calendar, Desktop Widgets, SQLite vault, and Windows installer.',
        ],
      });
    } else if (kind === 'github') {
      setInfoModal({
        open: true,
        title: 'TWH Desk — Source & Architecture',
        lines: [
          'Stack: Electron + React 19 + TypeScript + Tailwind CSS + SQLite (better-sqlite3).',
          'Architecture: Offline-first local vault with IPC contextIsolation & sandboxed preload.',
          `Runtime: Electron ${appInfo?.electronVersion ?? '—'} · Chromium ${appInfo?.chromiumVersion ?? '—'} · Node ${appInfo?.nodeVersion ?? '—'}`,
        ],
      });
    } else if (kind === 'licenses') {
      setInfoModal({
        open: true,
        title: 'Open-Source Licenses',
        lines: [
          '• React & React DOM — MIT License',
          '• Electron — MIT License',
          '• better-sqlite3 — MIT License',
          '• Tailwind CSS — MIT License',
          '• Material Symbols Outlined — Apache 2.0 License',
        ],
      });
    } else if (kind === 'bug') {
      setInfoModal({
        open: true,
        title: 'Diagnostics & Bug Report',
        lines: [
          `App Version: ${appInfo?.version ?? '1.1.0'} (${appInfo?.platform ?? 'win32'} ${appInfo?.arch ?? 'x64'})`,
          `Database: ${dbHealth?.dialect ?? 'sqlite'} v${dbHealth?.schemaVersion ?? '—'} (${dbHealth?.journalMode ?? 'wal'})`,
          `Integrity: ${dbHealth?.integrityOk ? 'OK' : 'Check Required'}`,
          `Data Root: ${storageStats?.dataRoot ?? '—'}`,
        ],
      });
    } else if (kind === 'feature') {
      setInfoModal({
        open: true,
        title: 'Feature Roadmap',
        lines: [
          '• Phase 9: Native Windows 11 Desktop Widget Host overlay windows.',
          '• Phase 10: Packaging, Windows Installer (.exe), and auto-update channel.',
        ],
      });
    } else {
      setInfoModal({
        open: true,
        title: 'Manage Attachments',
        lines: [
          `Total Attachment Files: ${storageStats?.attachmentsCount ?? 0}`,
          `Total Attachment Size: ${formatBytes(storageStats?.attachmentsBytes ?? 0)}`,
          `Storage Path: ${settings.notes.storageLocation || storageStats?.dataRoot || '—'}`,
        ],
      });
    }
  };

  // Computed Storage Bar breakdown
  const totalUsageBytes =
    (storageStats?.databaseBytes ?? 0) +
    (storageStats?.attachmentsBytes ?? 0) +
    (storageStats?.backupsBytes ?? 0) +
    (storageStats?.cacheBytes ?? 0);
  const safeTotal = Math.max(1, totalUsageBytes);
  const dbPct = Math.max(
    4,
    Math.round(((storageStats?.databaseBytes ?? 0) / safeTotal) * 100)
  );
  const attPct = Math.round(
    ((storageStats?.attachmentsBytes ?? 0) / safeTotal) * 100
  );
  const bakPct = Math.round(
    ((storageStats?.backupsBytes ?? 0) / safeTotal) * 100
  );
  const cachePct = Math.max(0, 100 - dbPct - attPct - bakPct);

  const g = settings.general;
  const a = settings.appearance;
  const d = settings.dashboard;
  const t = settings.tasks;
  const p = settings.projects;
  const n = settings.notes;
  const c = settings.calendar;
  const notif = settings.notifications;
  const pr = settings.privacy;
  const accentHex =
    a.accentKey === 'custom'
      ? a.customColor
      : ACCENT_MAP[a.accentKey] ?? '#7545F5';

  return (
    <div
      id="page-settings"
      className="col-span-12 flex-1 flex flex-col gap-5 animate-page-enter"
    >
      {/* Top Control Center Header (Stitch 1:1) */}
      <section
        aria-label="Settings Control Center Header"
        className="rounded-xl border border-outline-variant bg-surface-container p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/35">
            <span className="material-symbols-outlined text-2xl">tune</span>
          </span>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Settings Control Center
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Configure application behaviour, visual themes, productivity modules, and Windows Desktop Widgets.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-lg border border-outline bg-surface-container-low px-3 h-10 w-64 sm:w-72 focus-within:border-primary">
            <span className="material-symbols-outlined text-base text-secondary">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a setting (e.g. widgets, theme, pin)..."
              className="w-full border-0 bg-transparent p-0 font-body text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
            />
          </label>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 font-mono text-[11px] text-secondary">
            <span
              className={`h-2 w-2 rounded-full ${
                saving ? 'bg-warning animate-pulse' : 'bg-success'
              }`}
            />
            {saving ? 'Saving...' : 'Saved Locally'}
          </span>

          <button
            type="button"
            onClick={() =>
              setConfirmState({
                open: true,
                title: 'Reset Settings to Defaults',
                message:
                  'Restore all TWH Desk preferences across all 13 categories to their default values?',
                onConfirm: async () => {
                  const res = await resetSettings();
                  if (res) pushToast('All settings restored to defaults');
                },
              })
            }
            className="twh-btn twh-btn-secondary"
          >
            <span className="material-symbols-outlined text-base text-warning">
              restart_alt
            </span>
            <span>Reset to Defaults</span>
          </button>
        </div>
      </section>

      {/* Search Results Banner */}
      {q && (
        <div className="rounded-lg border border-secondary/40 bg-primary-container/40 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base text-secondary">
              filter_alt
            </span>
            <span className="font-body text-body-sm text-on-surface">
              Highlighting matches for &ldquo;{search.trim()}&rdquo; in{' '}
              <strong>{activeMeta.label}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="font-label text-label-sm text-secondary hover:underline"
          >
            Clear search
          </button>
        </div>
      )}

      {/* 2-Pane Settings Body */}
      <div className="flex-1 flex flex-col lg:flex-row gap-5 items-start">
        {/* Left 13-Category Navigation */}
        <aside
          aria-label="Settings Categories"
          className="w-full lg:w-64 shrink-0 rounded-xl border border-outline-variant bg-surface-container p-3 flex flex-col gap-1 lg:sticky lg:top-20"
        >
          {visibleCategories.map((cat) => {
            const active = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center justify-between gap-2.5 rounded-lg px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-primary text-on-primary shadow-md shadow-primary/25'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="material-symbols-outlined text-lg shrink-0">
                    {cat.icon}
                  </span>
                  <span className="font-title text-title-md truncate">
                    {cat.label}
                  </span>
                </div>
                {cat.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                      active
                        ? 'bg-on-primary/20 text-on-primary'
                        : 'bg-primary/20 text-secondary'
                    }`}
                  >
                    {cat.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Selected Category Panel */}
        <section
          aria-label="Selected Settings Category"
          className="flex-1 w-full flex flex-col gap-4 min-w-0"
        >
          {loading ? (
            <div className="rounded-xl border border-outline-variant bg-surface-container p-6 flex flex-col gap-3">
              {[1, 2, 3, 4].map((k) => (
                <div
                  key={k}
                  className="h-16 rounded-lg bg-surface-container-high skeleton-bar"
                />
              ))}
            </div>
          ) : activeCategory === 'general' ? (
            <>
              <SettingGroup
                title="Application"
                subtitle="Control Windows startup, window closing behaviour, and default landing workspace."
              >
                <SettingRow
                  title="Start with Windows"
                  description="Launch TWH Desk automatically when Windows signs in."
                  highlighted={matchesQuery('start with windows startup boot')}
                >
                  <ToggleSwitch
                    checked={g.startWithWindows}
                    label="Start with Windows"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, startWithWindows: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Minimize to System Tray"
                  description="Keep background reminders alive in the Windows notification area."
                  highlighted={matchesQuery('minimize system tray background')}
                >
                  <ToggleSwitch
                    checked={g.minimizeToTray}
                    label="Minimize to System Tray"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, minimizeToTray: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Close Button Behaviour"
                  description="Choose what happens when clicking the top-right window close button."
                  highlighted={matchesQuery('close button behaviour exit tray')}
                >
                  <CustomDropdown
                    value={g.closeBehaviour}
                    options={[
                      { value: 'Minimize to Tray', label: 'Minimize to Tray' },
                      { value: 'Exit Application', label: 'Exit Application' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, closeBehaviour: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Launch Minimized"
                  description="Start directly in the system tray without opening the main window."
                  highlighted={matchesQuery('launch minimized startup')}
                >
                  <ToggleSwitch
                    checked={g.launchMinimized}
                    disabled={!g.startWithWindows}
                    label="Launch Minimized"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, launchMinimized: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Opening Page"
                  description="Workspace opened automatically on launch."
                  highlighted={matchesQuery('default opening page landing home')}
                >
                  <CustomDropdown
                    value={g.defaultPage}
                    options={[
                      { value: 'Dashboard', label: 'Dashboard' },
                      { value: 'My Tasks', label: 'My Tasks' },
                      { value: 'Projects', label: 'Projects' },
                      { value: 'Notes', label: 'Notes' },
                      { value: 'File Explorer', label: 'File Explorer' },
                      { value: 'Calendar', label: 'Calendar' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, defaultPage: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Confirm Before Deleting Items"
                  description="Show a confirmation dialog before deleting tasks, projects, notes, or files."
                  highlighted={matchesQuery('confirm before deleting safety')}
                >
                  <ToggleSwitch
                    checked={g.confirmDelete}
                    label="Confirm before deleting"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, confirmDelete: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Regional & Formats"
                subtitle="Configure language, date formatting, clock format, and local timezone."
              >
                <SettingRow
                  title="Language"
                  description="Interface language for labels and navigation."
                  highlighted={matchesQuery('language locale')}
                >
                  <CustomDropdown
                    value={g.language}
                    options={[
                      { value: 'English (US)', label: 'English (US)' },
                      { value: 'English (UK)', label: 'English (UK)' },
                      { value: 'Hindi', label: 'Hindi' },
                      { value: 'German', label: 'German' },
                      { value: 'Japanese', label: 'Japanese' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, language: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Date Format"
                  description="Applied across tasks, notes, and calendar headers."
                  highlighted={matchesQuery('date format')}
                >
                  <CustomDropdown
                    value={g.dateFormat}
                    options={[
                      { value: 'DD MMM YYYY', label: 'DD MMM YYYY' },
                      { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                      { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, dateFormat: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Time Format"
                  description="Choose 12-hour or 24-hour clock display."
                  highlighted={matchesQuery('time format clock 12 24')}
                >
                  <CustomDropdown
                    value={g.timeFormat}
                    options={[
                      { value: '12-hour', label: '12-hour (AM/PM)' },
                      { value: '24-hour', label: '24-hour' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, timeFormat: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Timezone"
                  description="Used for calendar schedules and reminders."
                  highlighted={matchesQuery('timezone')}
                >
                  <CustomDropdown
                    value={g.timezone}
                    options={[
                      { value: 'UTC+05:30 IST', label: 'UTC+05:30 IST' },
                      { value: 'UTC-08:00 Pacific', label: 'UTC-08:00 Pacific' },
                      { value: 'UTC+00:00 UTC', label: 'UTC+00:00 UTC' },
                      { value: 'UTC+01:00 CET', label: 'UTC+01:00 CET' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, timezone: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Accessibility"
                subtitle="Adjust interface scaling, font readability, motion, and contrast."
              >
                <SettingRow
                  title="Interface Scaling"
                  description={`Scale desktop UI density (${g.interfaceScale}%).`}
                  highlighted={matchesQuery('interface scaling zoom')}
                >
                  <SliderControl
                    label="Interface scaling"
                    min={90}
                    max={125}
                    step={5}
                    unit="%"
                    value={g.interfaceScale}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, interfaceScale: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Font Size"
                  description="Base reading size for lists, notes, and settings."
                  highlighted={matchesQuery('font size typography')}
                >
                  <CustomDropdown
                    value={g.fontSize}
                    options={[
                      { value: 'Compact', label: 'Compact' },
                      { value: 'Default', label: 'Default' },
                      { value: 'Large', label: 'Large' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, fontSize: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Reduce Animations"
                  description="Minimize motion and surface transitions."
                  highlighted={matchesQuery('reduce animations motion')}
                >
                  <ToggleSwitch
                    checked={g.reduceAnimations}
                    label="Reduce animations"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, reduceAnimations: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Enhanced Contrast"
                  description="Increase border and text contrast across dark surfaces."
                  highlighted={matchesQuery('enhanced contrast')}
                >
                  <ToggleSwitch
                    checked={g.enhancedContrast}
                    label="Enhanced contrast"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, enhancedContrast: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'appearance' ? (
            <>
              {/* Live Appearance Preview */}
              <div className="rounded-xl border border-outline bg-surface-container p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-headline text-headline-md text-on-surface">
                      Live Appearance Preview
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Updates immediately as you change theme, accent, radius, or density.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: DEFAULT_APP_SETTINGS.appearance,
                      }));
                      pushToast('Appearance restored to defaults');
                    }}
                    className="twh-btn twh-btn-secondary"
                  >
                    Restore Default Appearance
                  </button>
                </div>

                <div
                  style={{
                    background: isLight
                      ? '#F3F5FA'
                      : a.backgroundStyle === 'Night Peaks Glow'
                      ? '#0B1022'
                      : '#080D1B',
                    borderRadius: `${a.borderRadius}px`,
                  }}
                  className="border border-outline p-5 flex flex-col gap-3 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{ color: isLight ? '#0F172A' : '#F1F3FA' }}
                      className="font-headline text-title-lg"
                    >
                      TWH Desk Workspace
                    </span>
                    <span
                      style={{
                        background: accentHex,
                        color: '#FFFFFF',
                        borderRadius: `${Math.max(6, a.borderRadius - 4)}px`,
                      }}
                      className="px-3 py-1 font-label text-label-sm"
                    >
                      Primary Accent
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div
                      style={{
                        background: isLight ? '#FFFFFF' : '#111A2E',
                        borderRadius: `${a.borderRadius}px`,
                      }}
                      className={`border border-outline/60 ${
                        a.density === 'Compact' ? 'p-3' : 'p-4'
                      } flex flex-col gap-2`}
                    >
                      <span
                        style={{ color: isLight ? '#0F172A' : '#F1F3FA' }}
                        className="font-title text-title-md"
                      >
                        TWH-201 · Vault Audit
                      </span>
                      <span
                        style={{ color: isLight ? '#475569' : '#929BB0' }}
                        className="font-body text-body-sm"
                      >
                        Previewing {a.cardStyle} card · {a.density} density
                      </span>
                      <div className="h-2 w-full rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          style={{ width: '72%', background: accentHex }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                    <div
                      style={{
                        background: isLight ? '#FFFFFF' : '#111A2E',
                        borderRadius: `${a.borderRadius}px`,
                      }}
                      className={`border border-outline/60 ${
                        a.density === 'Compact' ? 'p-3' : 'p-4'
                      } flex items-center justify-between`}
                    >
                      <div>
                        <div
                          style={{ color: isLight ? '#0F172A' : '#F1F3FA' }}
                          className="font-title text-title-md"
                        >
                          Sidebar: {a.sidebarStyle}
                        </div>
                        <div
                          style={{ color: isLight ? '#475569' : '#929BB0' }}
                          className="font-mono text-xs"
                        >
                          Radius {a.borderRadius}px · {g.interfaceScale}%
                        </div>
                      </div>
                      <span
                        className="material-symbols-outlined text-2xl"
                        style={{ color: accentHex }}
                      >
                        palette
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <SettingGroup
                title="Theme & Accent Colours"
                subtitle="Personalize dark/light polarity and primary highlight hue."
              >
                <SettingRow
                  title="Theme Mode"
                  description="Switch between Dark navy, Light surface, or Windows system preference."
                  highlighted={matchesQuery('theme mode dark light system')}
                >
                  <div className="flex flex-wrap gap-2">
                    {(['dark', 'light', 'system'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          updateSettings((prev) => ({
                            ...prev,
                            appearance: { ...prev.appearance, theme: mode },
                          }))
                        }
                        className={`rounded-lg border px-3.5 py-2 font-label text-label-sm capitalize transition-colors ${
                          a.theme === mode
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        {mode === 'system' ? 'System Default' : mode}
                      </button>
                    ))}
                  </div>
                </SettingRow>

                <SettingRow
                  title="Accent Colour"
                  description="Choose a preset or pick any custom accent colour."
                  highlighted={matchesQuery('accent colour purple blue cyan green custom')}
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    {(['purple', 'blue', 'cyan', 'green'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-label={`Accent ${k}`}
                        onClick={() =>
                          updateSettings((prev) => ({
                            ...prev,
                            appearance: { ...prev.appearance, accentKey: k },
                          }))
                        }
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                          a.accentKey === k
                            ? 'border-on-surface scale-105'
                            : 'border-transparent'
                        }`}
                        style={{ background: ACCENT_MAP[k] }}
                      />
                    ))}
                    <label className="inline-flex items-center gap-2 rounded-lg border border-outline bg-surface-container-low px-2.5 h-9 cursor-pointer">
                      <input
                        type="color"
                        value={a.customColor}
                        onChange={(e) =>
                          updateSettings((prev) => ({
                            ...prev,
                            appearance: {
                              ...prev.appearance,
                              accentKey: 'custom',
                              customColor: e.target.value,
                            },
                          }))
                        }
                        className="h-6 w-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                      />
                      <span className="font-mono text-xs text-on-surface-variant">
                        Custom
                      </span>
                    </label>
                  </div>
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Layout, Surfaces & Motion"
                subtitle="Fine-tune density, sidebar, cards, corner radius, and background."
              >
                <SettingRow
                  title="Layout Density"
                  description="Adjust spacing between cards and list rows."
                >
                  <CustomDropdown
                    value={a.density}
                    options={[
                      { value: 'Comfortable', label: 'Comfortable' },
                      { value: 'Compact', label: 'Compact' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, density: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Sidebar Appearance"
                  description="Visual treatment of the left navigation rail."
                >
                  <CustomDropdown
                    value={a.sidebarStyle}
                    options={[
                      { value: 'Default Navy', label: 'Default Navy' },
                      { value: 'Elevated Glass', label: 'Elevated Glass' },
                      { value: 'Minimal', label: 'Minimal' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, sidebarStyle: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Card Appearance"
                  description="Surface elevation and border style for workspace cards."
                >
                  <CustomDropdown
                    value={a.cardStyle}
                    options={[
                      { value: 'Bordered', label: 'Bordered' },
                      { value: 'Elevated', label: 'Elevated' },
                      { value: 'Glassmorphic', label: 'Glassmorphic' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, cardStyle: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Border Radius"
                  description={`Corner roundness (${a.borderRadius}px).`}
                >
                  <SliderControl
                    label="Border radius"
                    min={6}
                    max={20}
                    step={2}
                    unit="px"
                    value={a.borderRadius}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, borderRadius: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Animation Intensity"
                  description="Control hover and transition responsiveness."
                >
                  <CustomDropdown
                    value={a.animationIntensity}
                    options={[
                      { value: 'Off', label: 'Off' },
                      { value: 'Subtle', label: 'Subtle' },
                      { value: 'Standard', label: 'Standard' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, animationIntensity: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Background Customization"
                  description="Backdrop texture behind main workspace panels."
                >
                  <CustomDropdown
                    value={a.backgroundStyle}
                    options={[
                      { value: 'Solid Navy', label: 'Solid Navy' },
                      { value: 'Night Peaks Glow', label: 'Night Peaks Glow' },
                      { value: 'Subtle Grid', label: 'Subtle Grid' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, backgroundStyle: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'dashboard' ? (
            <>
              <div className="rounded-lg border border-tertiary/40 bg-tertiary/10 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-lg text-tertiary">
                    info
                  </span>
                  <span className="font-body text-body-sm text-on-surface">
                    These settings configure your <strong>in-app Dashboard</strong>. To manage floating Windows desktop overlays, open{' '}
                    <strong>Desktop Widgets</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenWidgets?.()}
                  className="twh-btn twh-btn-secondary shrink-0"
                >
                  Open Desktop Widgets
                </button>
              </div>

              <SettingGroup
                title="Dashboard Banner & Section Images"
                subtitle="Choose a preset or upload custom images for the Dashboard hero banner and section spotlight."
              >
                <div className="rounded-lg border border-outline bg-surface p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Live Dashboard Banner Preview
                    </span>
                    <span className="font-mono text-xs text-secondary">
                      {d.showBanner
                        ? `${d.bannerHeight} · ${d.bannerOpacity}% image`
                        : 'Banner Hidden'}
                    </span>
                  </div>
                  {d.showBanner ? (
                    <div
                      className={`relative ${
                        d.bannerHeight === 'Compact'
                          ? 'h-24'
                          : d.bannerHeight === 'Tall'
                          ? 'h-44'
                          : 'h-32'
                      } w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low flex items-center justify-between px-6`}
                    >
                      {(() => {
                        const previewUrl = resolveBannerImageUrl(d.bannerImage);
                        if (previewUrl) {
                          return (
                            <img
                              src={previewUrl}
                              alt="Dashboard Banner Preview"
                              className="absolute inset-0 h-full w-full object-cover pointer-events-none"
                              style={{ opacity: d.bannerOpacity / 100 }}
                            />
                          );
                        }
                        return (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: getBannerBackgroundStyle(d.bannerImage),
                              opacity: d.bannerOpacity / 100,
                            }}
                          />
                        );
                      })()}
                      <div className="relative z-10 flex flex-col gap-1">
                        <span className="font-headline text-headline-md text-on-surface">
                          {(() => {
                            const hr = new Date().getHours();
                            const autoTime =
                              hr >= 5 && hr < 12
                                ? 'Good Morning'
                                : hr >= 12 && hr < 17
                                ? 'Good Afternoon'
                                : hr >= 17 && hr < 21
                                ? 'Good Evening'
                                : 'Good Night';
                            const nm = (d.userName ?? 'Afsar').trim();
                            const ttl =
                              d.greetingTitle && d.greetingTitle !== 'None'
                                ? d.greetingTitle
                                : '';
                            const fullNm = [ttl, nm].filter(Boolean).join(' ');
                            const mode = d.greetingMode ?? 'Auto Time-of-Day';
                            if (mode === 'Custom' && d.greeting.trim()) {
                              return d.greeting
                                .replace(/\{name\}/gi, fullNm || nm || 'there')
                                .replace(/\{time\}/gi, autoTime);
                            }
                            const prefix =
                              mode === 'Welcome Back' ? 'Welcome back' : autoTime;
                            return fullNm ? `${prefix}, ${fullNm}!` : prefix;
                          })()}
                        </span>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {(d.subtitleTagline ?? '').trim() || 'Stay focused. Make it count.'}
                        </span>
                      </div>
                      {d.showSectionImages && (
                        <div
                          className="relative z-10 h-16 w-16 rounded-lg border border-secondary/40 shadow-lg overflow-hidden flex items-center justify-center"
                          style={
                            d.activeSectionImage.startsWith('preset:')
                              ? {
                                  background: getBannerBackgroundStyle(
                                    d.activeSectionImage
                                  ),
                                }
                              : undefined
                          }
                        >
                          {d.activeSectionImage.startsWith('preset:') ? (
                            <span className="material-symbols-outlined text-2xl text-secondary">
                              shield
                            </span>
                          ) : (
                            <img
                              src={d.activeSectionImage}
                              alt="Spotlight"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-low py-6 text-center font-body text-body-sm text-on-surface-variant">
                      Dashboard banner is currently hidden.
                    </div>
                  )}
                </div>

                <SettingRow
                  title="Show Dashboard Banner"
                  description="Display a visual hero banner at the top of the Dashboard."
                >
                  <ToggleSwitch
                    checked={d.showBanner}
                    label="Show dashboard banner"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showBanner: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Banner Height"
                  description="Vertical size of the Dashboard hero banner."
                >
                  <CustomDropdown
                    value={d.bannerHeight}
                    options={[
                      { value: 'Compact', label: 'Compact' },
                      { value: 'Medium', label: 'Medium' },
                      { value: 'Tall', label: 'Tall' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, bannerHeight: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Banner Image Opacity"
                  description={`Blend strength over the dark navy backdrop (${d.bannerOpacity}%).`}
                >
                  <SliderControl
                    label="Banner image opacity"
                    min={15}
                    max={90}
                    step={5}
                    unit="%"
                    disabled={!d.showBanner}
                    value={d.bannerOpacity}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, bannerOpacity: v },
                      }))
                    }
                  />
                </SettingRow>

                <div className="rounded-lg border border-outline-variant bg-surface-container-low/70 p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-title text-title-md text-on-surface">
                        Banner Presets &amp; Custom Upload
                      </span>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Pick a pre-made TWH Desk banner or upload your own wide photo.
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-secondary/30 bg-secondary/10 px-2.5 py-0.5 font-mono text-[11px] text-secondary">
                        <span className="material-symbols-outlined text-xs">
                          aspect_ratio
                        </span>
                        Best size: 1600 × 240 px (5:1 – 6:1 wide landscape, JPG/PNG/WebP)
                      </span>
                    </div>
                    <label className="twh-btn twh-btn-secondary cursor-pointer">
                      <span className="material-symbols-outlined text-base text-secondary">
                        upload
                      </span>
                      <span>Upload Banner</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            const src = String(ev.target?.result ?? '');
                            if (!src) return;
                            updateSettings((prev) => ({
                              ...prev,
                              dashboard: {
                                ...prev.dashboard,
                                bannerImage: src,
                                bannerPresets: [
                                  ...prev.dashboard.bannerPresets,
                                  {
                                    id: `bp-${Date.now()}`,
                                    name: file.name.slice(0, 18),
                                    src,
                                  },
                                ],
                              },
                            }));
                            pushToast('Custom banner uploaded');
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                    {d.bannerPresets.map((bp) => {
                      const isSel = d.bannerImage === bp.src;
                      return (
                        <button
                          key={bp.id}
                          type="button"
                          onClick={() =>
                            updateSettings((prev) => ({
                              ...prev,
                              dashboard: { ...prev.dashboard, bannerImage: bp.src },
                            }))
                          }
                          className={`overflow-hidden rounded-lg border text-left transition-all ${
                            isSel
                              ? 'border-primary ring-2 ring-primary/40'
                              : 'border-outline-variant hover:border-secondary/60'
                          }`}
                        >
                          {(() => {
                            const thumbUrl = resolveBannerImageUrl(bp.src);
                            if (thumbUrl) {
                              return (
                                <img
                                  src={thumbUrl}
                                  alt={bp.name}
                                  className="h-14 w-full object-cover"
                                />
                              );
                            }
                            return (
                              <div
                                className="h-14 w-full"
                                style={{
                                  background: getBannerBackgroundStyle(bp.src),
                                }}
                              />
                            );
                          })()}
                          <div className="bg-surface-container-low px-2 py-1 flex items-center justify-between gap-1">
                            <span className="font-label text-[11px] text-on-surface truncate">
                              {bp.name}
                            </span>
                            {isSel && (
                              <span className="material-symbols-outlined text-sm text-secondary shrink-0">
                                check_circle
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </SettingGroup>

              <SettingGroup
                title="Dashboard Layout & Greeting"
                subtitle="Customize how the main TWH Desk Dashboard greets you and structures cards."
              >
                <SettingRow
                  title="Dashboard Layout"
                  description="Select the default grid arrangement."
                >
                  <CustomDropdown
                    value={d.layout}
                    options={[
                      { value: 'Command Grid', label: 'Command Grid' },
                      { value: 'Focus Split', label: 'Focus Split' },
                      { value: 'Compact Overview', label: 'Compact Overview' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, layout: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Your Name"
                  description="Just enter your name—TWH Desk greets you automatically."
                >
                  <input
                    type="text"
                    value={d.userName ?? 'Afsar'}
                    placeholder="e.g. Afsar"
                    onChange={(e) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, userName: e.target.value },
                      }))
                    }
                    className="w-64 rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </SettingRow>
                <SettingRow
                  title="Title / Honorific"
                  description="Optional prefix like Boss, Sir, Chief, or Captain."
                >
                  <CustomDropdown
                    value={d.greetingTitle ?? 'None'}
                    options={[
                      { value: 'None', label: 'None (Name only)' },
                      { value: 'Boss', label: 'Boss' },
                      { value: 'Sir', label: 'Sir' },
                      { value: 'Chief', label: 'Chief' },
                      { value: 'Captain', label: 'Captain' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, greetingTitle: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Greeting Style"
                  description="Auto shifts between Morning, Afternoon, Evening & Night."
                >
                  <CustomDropdown
                    value={d.greetingMode ?? 'Auto Time-of-Day'}
                    options={[
                      { value: 'Auto Time-of-Day', label: 'Auto Time-of-Day' },
                      { value: 'Welcome Back', label: 'Welcome Back' },
                      { value: 'Custom', label: 'Custom Template' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, greetingMode: v },
                      }))
                    }
                  />
                </SettingRow>
                {(d.greetingMode ?? 'Auto Time-of-Day') === 'Custom' && (
                  <SettingRow
                    title="Custom Greeting"
                    description="Supports {name} and {time} placeholders."
                  >
                    <input
                      type="text"
                      value={d.greeting}
                      placeholder="e.g. {time}, {name}!"
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          dashboard: { ...prev.dashboard, greeting: e.target.value },
                        }))
                      }
                      className="w-64 rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </SettingRow>
                )}
                <SettingRow
                  title="Daily Tagline / Mantra"
                  description="Leave empty for an automatic time-of-day tagline."
                >
                  <input
                    type="text"
                    value={d.subtitleTagline ?? ''}
                    placeholder="Auto time-of-day tagline"
                    onChange={(e) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: {
                          ...prev.dashboard,
                          subtitleTagline: e.target.value,
                        },
                      }))
                    }
                    className="w-64 rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </SettingRow>
                <SettingRow
                  title="Dynamic Time-of-Day Icon"
                  description="Show Sun, Twilight, or Moon icon beside your greeting."
                >
                  <ToggleSwitch
                    checked={d.showGreetingIcon ?? true}
                    label="Show time icon"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showGreetingIcon: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Section & Card Visibility"
                subtitle="Show or hide individual Dashboard modules."
              >
                <SettingRow
                  title="Show Today's Summary"
                  description="Display daily task completion and focus metrics."
                >
                  <ToggleSwitch
                    checked={d.showSummary}
                    label="Show summary"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showSummary: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Show Upcoming Tasks"
                  description="Display tasks due today and this week."
                >
                  <ToggleSwitch
                    checked={d.showUpcoming}
                    label="Show upcoming tasks"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showUpcoming: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Show Active Projects"
                  description="Display active initiative cards and progress."
                >
                  <ToggleSwitch
                    checked={d.showProjects}
                    label="Show active projects"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showProjects: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Show Recent Notes"
                  description="Display pinned and recently edited notes."
                >
                  <ToggleSwitch
                    checked={d.showNotes}
                    label="Show recent notes"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        dashboard: { ...prev.dashboard, showNotes: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Rearrange Dashboard Sections"
                subtitle="Change the top-to-bottom order of sections on the Dashboard."
              >
                {d.sectionOrder.map((sec, idx) => (
                  <div
                    key={sec}
                    className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-secondary">
                        0{idx + 1}
                      </span>
                      <span className="font-title text-title-md text-on-surface">
                        {sec}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label={`Move ${sec} up`}
                        onClick={() =>
                          updateSettings((prev) => {
                            const arr = [...prev.dashboard.sectionOrder];
                            const tmp = arr[idx - 1];
                            arr[idx - 1] = arr[idx];
                            arr[idx] = tmp;
                            return {
                              ...prev,
                              dashboard: { ...prev.dashboard, sectionOrder: arr },
                            };
                          })
                        }
                        className="twh-btn-icon"
                      >
                        <span className="material-symbols-outlined text-base">
                          arrow_upward
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === d.sectionOrder.length - 1}
                        aria-label={`Move ${sec} down`}
                        onClick={() =>
                          updateSettings((prev) => {
                            const arr = [...prev.dashboard.sectionOrder];
                            const tmp = arr[idx + 1];
                            arr[idx + 1] = arr[idx];
                            arr[idx] = tmp;
                            return {
                              ...prev,
                              dashboard: { ...prev.dashboard, sectionOrder: arr },
                            };
                          })
                        }
                        className="twh-btn-icon"
                      >
                        <span className="material-symbols-outlined text-base">
                          arrow_downward
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </SettingGroup>
            </>
          ) : activeCategory === 'tasks' ? (
            <>
              <SettingGroup
                title="Task Defaults & Views"
                subtitle="Set default view, sorting, priority, and initial status for new tasks."
              >
                <SettingRow
                  title="Default Task View"
                  description="Preferred view when opening My Tasks."
                >
                  <CustomDropdown
                    value={t.defaultView}
                    options={[
                      { value: 'List', label: 'List' },
                      { value: 'Board', label: 'Board' },
                      { value: 'Calendar', label: 'Calendar' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, defaultView: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Task Sorting"
                  description="Initial sort order for task lists."
                >
                  <CustomDropdown
                    value={t.defaultSort}
                    options={[
                      { value: 'Priority (Urgent First)', label: 'Priority (Urgent First)' },
                      { value: 'Due Date', label: 'Due Date' },
                      { value: 'Title (A–Z)', label: 'Title (A–Z)' },
                      { value: 'Created Date', label: 'Created Date' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, defaultSort: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Priority"
                  description="Pre-selected priority for newly created tasks."
                >
                  <CustomDropdown
                    value={t.defaultPriority}
                    options={[
                      { value: 'urgent', label: 'Urgent' },
                      { value: 'high', label: 'High' },
                      { value: 'medium', label: 'Medium' },
                      { value: 'low', label: 'Low' },
                      { value: 'none', label: 'None' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, defaultPriority: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Status"
                  description="Initial status assigned to new tasks."
                >
                  <CustomDropdown
                    value={t.defaultStatus}
                    options={[
                      { value: 'todo', label: 'To Do' },
                      { value: 'in_progress', label: 'In Progress' },
                      { value: 'review', label: 'Review' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, defaultStatus: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Completion & Behaviour"
                subtitle="Control how completed, recurring, and overdue tasks behave."
              >
                <SettingRow
                  title="Automatically Hide Completed Tasks"
                  description="Hide completed tasks from active task views automatically."
                >
                  <ToggleSwitch
                    checked={t.hideCompleted}
                    label="Hide completed tasks"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, hideCompleted: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Task Completion Behaviour"
                  description="Action taken when you check off a task."
                >
                  <CustomDropdown
                    value={t.completionBehaviour}
                    options={[
                      { value: 'Mark Done & Keep Visible', label: 'Mark Done & Keep Visible' },
                      { value: 'Move to Completed Section', label: 'Move to Completed Section' },
                      { value: 'Archive After 24 Hours', label: 'Archive After 24 Hours' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, completionBehaviour: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Completed Task Display"
                  description="Visual styling when completed tasks remain visible."
                >
                  <CustomDropdown
                    value={t.completedDisplay}
                    options={[
                      { value: 'Strikethrough', label: 'Strikethrough' },
                      { value: 'Dimmed Text', label: 'Dimmed Text' },
                      { value: 'Collapsed Group', label: 'Collapsed Group' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, completedDisplay: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Recurring Task Preferences"
                  description="When the next occurrence of a recurring task is generated."
                >
                  <CustomDropdown
                    value={t.recurringPref}
                    options={[
                      { value: 'Create Next on Completion', label: 'Create Next on Completion' },
                      { value: 'Create on Fixed Schedule', label: 'Create on Fixed Schedule' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, recurringPref: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Overdue Highlighting"
                  description="Highlight missed deadlines with red semantic indicators."
                >
                  <ToggleSwitch
                    checked={t.overdueHighlight}
                    label="Overdue highlighting"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, overdueHighlight: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Estimated Duration"
                  description="Default time block assigned to new tasks."
                >
                  <CustomDropdown
                    value={String(t.defaultDurationMinutes)}
                    options={[
                      { value: '15', label: '15 min' },
                      { value: '30', label: '30 min' },
                      { value: '45', label: '45 min' },
                      { value: '60', label: '1 hour' },
                      { value: '120', label: '2 hours' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        tasks: { ...prev.tasks, defaultDurationMinutes: Number(v) },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'projects' ? (
            <SettingGroup
              title="Project Workspace & Progress"
              subtitle="Configure project layout, progress math, and archiving rules."
            >
              <SettingRow
                title="Default Project View"
                description="Preferred layout when opening Projects."
              >
                <CustomDropdown
                  value={p.defaultView}
                  options={[
                    { value: 'Grid', label: 'Cards Grid' },
                    { value: 'List', label: 'Table List' },
                    { value: 'Board', label: 'Kanban Board' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, defaultView: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Default Project Sorting"
                description="Order projects by progress, deadline, or name."
              >
                <CustomDropdown
                  value={p.defaultSort}
                  options={[
                    { value: 'Progress', label: 'Progress' },
                    { value: 'Deadline', label: 'Deadline' },
                    { value: 'Name (A–Z)', label: 'Name (A–Z)' },
                    { value: 'Priority', label: 'Priority' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, defaultSort: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Project Card Appearance"
                description="Density of project overview cards."
              >
                <CustomDropdown
                  value={p.cardAppearance}
                  options={[
                    { value: 'Detailed', label: 'Detailed' },
                    { value: 'Compact', label: 'Compact' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, cardAppearance: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Default Project Priority"
                description="Initial priority for new projects."
              >
                <CustomDropdown
                  value={p.defaultPriority}
                  options={[
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'high', label: 'High' },
                    { value: 'critical', label: 'Critical' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, defaultPriority: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Project Progress Calculation"
                description="How overall completion percentage is computed."
              >
                <CustomDropdown
                  value={p.progressCalc}
                  options={[
                    { value: 'By Completed Tasks', label: 'By Completed Tasks' },
                    { value: 'By Weighted Milestones', label: 'By Weighted Milestones' },
                    { value: 'Manual Percentage', label: 'Manual Percentage' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, progressCalc: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Project Completion Confirmation"
                description="Prompt before marking an entire project as Completed."
              >
                <ToggleSwitch
                  checked={p.completionConfirm}
                  label="Project completion confirmation"
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, completionConfirm: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Archive Behaviour"
                description="Control when completed projects move to Archived."
              >
                <CustomDropdown
                  value={p.archiveBehaviour}
                  options={[
                    { value: 'Manual Archive Only', label: 'Manual Archive Only' },
                    { value: 'Auto-archive after 30 days', label: 'Auto-archive after 30 days' },
                  ]}
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, archiveBehaviour: v },
                    }))
                  }
                />
              </SettingRow>
              <SettingRow
                title="Default Project Cover Visibility"
                description="Show banner imagery on project cards and headers."
              >
                <ToggleSwitch
                  checked={p.coverVisibility}
                  label="Cover visibility"
                  onChange={(v) =>
                    updateSettings((prev) => ({
                      ...prev,
                      projects: { ...prev.projects, coverVisibility: v },
                    }))
                  }
                />
              </SettingRow>
            </SettingGroup>
          ) : activeCategory === 'notes' ? (
            <>
              <SettingGroup
                title="Notes & Editor"
                subtitle="Configure default notes view, templates, auto-save, and export."
              >
                <SettingRow
                  title="Default Notes View"
                  description="Preferred layout in Notes Overview."
                >
                  <CustomDropdown
                    value={n.notesView}
                    options={[
                      { value: 'Grid', label: 'Grid' },
                      { value: 'List', label: 'List' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, notesView: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Note Template"
                  description="Template loaded when creating a new note."
                >
                  <CustomDropdown
                    value={n.defaultTemplate}
                    options={[
                      { value: 'Blank Note', label: 'Blank Note' },
                      { value: 'Meeting Minutes', label: 'Meeting Minutes' },
                      { value: 'Architecture Spec', label: 'Architecture Spec' },
                      { value: 'Daily Log', label: 'Daily Log' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, defaultTemplate: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Auto-save"
                  description="Automatically save note changes to SQLite WAL."
                >
                  <ToggleSwitch
                    checked={n.autoSave}
                    label="Note autosave"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, autoSave: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Auto-save Interval"
                  description="How often unsaved edits are flushed."
                >
                  <CustomDropdown
                    value={n.autoSaveInterval}
                    options={[
                      { value: '10 seconds', label: '10 seconds' },
                      { value: '30 seconds', label: '30 seconds' },
                      { value: '60 seconds', label: '60 seconds' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, autoSaveInterval: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Export Format"
                  description="Format used when exporting notes."
                >
                  <CustomDropdown
                    value={n.exportFormat}
                    options={[
                      { value: 'Markdown (.md)', label: 'Markdown (.md)' },
                      { value: 'PDF (.pdf)', label: 'PDF (.pdf)' },
                      { value: 'HTML (.html)', label: 'HTML (.html)' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, exportFormat: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Monospace Code Blocks"
                  description="Render fenced code blocks in Spline Sans Mono."
                >
                  <ToggleSwitch
                    checked={n.monospaceCode}
                    label="Monospace code blocks"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, monospaceCode: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Word Count Visibility"
                  description="Show live word and character count in the editor footer."
                >
                  <ToggleSwitch
                    checked={n.wordCountVisible}
                    label="Word count visibility"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, wordCountVisible: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="File Explorer & Attachments"
                subtitle="Configure the Windows-style File Explorer and attachment vault."
              >
                <SettingRow
                  title="Default Explorer View"
                  description="Initial layout when opening File Explorer."
                >
                  <CustomDropdown
                    value={n.explorerDefaultView}
                    options={[
                      { value: 'grid', label: 'Grid' },
                      { value: 'list', label: 'List' },
                      { value: 'details', label: 'Details' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, explorerDefaultView: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Drag & Drop Default Action"
                  description="Default behaviour when dropping files from Windows Explorer."
                >
                  <CustomDropdown
                    value={n.dragDropDefaultMode}
                    options={[
                      { value: 'link', label: 'Link from PC (No Duplicate)' },
                      { value: 'copy', label: 'Copy into Workspace' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, dragDropDefaultMode: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Default Sorting"
                  description="Order files and folders in File Explorer."
                >
                  <CustomDropdown
                    value={n.explorerSort}
                    options={[
                      { value: 'Name (A–Z)', label: 'Name (A–Z)' },
                      { value: 'Last Modified', label: 'Last Modified' },
                      { value: 'Size', label: 'Size' },
                      { value: 'Type', label: 'Type' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notes: { ...prev.notes, explorerSort: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Attachment Storage Location"
                  description="Local vault path for uploaded files and images."
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-outline bg-surface-container-low px-2.5 py-1.5 font-mono text-xs text-on-surface-variant max-w-xs truncate">
                      {n.storageLocation || storageStats?.dataRoot || 'Default AppData'}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const dir = await window.twhDesk?.pickStorageDirectory();
                        if (dir) {
                          updateSettings((prev) => ({
                            ...prev,
                            notes: { ...prev.notes, storageLocation: dir },
                          }));
                          pushToast('Attachment storage path updated');
                        }
                      }}
                      className="twh-btn twh-btn-secondary"
                    >
                      Browse
                    </button>
                  </div>
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'calendar' ? (
            <>
              {/* Live Calendar Preview */}
              <div className="rounded-xl border border-outline bg-surface-container p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-headline text-headline-md text-on-surface">
                      Live Calendar Preview
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Reflects week start ({c.firstDay}), week numbers, completed tasks &amp; milestones.
                    </p>
                  </div>
                  <span className="rounded-md border border-outline bg-surface-container-low px-2.5 py-1 font-mono text-xs text-secondary">
                    {c.clockDisplay}
                  </span>
                </div>
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2">
                  <div
                    className={`grid ${
                      c.showWeekNumbers ? 'grid-cols-8' : 'grid-cols-7'
                    } gap-1.5 text-center font-mono text-xs text-on-surface-variant`}
                  >
                    {c.showWeekNumbers && <span>WK</span>}
                    {(c.firstDay === 'Sunday'
                      ? ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
                      : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
                    ).map((h) => (
                      <span key={h}>{h}</span>
                    ))}
                  </div>
                  <div
                    className={`grid ${
                      c.showWeekNumbers ? 'grid-cols-8' : 'grid-cols-7'
                    } gap-1.5 text-center`}
                  >
                    {c.showWeekNumbers && (
                      <div className="rounded bg-surface-container py-2 font-mono text-xs text-secondary">
                        W51
                      </div>
                    )}
                    {(c.firstDay === 'Sunday'
                      ? ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
                      : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
                    ).map((h, i) => {
                      const num = 14 + i;
                      const isWork = c.workingDays.some(
                        (wd) => wd.toUpperCase() === h
                      );
                      return (
                        <div
                          key={h}
                          className={`rounded border p-2 text-left flex flex-col gap-1 ${
                            num === 15
                              ? 'border-primary bg-primary/15'
                              : isWork
                              ? 'border-outline-variant bg-surface-container'
                              : 'border-outline-variant/40 bg-surface/50'
                          }`}
                        >
                          <span
                            className={`font-mono text-xs ${
                              num === 15 ? 'text-tertiary font-bold' : 'text-on-surface'
                            }`}
                          >
                            {num}
                          </span>
                          {num === 15 && (
                            <span className="rounded bg-primary/25 px-1 font-label text-[10px] text-secondary truncate">
                              Sync
                            </span>
                          )}
                          {num === 15 && c.showCompleted && (
                            <span className="rounded bg-success/20 px-1 font-label text-[10px] text-success line-through truncate">
                              Audit
                            </span>
                          )}
                          {num === 18 && c.showMilestones && (
                            <span className="rounded bg-warning/20 px-1 font-label text-[10px] text-warning truncate">
                              PRJ-01
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <SettingGroup
                title="Calendar Schedule & Display"
                subtitle="Customize default view, working schedule, colour coding, and clock."
              >
                <SettingRow
                  title="Default Calendar View"
                  description="Initial view when opening Calendar."
                >
                  <CustomDropdown
                    value={c.defaultView}
                    options={[
                      { value: 'month', label: 'Month' },
                      { value: 'week', label: 'Week' },
                      { value: 'day', label: 'Day' },
                      { value: 'agenda', label: 'Agenda' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, defaultView: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="First Day of Week"
                  description="Starting column in Month and Week views."
                >
                  <CustomDropdown
                    value={c.firstDay}
                    options={[
                      { value: 'Monday', label: 'Monday' },
                      { value: 'Sunday', label: 'Sunday' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, firstDay: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Working Days"
                  description="Highlight active workdays across the calendar."
                >
                  <div className="flex flex-wrap gap-1.5">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(
                      (day) => {
                        const on = c.workingDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() =>
                              updateSettings((prev) => {
                                const curr = prev.calendar.workingDays;
                                const next = curr.includes(day)
                                  ? curr.length > 1
                                    ? curr.filter((x) => x !== day)
                                    : curr
                                  : [...curr, day];
                                return {
                                  ...prev,
                                  calendar: { ...prev.calendar, workingDays: next },
                                };
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 font-label text-label-sm transition-colors ${
                              on
                                ? 'border-primary bg-primary text-on-primary'
                                : 'border-outline bg-surface-container-low text-on-surface-variant'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      }
                    )}
                  </div>
                </SettingRow>
                <SettingRow
                  title="Working Hours"
                  description="Daily schedule range for Week and Day timelines."
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={c.workStart}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          calendar: { ...prev.calendar, workStart: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-outline bg-surface-container-low px-2.5 py-1.5 font-mono text-xs text-on-surface"
                    />
                    <span className="text-on-surface-variant">to</span>
                    <input
                      type="time"
                      value={c.workEnd}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          calendar: { ...prev.calendar, workEnd: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-outline bg-surface-container-low px-2.5 py-1.5 font-mono text-xs text-on-surface"
                    />
                  </div>
                </SettingRow>
                <SettingRow
                  title="Completed Task Visibility"
                  description="Show completed tasks inside calendar cells."
                >
                  <ToggleSwitch
                    checked={c.showCompleted}
                    label="Show completed tasks"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, showCompleted: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Project Milestone Visibility"
                  description="Display project target dates as milestone badges."
                >
                  <ToggleSwitch
                    checked={c.showMilestones}
                    label="Show project milestones"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, showMilestones: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Calendar Week Number"
                  description="Show ISO week numbers alongside rows."
                >
                  <ToggleSwitch
                    checked={c.showWeekNumbers}
                    label="Show week numbers"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, showWeekNumbers: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Clock Display Preferences"
                  description="Choose how the live command clock renders."
                >
                  <CustomDropdown
                    value={c.clockDisplay}
                    options={[
                      { value: '3D Analog + Digital', label: '3D Analog + Digital' },
                      { value: 'Digital Only', label: 'Digital Only' },
                      { value: 'Compact Header', label: 'Compact Header' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        calendar: { ...prev.calendar, clockDisplay: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'notifications' ? (
            <>
              <SettingGroup
                title="Notification Controls"
                subtitle="Manage Windows desktop alerts, reminder triggers, and quiet hours."
              >
                <SettingRow
                  title="Enable Notifications"
                  description="Master toggle for all TWH Desk alerts and reminders."
                >
                  <ToggleSwitch
                    checked={notif.enabled}
                    label="Enable notifications"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, enabled: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Task Deadline Reminders"
                  description="Alert before scheduled task deadlines."
                >
                  <ToggleSwitch
                    checked={notif.taskDeadlines}
                    disabled={!notif.enabled}
                    label="Task deadline reminders"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, taskDeadlines: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Upcoming Event Reminders"
                  description="Notify before calendar meetings and events."
                >
                  <ToggleSwitch
                    checked={notif.upcomingEvents}
                    disabled={!notif.enabled}
                    label="Upcoming event reminders"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, upcomingEvents: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Milestone Notifications"
                  description="Celebrate completed milestones and project phases."
                >
                  <ToggleSwitch
                    checked={notif.milestones}
                    disabled={!notif.enabled}
                    label="Milestone notifications"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, milestones: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Reminder Timing"
                  description="Default lead time before an event or deadline."
                >
                  <CustomDropdown
                    value={String(notif.reminderMinutesBefore)}
                    options={[
                      { value: '5', label: '5 min before' },
                      { value: '15', label: '15 min before' },
                      { value: '30', label: '30 min before' },
                      { value: '60', label: '1 hour before' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: {
                          ...prev.notifications,
                          reminderMinutesBefore: Number(v),
                        },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Notification Sound"
                  description="Audio chime played on desktop alerts."
                >
                  <CustomDropdown
                    value={notif.sound}
                    options={[
                      { value: 'Subtle Pulse', label: 'Subtle Pulse' },
                      { value: 'Chime', label: 'Chime' },
                      { value: 'Silent', label: 'Silent' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, sound: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Quiet Hours"
                  description={`Suppress alerts between ${notif.quietStart} and ${notif.quietEnd}.`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={notif.quietStart}
                      disabled={!notif.enabled || !notif.quietHours}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          notifications: {
                            ...prev.notifications,
                            quietStart: e.target.value,
                          },
                        }))
                      }
                      className="rounded-lg border border-outline bg-surface-container-low px-2 py-1 font-mono text-xs text-on-surface disabled:opacity-45"
                    />
                    <span className="text-on-surface-variant">–</span>
                    <input
                      type="time"
                      value={notif.quietEnd}
                      disabled={!notif.enabled || !notif.quietHours}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          notifications: {
                            ...prev.notifications,
                            quietEnd: e.target.value,
                          },
                        }))
                      }
                      className="rounded-lg border border-outline bg-surface-container-low px-2 py-1 font-mono text-xs text-on-surface disabled:opacity-45"
                    />
                    <ToggleSwitch
                      checked={notif.quietHours}
                      disabled={!notif.enabled}
                      label="Quiet hours"
                      onChange={(v) =>
                        updateSettings((prev) => ({
                          ...prev,
                          notifications: { ...prev.notifications, quietHours: v },
                        }))
                      }
                    />
                  </div>
                </SettingRow>
                <SettingRow
                  title="Desktop Notification Preferences"
                  description="Delivery channel for Windows 11 alerts."
                >
                  <CustomDropdown
                    value={notif.desktopStyle}
                    options={[
                      { value: 'Windows Native Toast', label: 'Windows Native Toast' },
                      { value: 'In-App Banner Only', label: 'In-App Banner Only' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        notifications: { ...prev.notifications, desktopStyle: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Test Notification"
                  description="Send a live notification to verify sound and visibility."
                >
                  <button
                    type="button"
                    disabled={!notif.enabled}
                    onClick={async () => {
                      const res = await window.twhDesk?.sendTestNotification();
                      if (res?.delivered) {
                        playNotificationSound(notif.sound);
                        window.dispatchEvent(
                          new CustomEvent('twh:preview-notification', {
                            detail: {
                              title: 'TWH Desk',
                              body: pr.hideSensitive
                                ? 'You have an active reminder in TWH Desk.'
                                : `Live alert preview (${notif.sound}) — Notifications active.`,
                              kind: 'System',
                            },
                          })
                        );
                        updateSettings((prev) => ({
                          ...prev,
                          notifications: {
                            ...prev.notifications,
                            history: [
                              {
                                id: `n-${Date.now()}`,
                                title: 'Test Notification — TWH Desk Alerts Active',
                                time: new Date().toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                }),
                                kind: 'System',
                              },
                              ...prev.notifications.history.slice(0, 14),
                            ],
                          },
                        }));
                        pushToast(
                          res.reason || `Test notification delivered (${notif.desktopStyle})`
                        );
                      } else {
                        pushToast(
                          res?.reason || 'Notification suppressed.',
                          'info'
                        );
                      }
                    }}
                    className="twh-btn twh-btn-primary"
                  >
                    <span className="material-symbols-outlined text-base">
                      notifications_active
                    </span>
                    <span>Test Notification</span>
                  </button>
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Scheduled Item Reminders"
                subtitle="Custom notification timings configured on Tasks, Subtasks, Projects, and Notes."
              >
                {scheduledReminders.length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No custom item reminders yet. Open any Task, Subtask, Project, or Note to schedule timed or daily alerts.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {scheduledReminders.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="rounded bg-primary/20 px-2 py-0.5 font-mono text-[11px] uppercase text-secondary">
                              {r.targetType}
                            </span>
                            <span className="font-title text-title-sm text-on-surface truncate">
                              {r.title}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                                r.isCompleted
                                  ? 'border-success/40 bg-success/10 text-success'
                                  : r.isEnabled
                                  ? 'border-secondary/40 bg-secondary/10 text-secondary'
                                  : 'border-outline-variant text-on-surface-variant'
                              }`}
                            >
                              {r.isCompleted ? 'Completed' : r.isEnabled ? 'Active' : 'Paused'}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-xs text-on-surface-variant">
                            {formatReminderSummary(r)}
                            {r.note ? ` · "${r.note}"` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await window.twhDesk?.updateReminder(r.id, {
                                isEnabled: !r.isEnabled,
                                ...(r.isCompleted && !r.isEnabled
                                  ? { isCompleted: false, resetCounter: true }
                                  : {}),
                              });
                              emitDataChanged();
                            }}
                            title={r.isEnabled && !r.isCompleted ? 'Pause' : 'Activate'}
                            className="twh-btn-icon h-8 w-8"
                          >
                            <span className="material-symbols-outlined text-base">
                              {r.isEnabled && !r.isCompleted
                                ? 'notifications_active'
                                : 'notifications_off'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingReminder(r)}
                            title="Edit Timing"
                            className="twh-btn-icon h-8 w-8"
                          >
                            <span className="material-symbols-outlined text-base">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await window.twhDesk?.deleteReminder(r.id);
                              emitDataChanged();
                              pushToast('Reminder deleted');
                            }}
                            title="Delete"
                            className="twh-btn-icon h-8 w-8 hover:text-error"
                          >
                            <span className="material-symbols-outlined text-base">delete</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SettingGroup>

              <SettingGroup
                title="Notification History"
                subtitle="Recent alerts delivered on this device."
              >
                {notif.history.length > 0 ? (
                  <>
                    {notif.history.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="rounded bg-primary/20 px-2 py-0.5 font-mono text-xs text-secondary">
                            {h.kind}
                          </span>
                          <span className="font-body text-body-sm text-on-surface">
                            {h.title}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-on-surface-variant">
                          {h.time}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings((prev) => ({
                            ...prev,
                            notifications: { ...prev.notifications, history: [] },
                          }));
                          pushToast('Notification history cleared');
                        }}
                        className="twh-btn twh-btn-ghost"
                      >
                        Clear History
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Notification history is empty.
                  </p>
                )}
              </SettingGroup>
            </>
          ) : activeCategory === 'storage' ? (
            <>
              <SettingGroup
                title="Storage Usage & Database Vault"
                subtitle="Local SQLite database, encrypted attachments, and storage footprint."
              >
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-title text-title-md text-on-surface">
                      Total Local Usage: {formatBytes(totalUsageBytes)}
                    </span>
                    <span className="font-mono text-xs text-tertiary">
                      SQLite ({storageStats?.journalMode.toUpperCase() ?? 'WAL'}) · v
                      {storageStats?.schemaVersion ?? 1} ·{' '}
                      {storageStats?.integrityOk ? 'Integrity OK' : 'Check Needed'}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-surface-container-high overflow-hidden flex">
                    <div style={{ width: `${dbPct}%` }} className="bg-primary" />
                    <div style={{ width: `${attPct}%` }} className="bg-tertiary" />
                    <div style={{ width: `${bakPct}%` }} className="bg-secondary" />
                    <div style={{ width: `${cachePct}%` }} className="bg-warning" />
                  </div>
                  <div className="flex flex-wrap gap-4 font-mono text-xs text-on-surface-variant">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-primary" />
                      SQLite DB: {formatBytes(storageStats?.databaseBytes ?? 0)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-tertiary" />
                      Attachments: {formatBytes(storageStats?.attachmentsBytes ?? 0)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-secondary" />
                      Backups ({storageStats?.backupsCount ?? 0}):{' '}
                      {formatBytes(storageStats?.backupsBytes ?? 0)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-warning" />
                      Cache: {formatBytes(storageStats?.cacheBytes ?? 0)}
                    </span>
                  </div>
                </div>

                <SettingRow
                  title="Application Data Location"
                  description="Local Windows AppData folder storing the SQLite vault."
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-on-surface-variant max-w-xs truncate">
                      {storageStats?.dataRoot ?? 'Loading...'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void window.twhDesk?.openDataFolder()}
                      className="twh-btn twh-btn-secondary"
                    >
                      Open Folder
                    </button>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Verify Database Integrity"
                  description="Run SQLite PRAGMA integrity_check on your workspace vault."
                >
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.twhDesk?.verifyDatabaseIntegrity();
                      if (res) {
                        pushToast(res.message, res.ok ? 'success' : 'error');
                        void loadStorageData();
                      }
                    }}
                    className="twh-btn twh-btn-secondary"
                  >
                    Verify Integrity
                  </button>
                </SettingRow>

                <SettingRow
                  title="Clear Cache"
                  description="Remove temporary preview and browser session caches."
                >
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.twhDesk?.clearAppCache();
                      if (res?.ok) {
                        updateSettings((prev) => ({
                          ...prev,
                          storage: {
                            ...prev.storage,
                            cacheClearedAt: new Date().toISOString(),
                          },
                        }));
                        pushToast(
                          `Cache cleared (${formatBytes(res.freedBytes)} freed)`
                        );
                        void loadStorageData();
                      }
                    }}
                    className="twh-btn twh-btn-secondary"
                  >
                    Clear Cache
                  </button>
                </SettingRow>

                <SettingRow
                  title="Manage Attachments"
                  description="Inspect attachment file count, disk usage, and storage location."
                >
                  <button
                    type="button"
                    onClick={() => openInfoKind('attachments')}
                    className="twh-btn twh-btn-secondary"
                  >
                    Manage Attachments
                  </button>
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Backups, Export & Import"
                subtitle="Create SQLite snapshots, restore backups, or export portable workspace data."
              >
                <SettingRow
                  title="Create Manual Backup"
                  description="Snapshot your SQLite database into the Backups folder right now."
                >
                  <button
                    type="button"
                    onClick={async () => {
                      const dest = await window.twhDesk?.createDatabaseBackup();
                      if (dest) {
                        pushToast('SQLite backup created successfully');
                        void loadStorageData();
                      }
                    }}
                    className="twh-btn twh-btn-primary"
                  >
                    Create Backup Now
                  </button>
                </SettingRow>

                <SettingRow
                  title="Automatic Backup"
                  description="Schedule local SQLite backups automatically."
                >
                  <ToggleSwitch
                    checked={settings.storage.autoBackup}
                    label="Automatic backup"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        storage: { ...prev.storage, autoBackup: v },
                      }))
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Backup Frequency"
                  description="How often automatic snapshots run."
                >
                  <CustomDropdown
                    value={settings.storage.backupFreq}
                    options={[
                      { value: 'Daily', label: 'Daily' },
                      { value: 'Weekly', label: 'Weekly' },
                      { value: 'On Application Exit', label: 'On Application Exit' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        storage: { ...prev.storage, backupFreq: v },
                      }))
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Export / Import Application Data"
                  description="Export a portable JSON archive or import tasks and notes from disk."
                >
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const saved = await window.twhDesk?.exportWorkspaceJson();
                        if (saved) pushToast('Exported workspace archive (JSON)');
                      }}
                      className="twh-btn twh-btn-secondary"
                    >
                      Export Data
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await window.twhDesk?.importWorkspaceJson();
                        if (res) {
                          pushToast(res.message, res.ok ? 'success' : 'error');
                          if (res.ok) {
                            emitDataChanged();
                            void loadStorageData();
                          }
                        }
                      }}
                      className="twh-btn twh-btn-secondary"
                    >
                      Import Data
                    </button>
                  </div>
                </SettingRow>

                <SettingRow
                  title="Clear All Data"
                  description="Permanently delete all tasks, projects, notes, files, and calendar events across TWH Desk."
                >
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: 'Clear All Workspace Data',
                        message:
                          'This will permanently delete all tasks, projects, notes, explorer links, and calendar events from your local SQLite database. Settings and backups remain intact. Continue?',
                        onConfirm: async () => {
                          const res = await window.twhDesk?.clearAllWorkspaceData();
                          if (res?.ok) {
                            updateSettings((prev) => ({
                              ...prev,
                              notifications: {
                                ...prev.notifications,
                                history: [],
                              },
                            }));
                            emitDataChanged();
                            pushToast(res.message, 'info');
                            void loadStorageData();
                          }
                        },
                      })
                    }
                    className="twh-btn twh-btn-danger"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      delete_forever
                    </span>
                    <span>Clear All Data</span>
                  </button>
                </SettingRow>

                {backups.length > 0 && (
                  <div className="flex flex-col gap-2 pt-2">
                    {backups.map((b) => (
                      <div
                        key={b.filePath}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3"
                      >
                        <div>
                          <div className="font-mono text-body-sm text-on-surface">
                            {b.name}
                          </div>
                          <div className="font-label text-label-sm text-on-surface-variant">
                            {new Date(b.createdAt).toLocaleString()} ·{' '}
                            {formatBytes(b.sizeBytes)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Restore SQLite Backup',
                              message: `Restoring "${b.name}" will replace your current tasks, projects, notes, and settings. Continue?`,
                              onConfirm: async () => {
                                const res =
                                  await window.twhDesk?.restoreDatabaseBackup(
                                    b.filePath
                                  );
                                if (res) {
                                  pushToast(
                                    res.message,
                                    res.ok ? 'success' : 'error'
                                  );
                                  if (res.ok) {
                                    const refreshed = await window.twhDesk
                                      ?.getSettings()
                                      .catch(() => null);
                                    if (refreshed) replaceSettings(refreshed);
                                    emitDataChanged();
                                  }
                                  void loadStorageData();
                                }
                              },
                            })
                          }
                          className="twh-btn twh-btn-secondary"
                        >
                          Restore Backup
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </SettingGroup>
            </>
          ) : activeCategory === 'privacy' ? (
            <>
              <SettingGroup
                title="Application Lock & PIN"
                subtitle="Protect your local workspace with a PIN. Lock stays disabled until a PIN is configured."
              >
                <div
                  className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                    pr.pinConfigured
                      ? 'border-success/40 bg-success/10'
                      : 'border-warning/40 bg-warning/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`material-symbols-outlined text-lg ${
                        pr.pinConfigured ? 'text-success' : 'text-warning'
                      }`}
                    >
                      {pr.pinConfigured ? 'verified_user' : 'lock_open'}
                    </span>
                    <span className="font-body text-body-sm text-on-surface">
                      {pr.pinConfigured
                        ? 'PIN configured locally in SQLite vault (scrypt).'
                        : 'PIN is not configured yet. Configure a PIN to enable Application Lock.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {pr.pinConfigured && (
                      <button
                        type="button"
                        onClick={async () => {
                          await window.twhDesk?.clearAppPin();
                          updateSettings((prev) => ({
                            ...prev,
                            privacy: {
                              ...prev.privacy,
                              pinConfigured: false,
                              appLockEnabled: false,
                            },
                          }));
                          pushToast('Application PIN removed');
                        }}
                        className="twh-btn twh-btn-ghost text-error"
                      >
                        Remove PIN
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPinInput('');
                        setPinConfirm('');
                        setPinError('');
                        setPinModalOpen(true);
                      }}
                      className="twh-btn twh-btn-primary"
                    >
                      {pr.pinConfigured ? 'Change PIN' : 'Configure PIN'}
                    </button>
                  </div>
                </div>

                <SettingRow
                  title="Application Lock"
                  description="Require PIN when opening TWH Desk."
                >
                  <ToggleSwitch
                    checked={pr.appLockEnabled}
                    disabled={!pr.pinConfigured}
                    label="Application Lock"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        privacy: { ...prev.privacy, appLockEnabled: v },
                      }))
                    }
                  />
                </SettingRow>

                <SettingRow
                  title="Auto-lock After Inactivity"
                  description="Lock workspace automatically after idle time."
                >
                  <CustomDropdown
                    value={pr.autoLock}
                    options={[
                      { value: 'Never', label: 'Never' },
                      { value: '5 minutes', label: '5 minutes' },
                      { value: '15 minutes', label: '15 minutes' },
                      { value: '30 minutes', label: '30 minutes' },
                    ]}
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        privacy: { ...prev.privacy, autoLock: v },
                      }))
                    }
                  />
                </SettingRow>
              </SettingGroup>

              <SettingGroup
                title="Privacy Preferences"
                subtitle="Control sensitive content masking and local activity logs."
              >
                <SettingRow
                  title="Offline-First Local Mode"
                  description="Keep all tasks, projects, notes, and files 100% on your local machine."
                >
                  <ToggleSwitch
                    checked={pr.localOnlyMode}
                    label="Offline-first local mode"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        privacy: { ...prev.privacy, localOnlyMode: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Hide Sensitive Information"
                  description="Mask note snippets and task titles in Windows notifications and previews."
                >
                  <ToggleSwitch
                    checked={pr.hideSensitive}
                    label="Hide sensitive information"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        privacy: { ...prev.privacy, hideSensitive: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Local Telemetry"
                  description="TWH Desk is offline-first and sends zero analytics by default."
                >
                  <ToggleSwitch
                    checked={pr.localTelemetry}
                    label="Local telemetry"
                    onChange={(v) =>
                      updateSettings((prev) => ({
                        ...prev,
                        privacy: { ...prev.privacy, localTelemetry: v },
                      }))
                    }
                  />
                </SettingRow>
                <SettingRow
                  title="Clear Recent Activity"
                  description={`Clear ${pr.recentActivityCount} recent search & command history entries.`}
                >
                  <button
                    type="button"
                    disabled={pr.recentActivityCount === 0}
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: 'Clear Recent Activity',
                        message:
                          'This will remove all recent search and navigation history records.',
                        onConfirm: () => {
                          updateSettings((prev) => ({
                            ...prev,
                            privacy: { ...prev.privacy, recentActivityCount: 0 },
                          }));
                          pushToast('Recent activity cleared');
                        },
                      })
                    }
                    className="twh-btn twh-btn-danger"
                  >
                    Clear Recent Activity
                  </button>
                </SettingRow>
              </SettingGroup>
            </>
          ) : activeCategory === 'integrations' ? (
            <>
              <SettingGroup
                title="Available & Local Integrations"
                subtitle="Connect local services and inspect native Windows host status."
              >
                {settings.integrations.services
                  .filter((s) => s.available)
                  .map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3.5"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-title-md text-on-surface">
                            {s.name}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-xs ${
                              s.connected
                                ? 'bg-success/15 text-success'
                                : 'bg-surface-container-high text-on-surface-variant'
                            }`}
                          >
                            {s.status}
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {s.desc}
                          {s.connected && s.sync ? ` · Sync: ${s.sync}` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings((prev) => {
                            const nextServices = prev.integrations.services.map(
                              (svc) => {
                                if (svc.id !== s.id) return svc;
                                const nextConn = !svc.connected;
                                return {
                                  ...svc,
                                  connected: nextConn,
                                  status: nextConn ? 'Connected' : 'Not Connected',
                                  sync: nextConn ? 'Just now' : undefined,
                                };
                              }
                            );
                            return {
                              ...prev,
                              integrations: {
                                ...prev.integrations,
                                windowsExplorerShell:
                                  s.id === 'win-explorer'
                                    ? !s.connected
                                    : prev.integrations.windowsExplorerShell,
                                youtubeWidgetsEnabled:
                                  s.id === 'youtube'
                                    ? !s.connected
                                    : prev.integrations.youtubeWidgetsEnabled,
                                services: nextServices,
                              },
                            };
                          });
                          pushToast(
                            s.connected
                              ? `Disconnected ${s.name}`
                              : `Connected ${s.name}`
                          );
                        }}
                        className={`twh-btn ${
                          s.connected ? 'twh-btn-danger' : 'twh-btn-primary'
                        }`}
                      >
                        {s.connected ? 'Disconnect' : 'Connect'}
                      </button>
                    </div>
                  ))}
              </SettingGroup>

              <SettingGroup
                title="Planned Integrations"
                subtitle="Upcoming cloud connectors in development."
              >
                {settings.integrations.services
                  .filter((s) => !s.available)
                  .map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-low/50 px-4 py-3.5"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-title text-title-md text-on-surface">
                            {s.name}
                          </span>
                          <span className="rounded border border-outline bg-surface-container px-2 py-0.5 font-mono text-xs text-secondary">
                            Coming Soon
                          </span>
                        </div>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {s.desc}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled
                        className="twh-btn twh-btn-secondary"
                      >
                        Coming Soon
                      </button>
                    </div>
                  ))}
              </SettingGroup>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-outline-variant bg-surface-container p-5 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/35">
                    <span className="material-symbols-outlined text-3xl">
                      shield
                    </span>
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      {appInfo?.name ?? 'TWH Desk'} — Command Center
                    </h2>
                    <p className="font-mono text-xs text-secondary mt-0.5">
                      Version {appInfo?.version ?? '1.1.0'} · Electron{' '}
                      {appInfo?.electronVersion ?? '—'} ·{' '}
                      {appInfo?.platform ?? 'win32'} {appInfo?.arch ?? 'x64'}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      Offline-first productivity workspace for Projects, Tasks, Notes, File Explorer, Calendar &amp; Desktop Widgets.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.twhDesk?.checkForUpdates();
                      if (!res) {
                        pushToast(
                          `TWH Desk v${appInfo?.version ?? '1.1.0'} is active`,
                          'info'
                        );
                        return;
                      }
                      if (res.hasUpdate && res.latestVersion) {
                        setInfoModal({
                          open: true,
                          title: `Update Available — v${res.latestVersion}`,
                          lines: [
                            `Installed Version: v${res.currentVersion}`,
                            `Latest Official Release: v${res.latestVersion}`,
                            'Download the new setup .exe and click "Install Update (.exe)" below — TWH Desk automatically creates a safety SQLite backup before updating so zero data is lost.',
                            ...(res.notes ? [`Release Notes: ${res.notes.slice(0, 260)}`] : []),
                          ],
                        });
                      } else if (res.error) {
                        pushToast(
                          `v${res.currentVersion} (${res.error})`,
                          'info'
                        );
                      } else {
                        pushToast(
                          `TWH Desk v${res.currentVersion} is up to date`
                        );
                      }
                    }}
                    className="twh-btn twh-btn-primary"
                  >
                    <span className="material-symbols-outlined text-base">
                      system_update_alt
                    </span>
                    <span>Check for Updates</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.twhDesk?.installUpdateFromFile();
                      if (res) {
                        pushToast(res.message, res.ok ? 'success' : 'info');
                      }
                    }}
                    className="twh-btn twh-btn-secondary"
                  >
                    <span>Install Update (.exe)</span>
                  </button>
                </div>
              </div>

              <SettingGroup
                title="Resources & Application Control"
                subtitle="Release notes, runtime details, safe updates, and uninstallation."
              >
                <SettingRow
                  title="Release Notes"
                  description={`View changes in v${appInfo?.version ?? '1.1.0'}.`}
                >
                  <button
                    type="button"
                    onClick={() => openInfoKind('release')}
                    className="twh-btn twh-btn-secondary"
                  >
                    View Release Notes
                  </button>
                </SettingRow>
                <SettingRow
                  title="Architecture & Runtime"
                  description="Inspect Electron, Chromium, Node, and SQLite details."
                >
                  <button
                    type="button"
                    onClick={() => openInfoKind('github')}
                    className="twh-btn twh-btn-secondary"
                  >
                    Open Runtime Info
                  </button>
                </SettingRow>
                <SettingRow
                  title="Open-source Licenses"
                  description="MIT, SQLite, Tailwind CSS, and Material Symbols."
                >
                  <button
                    type="button"
                    onClick={() => openInfoKind('licenses')}
                    className="twh-btn twh-btn-secondary"
                  >
                    View Licenses
                  </button>
                </SettingRow>
                <SettingRow
                  title="Diagnostics & Roadmap"
                  description="Inspect system diagnostics or view upcoming phases."
                >
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openInfoKind('bug')}
                      className="twh-btn twh-btn-secondary"
                    >
                      Diagnostics
                    </button>
                    <button
                      type="button"
                      onClick={() => openInfoKind('feature')}
                      className="twh-btn twh-btn-secondary"
                    >
                      Roadmap
                    </button>
                  </div>
                </SettingRow>
                <SettingRow
                  title="Uninstall TWH Desk"
                  description="Launch the Windows uninstaller. Your SQLite database and backups remain preserved unless deleted manually."
                >
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: 'Uninstall TWH Desk',
                        message:
                          'Launch the Windows Uninstaller for TWH Desk? Your local workspace SQLite vault will be kept safe unless you remove it manually.',
                        onConfirm: async () => {
                          const res = await window.twhDesk?.uninstallApp();
                          if (res && !res.ok) {
                            pushToast(res.message, 'info');
                          }
                        },
                      })
                    }
                    className="twh-btn twh-btn-danger"
                  >
                    <span className="material-symbols-outlined text-base">
                      delete_outline
                    </span>
                    <span>Uninstall App</span>
                  </button>
                </SettingRow>
              </SettingGroup>
            </>
          )}
        </section>
      </div>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async () => {
          setConfirmState((s) => ({ ...s, open: false }));
          await confirmState.onConfirm();
        }}
      />

      {/* PIN Configuration Modal */}
      {pinModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 overflow-y-auto flex bg-surface/80 backdrop-blur-sm p-3 sm:p-4">
            <form
              onSubmit={handlePinSubmit}
              className="animate-modal-enter m-auto w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4"
            >
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h3 className="font-headline text-headline-md text-on-surface">
                Configure Application PIN
              </h3>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="twh-btn-icon"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Set a 4 to 8 digit PIN to lock TWH Desk locally.
            </p>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                New PIN (4–8 digits)
              </label>
              <input
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={8}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                Confirm PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                minLength={4}
                maxLength={8}
                required
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value)}
                placeholder="••••"
                className="rounded-lg border border-outline bg-surface-container-low px-3 py-2 font-mono text-body-md text-on-surface"
              />
            </div>
            {pinError && (
              <p className="font-body text-body-sm text-error">{pinError}</p>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="twh-btn twh-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="twh-btn twh-btn-primary">
                Enable App Lock
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Info Modal */}
      {infoModal.open &&
        createPortal(
          <div className="fixed inset-0 z-50 overflow-y-auto flex bg-surface/80 backdrop-blur-sm p-3 sm:p-4">
            <div className="animate-modal-enter m-auto w-full max-w-lg max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border border-outline bg-surface-container p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h3 className="font-headline text-headline-md text-on-surface">
                {infoModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal((m) => ({ ...m, open: false }))}
                className="twh-btn-icon"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
            <div className="flex flex-col gap-2 font-body text-body-sm text-on-surface-variant">
              {infoModal.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
            <div className="flex items-center justify-end border-t border-outline-variant pt-3">
              <button
                type="button"
                onClick={() => setInfoModal((m) => ({ ...m, open: false }))}
                className="twh-btn twh-btn-primary"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {editingReminder && (
        <ReminderModal
          open={true}
          targetType={editingReminder.targetType}
          targetId={editingReminder.targetId}
          parentId={editingReminder.parentId}
          targetTitle={editingReminder.title}
          editingReminder={editingReminder}
          onClose={() => setEditingReminder(null)}
        />
      )}
    </div>
  );
}
