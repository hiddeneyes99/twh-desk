import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  WidgetInstanceRecord,
  WidgetLayoutPreset,
  WidgetStyleConfig,
  WidgetStylePreset,
  WidgetType,
  WidgetZMode,
} from '../../../shared/widgets';
import type { AppRouteTarget } from '../../../shared/workspace';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../common/AsyncState';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CustomDropdown, type DropdownOption } from '../common/CustomDropdown';

interface WidgetsPageProps {
  searchQuery?: string;
  routeTarget?: AppRouteTarget | null;
  onConsumeTarget?: () => void;
  onNavigateTarget?: (target: AppRouteTarget) => void;
}

type WidgetCategory = 'all' | 'clocks' | 'productivity' | 'system';

interface WidgetCatalogItem {
  type: WidgetType;
  title: string;
  icon: string;
  category: Exclude<WidgetCategory, 'all'>;
  sizeLabel: string;
  description: string;
}

const WIDGET_CATALOG: readonly WidgetCatalogItem[] = [
  {
    type: 'analog_clock_3d',
    title: '3D Analog Clock',
    icon: 'schedule',
    category: 'clocks',
    sizeLabel: '240 × 270',
    description: 'Metallic bezel analog timepiece with live sweep second hand.',
  },
  {
    type: 'digital_clock',
    title: 'Digital Clock',
    icon: 'alarm',
    category: 'clocks',
    sizeLabel: '280 × 150',
    description: 'Tabular-numeral digital readout with 12h/24h switch and date.',
  },
  {
    type: 'flip_clock',
    title: 'Flip Clock',
    icon: 'hourglass_top',
    category: 'clocks',
    sizeLabel: '310 × 165',
    description: 'Split-flap styled desktop clock tiles with crisp typography.',
  },
  {
    type: 'mini_calendar',
    title: 'Mini Calendar',
    icon: 'calendar_month',
    category: 'clocks',
    sizeLabel: '290 × 310',
    description: 'Compact monthly grid highlighting task deadlines and events.',
  },
  {
    type: 'todays_tasks',
    title: "Today's Tasks",
    icon: 'task_alt',
    category: 'productivity',
    sizeLabel: '330 × 350',
    description: 'Interactive My Day task queue with live completion and quick add.',
  },
  {
    type: 'upcoming_events',
    title: 'Upcoming Events',
    icon: 'event',
    category: 'productivity',
    sizeLabel: '320 × 300',
    description: 'Chronological feed of events, scheduled tasks, and milestones.',
  },
  {
    type: 'focus_timer',
    title: 'Focus Timer',
    icon: 'timer',
    category: 'productivity',
    sizeLabel: '270 × 290',
    description: 'Pomodoro focus ring synchronized with Focus Mode and time logs.',
  },
  {
    type: 'quick_notes',
    title: 'Quick Notes',
    icon: 'sticky_note_2',
    category: 'productivity',
    sizeLabel: '320 × 290',
    description: 'Instant desktop scratchpad synced directly with your Notes DB.',
  },
  {
    type: 'project_progress',
    title: 'Project Progress',
    icon: 'folder_open',
    category: 'productivity',
    sizeLabel: '320 × 250',
    description: 'Live progress bars with task and milestone completion counts.',
  },
  {
    type: 'daily_productivity',
    title: 'Daily Productivity',
    icon: 'insights',
    category: 'productivity',
    sizeLabel: '290 × 250',
    description: 'Completion ring, focus minutes logged, and daily goal tracker.',
  },
  {
    type: 'system_monitor',
    title: 'System Monitor',
    icon: 'memory',
    category: 'system',
    sizeLabel: '300 × 230',
    description: 'Live host CPU load, memory usage, and Windows uptime metrics.',
  },
  {
    type: 'network_monitor',
    title: 'Network Monitor',
    icon: 'lan',
    category: 'system',
    sizeLabel: '300 × 220',
    description: 'Real-time download/upload throughput and cumulative totals.',
  },
];

const Z_MODE_OPTIONS: readonly DropdownOption<WidgetZMode>[] = [
  { value: 'always_on_top', label: 'Always on Top', icon: 'push_pin' },
  { value: 'desktop', label: 'Desktop Level', icon: 'layers' },
  { value: 'normal', label: 'Normal', icon: 'crop_square' },
];

type ManagerTab = 'active' | 'gallery' | 'styles' | 'layouts';

export function WidgetsPage({
  searchQuery = '',
  routeTarget,
  onConsumeTarget,
  onNavigateTarget,
}: WidgetsPageProps) {
  const [activeTab, setActiveTab] = useState<ManagerTab>('active');
  const [category, setCategory] = useState<WidgetCategory>('all');
  const [instances, setInstances] = useState<WidgetInstanceRecord[]>([]);
  const [stylePresets, setStylePresets] = useState<WidgetStylePreset[]>([]);
  const [layoutPresets, setLayoutPresets] = useState<WidgetLayoutPreset[]>([]);
  const [globalVisible, setGlobalVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [newLayoutName, setNewLayoutName] = useState('');
  const [savingLayout, setSavingLayout] = useState(false);

  const [customStyleName, setCustomStyleName] = useState('');
  const [customStyleConfig, setCustomStyleConfig] = useState<WidgetStyleConfig>({
    surfaceColor: '#111A2E',
    accentColor: '#7545F5',
    textColor: '#F1F3FA',
    borderRadius: 16,
    blurEnabled: true,
    borderOpacity: 0.45,
  });
  const [savingStyle, setSavingStyle] = useState(false);

  const [pendingDeleteLayout, setPendingDeleteLayout] =
    useState<WidgetLayoutPreset | null>(null);

  useEffect(() => {
    if (routeTarget?.route === 'widgets') {
      onConsumeTarget?.();
    }
  }, [onConsumeTarget, routeTarget]);

  const loadAll = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge (window.twhDesk) is unavailable.');
      setLoading(false);
      return;
    }

    try {
      const [insts, styles, layouts, settings] = await Promise.all([
        api.listWidgetInstances(),
        api.listWidgetStylePresets(),
        api.listWidgetLayoutPresets(),
        api.getAllSettings(),
      ]);
      setInstances(insts);
      setStylePresets(styles);
      setLayoutPresets(layouts);
      setGlobalVisible(settings.widgets.globalWidgetsVisible);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load desktop widgets.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'widgets' || ev.domain === 'settings') {
        void loadAll();
      }
    });
    return () => unsub?.();
  }, [loadAll]);

  const showNotice = (message: string) => {
    setStatusBanner(message);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  const handleToggleGlobalVisible = async () => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId('global-toggle');
    try {
      const next = await api.toggleAllWidgets(!globalVisible);
      setGlobalVisible(next);
      showNotice(next ? 'Desktop widgets shown.' : 'All desktop widgets hidden.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle widgets.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLaunchWidget = async (widgetType: WidgetType, title: string) => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId(`launch-${widgetType}`);
    try {
      await api.spawnWidget(widgetType);
      await loadAll();
      showNotice(`Launched "${title}" on your desktop.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to launch widget.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateInstance = async (
    id: string,
    patch: Parameters<NonNullable<typeof window.twhDesk>['updateWidget']>[1]
  ) => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId(id);
    try {
      const updated = await api.updateWidget(id, patch);
      setInstances((prev) =>
        prev.map((item) => (item.id === id ? updated : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update widget.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInstance = async (inst: WidgetInstanceRecord) => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId(inst.id);
    try {
      await api.deleteWidget(inst.id);
      setInstances((prev) => prev.filter((item) => item.id !== inst.id));
      showNotice(`Removed "${inst.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete widget.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyStyleToAll = async (preset: WidgetStylePreset) => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId(`style-${preset.id}`);
    try {
      await api.applyStylePresetToAll(preset.id);
      await loadAll();
      showNotice(`Applied "${preset.name}" to all active widgets.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply style preset.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCustomStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const name = customStyleName.trim();
    if (!api || !name || savingStyle) return;
    setSavingStyle(true);
    try {
      const saved = await api.saveWidgetStylePreset({
        name,
        config: customStyleConfig,
      });
      setCustomStyleName('');
      await loadAll();
      showNotice(`Saved style preset "${saved.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save style preset.');
    } finally {
      setSavingStyle(false);
    }
  };

  const handleApplyLayout = async (preset: WidgetLayoutPreset) => {
    const api = window.twhDesk;
    if (!api) return;
    setBusyId(`layout-${preset.id}`);
    try {
      await api.applyWidgetLayoutPreset(preset.id);
      await loadAll();
      showNotice(`Switched layout to "${preset.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply layout.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveLayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = window.twhDesk;
    const name = newLayoutName.trim();
    if (!api || !name || savingLayout) return;
    setSavingLayout(true);
    try {
      const created = await api.saveWidgetLayoutPreset(name);
      setNewLayoutName('');
      await loadAll();
      showNotice(`Saved current layout as "${created.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save layout.');
    } finally {
      setSavingLayout(false);
    }
  };

  const handleConfirmDeleteLayout = async () => {
    const api = window.twhDesk;
    if (!api || !pendingDeleteLayout) return;
    setBusyId(`del-layout-${pendingDeleteLayout.id}`);
    try {
      await api.deleteWidgetLayoutPreset(pendingDeleteLayout.id);
      const deletedName = pendingDeleteLayout.name;
      setPendingDeleteLayout(null);
      await loadAll();
      showNotice(`Deleted layout preset "${deletedName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete layout.');
    } finally {
      setBusyId(null);
    }
  };

  const stylePresetOptions: DropdownOption<string>[] = useMemo(
    () =>
      stylePresets.map((preset) => ({
        value: preset.id,
        label: preset.name,
        dotColor: preset.config.accentColor,
      })),
    [stylePresets]
  );

  const q = searchQuery.trim().toLowerCase();

  const filteredCatalog = useMemo(() => {
    return WIDGET_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [category, q]);

  const filteredInstances = useMemo(() => {
    if (!q) return instances;
    return instances.filter(
      (inst) =>
        inst.title.toLowerCase().includes(q) ||
        inst.widgetType.toLowerCase().includes(q)
    );
  }, [instances, q]);

  const activeLayout = layoutPresets.find((l) => l.isActive);
  const visibleCount = instances.filter((i) => i.isVisible).length;

  return (
    <div className="col-span-12 flex flex-col gap-gutter-lg animate-page-enter">
      {/* Header Command Strip */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className="material-symbols-outlined text-2xl text-secondary"
              aria-hidden="true"
            >
              widgets
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              Desktop Widgets
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-label text-label-sm ${
                globalVisible
                  ? 'border-tertiary/35 bg-tertiary/15 text-tertiary'
                  : 'border-outline bg-surface-container-low text-on-surface-variant'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  globalVisible ? 'bg-tertiary' : 'bg-on-surface-variant'
                }`}
              />
              {globalVisible ? 'Overlay Active' : 'Overlay Hidden'}
            </span>
            {activeLayout && (
              <span className="rounded-full border border-primary/35 bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container">
                Layout: {activeLayout.name}
              </span>
            )}
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Manage transparent Windows desktop overlay windows using standard Electron layering. Shortcut:{' '}
            <kbd className="rounded border border-outline bg-surface-container-low px-1.5 py-0.5 font-mono text-mono-sm text-on-surface">
              Ctrl + Alt + W
            </kbd>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={busyId === 'global-toggle'}
            onClick={() => void handleToggleGlobalVisible()}
            className={`twh-btn ${
              globalVisible ? 'twh-btn-secondary' : 'twh-btn-primary'
            }`}
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              {globalVisible ? 'visibility_off' : 'visibility'}
            </span>
            <span>{globalVisible ? 'Hide All Widgets' : 'Show All Widgets'}</span>
          </button>

          {onNavigateTarget && (
            <button
              type="button"
              onClick={() => onNavigateTarget({ route: 'settings' })}
              className="twh-btn twh-btn-ghost"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                tune
              </span>
              <span>Widget Settings</span>
            </button>
          )}
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={() => void loadAll()} />}

      {statusBanner && (
        <div
          role="status"
          className="rounded-lg border border-success/40 bg-success/15 px-4 py-2.5 flex items-center gap-2 text-success font-body text-body-sm"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            check_circle
          </span>
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container p-1">
          {(
            [
              { id: 'active', label: `Active Instances (${instances.length})`, icon: 'view_quilt' },
              { id: 'gallery', label: 'Widget Gallery (12)', icon: 'apps' },
              { id: 'styles', label: `Style Presets (${stylePresets.length})`, icon: 'palette' },
              { id: 'layouts', label: `Layout Presets (${layoutPresets.length})`, icon: 'dashboard_customize' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-label text-label-lg transition-colors duration-state-change ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
          {visibleCount} visible / {instances.length} in preset
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} label="Loading desktop widgets..." />
      ) : activeTab === 'active' ? (
        filteredInstances.length === 0 ? (
          <EmptyState
            icon="widgets"
            title="No widgets in this layout preset"
            description="Browse the 12 local productivity and system widgets in the Widget Gallery or apply a built-in Layout Preset like Deep Work or System Command."
            actionLabel="Browse Widget Gallery"
            onAction={() => setActiveTab('gallery')}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
            {filteredInstances.map((inst) => {
              const catalogMeta = WIDGET_CATALOG.find(
                (c) => c.type === inst.widgetType
              );
              const isBusy = busyId === inst.id;
              return (
                <article
                  key={inst.id}
                  className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/35 bg-primary-container text-secondary">
                        <span
                          className="material-symbols-outlined text-xl"
                          aria-hidden="true"
                        >
                          {catalogMeta?.icon ?? 'widgets'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-headline text-title-lg text-on-surface truncate">
                          {inst.title}
                        </h3>
                        <div className="flex items-center gap-2 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          <span>
                            {inst.x}, {inst.y}
                          </span>
                          <span>·</span>
                          <span>
                            {inst.width} × {inst.height}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        title={inst.isVisible ? 'Hide Widget' : 'Show Widget'}
                        onClick={() =>
                          void handleUpdateInstance(inst.id, {
                            isVisible: !inst.isVisible,
                          })
                        }
                        className={`twh-btn-icon ${
                          inst.isVisible ? 'text-tertiary border-tertiary/35' : ''
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-base"
                          aria-hidden="true"
                        >
                          {inst.isVisible ? 'visibility' : 'visibility_off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        title={inst.isLocked ? 'Unlock Position' : 'Lock Position'}
                        onClick={() =>
                          void handleUpdateInstance(inst.id, {
                            isLocked: !inst.isLocked,
                          })
                        }
                        className={`twh-btn-icon ${
                          inst.isLocked ? 'text-warning border-warning/35' : ''
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-base"
                          aria-hidden="true"
                        >
                          {inst.isLocked ? 'lock' : 'lock_open'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        title="Delete Widget"
                        onClick={() => void handleDeleteInstance(inst)}
                        className="twh-btn-icon hover:border-error/45 hover:text-error"
                      >
                        <span
                          className="material-symbols-outlined text-base"
                          aria-hidden="true"
                        >
                          delete
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-2 border-t border-outline-variant">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Window Layering
                      </span>
                      <CustomDropdown
                        value={inst.zMode}
                        options={Z_MODE_OPTIONS}
                        disabled={isBusy}
                        fullWidth
                        ariaLabel={`Layer mode for ${inst.title}`}
                        onChange={(nextZ) =>
                          void handleUpdateInstance(inst.id, { zMode: nextZ })
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Style Preset
                      </span>
                      <CustomDropdown
                        value={inst.stylePresetId ?? stylePresets[0]?.id ?? ''}
                        options={stylePresetOptions}
                        disabled={isBusy || stylePresetOptions.length === 0}
                        fullWidth
                        ariaLabel={`Style preset for ${inst.title}`}
                        onChange={(nextStyleId) =>
                          void handleUpdateInstance(inst.id, {
                            stylePresetId: nextStyleId,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                      Opacity
                    </span>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      value={Math.round(inst.opacity * 100)}
                      aria-label={`Opacity for ${inst.title}`}
                      onChange={(e) =>
                        void handleUpdateInstance(inst.id, {
                          opacity: Number(e.target.value) / 100,
                        })
                      }
                      className="flex-1 accent-primary cursor-pointer"
                    />
                    <span className="w-10 text-right font-mono text-mono-sm text-on-surface tabular-nums">
                      {Math.round(inst.opacity * 100)}%
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : activeTab === 'gallery' ? (
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Widgets (12)' },
                { id: 'clocks', label: 'Clocks & Calendar (4)' },
                { id: 'productivity', label: 'Productivity (6)' },
                { id: 'system', label: 'System & Network (2)' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-full border px-3 py-1 font-label text-label-sm transition-colors ${
                  category === cat.id
                    ? 'border-primary bg-primary-container text-on-primary-container'
                    : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
            {filteredCatalog.map((item) => {
              const activeCount = instances.filter(
                (i) => i.widgetType === item.type
              ).length;
              const isLaunching = busyId === `launch-${item.type}`;
              return (
                <article
                  key={item.type}
                  className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col justify-between gap-gutter-md hover:border-outline transition-colors"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/35 bg-primary-container text-secondary">
                          <span
                            className="material-symbols-outlined text-xl"
                            aria-hidden="true"
                          >
                            {item.icon}
                          </span>
                        </div>
                        <div>
                          <h3 className="font-headline text-title-lg text-on-surface">
                            {item.title}
                          </h3>
                          <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {item.sizeLabel} px
                          </span>
                        </div>
                      </div>
                      {activeCount > 0 && (
                        <span className="rounded-full border border-tertiary/35 bg-tertiary/15 px-2 py-0.5 font-mono text-mono-sm text-tertiary tabular-nums">
                          {activeCount} active
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {item.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => void handleLaunchWidget(item.type, item.title)}
                    className="twh-btn twh-btn-primary w-full"
                  >
                    <span
                      className="material-symbols-outlined text-base"
                      aria-hidden="true"
                    >
                      add_to_queue
                    </span>
                    <span>{isLaunching ? 'Launching...' : 'Launch Widget'}</span>
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'styles' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
            {stylePresets.map((preset) => (
              <article
                key={preset.id}
                className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-headline text-title-lg text-on-surface">
                      {preset.name}
                    </h3>
                    <span className="rounded-full border border-outline-variant bg-surface-container-low px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                      {preset.isBuiltin ? 'Built-in' : 'Custom'}
                    </span>
                  </div>

                  {/* Live style preview swatch */}
                  <div
                    className="rounded-md border p-3 flex items-center justify-between"
                    style={{
                      backgroundColor: preset.config.surfaceColor,
                      borderColor: preset.config.accentColor,
                      borderRadius: `${preset.config.borderRadius}px`,
                      color: preset.config.textColor,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: preset.config.accentColor }}
                      />
                      <span className="font-headline text-body-sm font-bold">
                        Preview Surface
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm opacity-80">
                      {preset.config.blurEnabled ? 'Blur' : 'Solid'} ·{' '}
                      {preset.config.borderRadius}px
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === `style-${preset.id}` || instances.length === 0}
                  onClick={() => void handleApplyStyleToAll(preset)}
                  className="twh-btn twh-btn-secondary w-full"
                >
                  <span
                    className="material-symbols-outlined text-base"
                    aria-hidden="true"
                  >
                    format_paint
                  </span>
                  <span>Apply to All</span>
                </button>
              </article>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleSaveCustomStyle(e)}
            className="lg:col-span-5 rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-col gap-gutter-md h-fit"
          >
            <h3 className="font-headline text-title-lg text-on-surface">
              Create Custom Style Preset
            </h3>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-on-surface">
                Preset Name
              </span>
              <input
                type="text"
                value={customStyleName}
                onChange={(e) => setCustomStyleName(e.target.value)}
                placeholder="e.g., Midnight Cyan"
                className="rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Surface
                </span>
                <input
                  type="color"
                  value={customStyleConfig.surfaceColor}
                  onChange={(e) =>
                    setCustomStyleConfig((prev) => ({
                      ...prev,
                      surfaceColor: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded border border-outline-variant bg-surface-container-low cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Accent
                </span>
                <input
                  type="color"
                  value={customStyleConfig.accentColor}
                  onChange={(e) =>
                    setCustomStyleConfig((prev) => ({
                      ...prev,
                      accentColor: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded border border-outline-variant bg-surface-container-low cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Text
                </span>
                <input
                  type="color"
                  value={customStyleConfig.textColor}
                  onChange={(e) =>
                    setCustomStyleConfig((prev) => ({
                      ...prev,
                      textColor: e.target.value,
                    }))
                  }
                  className="h-9 w-full rounded border border-outline-variant bg-surface-container-low cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-label text-label-sm text-on-surface-variant">
                Corner Radius ({customStyleConfig.borderRadius}px)
              </span>
              <input
                type="range"
                min={4}
                max={28}
                value={customStyleConfig.borderRadius}
                onChange={(e) =>
                  setCustomStyleConfig((prev) => ({
                    ...prev,
                    borderRadius: Number(e.target.value),
                  }))
                }
                className="w-40 accent-primary cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="font-label text-label-sm text-on-surface-variant">
                Border Opacity ({Math.round(customStyleConfig.borderOpacity * 100)}%)
              </span>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(customStyleConfig.borderOpacity * 100)}
                onChange={(e) =>
                  setCustomStyleConfig((prev) => ({
                    ...prev,
                    borderOpacity: Number(e.target.value) / 100,
                  }))
                }
                className="w-40 accent-primary cursor-pointer"
              />
            </div>

            <label className="flex items-center justify-between rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 cursor-pointer">
              <span className="font-body text-body-sm text-on-surface">
                Frosted Backdrop Blur
              </span>
              <input
                type="checkbox"
                checked={customStyleConfig.blurEnabled}
                onChange={(e) =>
                  setCustomStyleConfig((prev) => ({
                    ...prev,
                    blurEnabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-primary"
              />
            </label>

            <button
              type="submit"
              disabled={savingStyle || !customStyleName.trim()}
              className="twh-btn twh-btn-primary w-full"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                save
              </span>
              <span>{savingStyle ? 'Saving...' : 'Save Style Preset'}</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          <form
            onSubmit={(e) => void handleSaveLayout(e)}
            className="rounded-lg border border-outline-variant bg-surface-container p-gutter-xl flex flex-wrap items-center gap-3"
          >
            <div className="flex-1 min-w-[220px]">
              <input
                type="text"
                value={newLayoutName}
                onChange={(e) => setNewLayoutName(e.target.value)}
                placeholder="Save current active widgets as a new layout preset..."
                className="w-full rounded-md border border-outline-variant bg-surface-container-low px-3 py-2 font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingLayout || !newLayoutName.trim()}
              className="twh-btn twh-btn-primary"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                bookmark_add
              </span>
              <span>{savingLayout ? 'Saving...' : 'Save Current Layout'}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {layoutPresets.map((layout) => {
              const isBusy = busyId === `layout-${layout.id}`;
              return (
                <article
                  key={layout.id}
                  className={`rounded-lg border p-gutter-xl flex items-center justify-between gap-4 ${
                    layout.isActive
                      ? 'border-primary bg-primary-container/25'
                      : 'border-outline-variant bg-surface-container'
                  }`}
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-headline text-title-lg text-on-surface truncate">
                        {layout.name}
                      </h3>
                      {layout.isActive && (
                        <span className="rounded-full bg-primary px-2 py-0.5 font-label text-label-sm text-on-primary">
                          Active
                        </span>
                      )}
                      {layout.isBuiltin && (
                        <span className="rounded-full border border-outline-variant px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                          Built-in
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-variant">
                      Updated {new Date(layout.updatedAt).toLocaleDateString('en-GB')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || layout.isActive}
                      onClick={() => void handleApplyLayout(layout)}
                      className={`twh-btn ${
                        layout.isActive ? 'twh-btn-secondary' : 'twh-btn-primary'
                      }`}
                    >
                      {layout.isActive ? 'Applied' : isBusy ? 'Applying...' : 'Apply'}
                    </button>

                    {!layout.isBuiltin && (
                      <button
                        type="button"
                        title={`Delete ${layout.name}`}
                        onClick={() => setPendingDeleteLayout(layout)}
                        className="twh-btn-icon hover:border-error/45 hover:text-error"
                      >
                        <span
                          className="material-symbols-outlined text-base"
                          aria-hidden="true"
                        >
                          delete
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDeleteLayout !== null}
        title="Delete Layout Preset"
        message={`Delete "${pendingDeleteLayout?.name ?? ''}" and its saved widget placements? Built-in presets cannot be deleted.`}
        confirmLabel="Delete Layout"
        onConfirm={() => void handleConfirmDeleteLayout()}
        onCancel={() => setPendingDeleteLayout(null)}
      />
    </div>
  );
}
