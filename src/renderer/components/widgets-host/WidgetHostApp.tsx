import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SettingsState } from '../../../shared/settings';
import type {
  UpdateWidgetInput,
  WidgetInstanceRecord,
  WidgetStyleConfig,
  WidgetStylePreset,
} from '../../../shared/widgets';
import { WidgetFrame } from './WidgetFrame';
import {
  DEFAULT_STYLE_CONFIG,
  hexToRgba,
  parseWidgetSettings,
} from './widget-style-utils';
import { AnalogClock3DWidget } from './widgets/AnalogClock3DWidget';
import { DailyProductivityWidget } from './widgets/DailyProductivityWidget';
import { DigitalClockWidget } from './widgets/DigitalClockWidget';
import { FlipClockWidget } from './widgets/FlipClockWidget';
import { FocusTimerWidget } from './widgets/FocusTimerWidget';
import { MiniCalendarWidget } from './widgets/MiniCalendarWidget';
import { NetworkMonitorWidget } from './widgets/NetworkMonitorWidget';
import { ProjectProgressWidget } from './widgets/ProjectProgressWidget';
import { QuickNotesWidget } from './widgets/QuickNotesWidget';
import { SystemMonitorWidget } from './widgets/SystemMonitorWidget';
import { TodaysTasksWidget } from './widgets/TodaysTasksWidget';
import { UpcomingEventsWidget } from './widgets/UpcomingEventsWidget';

function getWidgetIdFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('widgetId');
  return raw && raw.trim() ? raw.trim() : null;
}

export function WidgetHostApp() {
  const widgetId = useMemo(() => getWidgetIdFromUrl(), []);
  const [widget, setWidget] = useState<WidgetInstanceRecord | null>(null);
  const [stylePresets, setStylePresets] = useState<WidgetStylePreset[]>([]);
  const [appSettings, setAppSettings] = useState<SettingsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWidgetData = useCallback(async () => {
    const api = window.twhDesk;
    if (!api) {
      setError('Workspace bridge unavailable.');
      setLoading(false);
      return;
    }
    if (!widgetId) {
      setError('Missing widgetId parameter.');
      setLoading(false);
      return;
    }

    try {
      const [instances, presets, settings] = await Promise.all([
        api.listWidgetInstances(),
        api.listWidgetStylePresets(),
        api.getAllSettings().catch(() => null),
      ]);
      const match = instances.find((item) => item.id === widgetId) ?? null;
      setWidget(match);
      setStylePresets(presets);
      if (settings) {
        setAppSettings(settings);
      }
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load desktop widget.'
      );
    } finally {
      setLoading(false);
    }
  }, [widgetId]);

  useEffect(() => {
    void loadWidgetData();
    const unsub = window.twhDesk?.onEntityChanged((ev) => {
      if (ev.domain === 'widgets' || ev.domain === 'settings') {
        void loadWidgetData();
      }
    });
    return () => unsub?.();
  }, [loadWidgetData]);

  const handleUpdateWidget = useCallback(
    async (patch: UpdateWidgetInput) => {
      const api = window.twhDesk;
      if (!api || !widget) return;
      const updated = await api.updateWidget(widget.id, patch);
      setWidget(updated);
    },
    [widget]
  );

  const styleConfig: WidgetStyleConfig = useMemo(() => {
    if (widget?.stylePresetId) {
      const found = stylePresets.find((p) => p.id === widget.stylePresetId);
      if (found) return found.config;
    }
    return stylePresets[0]?.config ?? DEFAULT_STYLE_CONFIG;
  }, [stylePresets, widget?.stylePresetId]);

  const mergedSettings = useMemo(() => {
    const parsed = parseWidgetSettings(widget?.settingsJson ?? '{}');
    return {
      timeFormat: appSettings?.calendar.timeFormat ?? '12h',
      weekStartsOn: appSettings?.calendar.weekStartsOn ?? 'monday',
      defaultMinutes: appSettings?.dashboard.focusDurationMinutes ?? 25,
      ...parsed,
    };
  }, [appSettings, widget?.settingsJson]);

  const handleUpdateSettings = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!widget) return;
      const current = parseWidgetSettings(widget.settingsJson);
      const nextJson = JSON.stringify({ ...current, ...patch });
      await handleUpdateWidget({ settingsJson: nextJson });
    },
    [handleUpdateWidget, widget]
  );

  if (loading) {
    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-lg border border-outline-variant/60 p-4 text-on-surface"
        style={{
          backgroundColor: hexToRgba(DEFAULT_STYLE_CONFIG.surfaceColor, 0.9),
        }}
      >
        <div className="flex items-center gap-2 font-body text-[12px] opacity-80">
          <span className="material-symbols-outlined animate-spin text-base text-secondary">
            progress_activity
          </span>
          <span>Loading widget...</span>
        </div>
      </div>
    );
  }

  if (error || !widget) {
    return (
      <div
        className="twh-drag-region flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg border border-error/40 p-4 text-center text-on-surface"
        style={{
          backgroundColor: hexToRgba('#0C1224', 0.94),
        }}
      >
        <span className="material-symbols-outlined text-2xl text-error" aria-hidden="true">
          widgets
        </span>
        <div className="font-headline text-[13px] font-bold">
          {error ? 'Widget Error' : 'Widget Not Found'}
        </div>
        <p className="font-body text-[11px] text-on-surface-variant">
          {error ?? `No active widget instance matches id "${widgetId ?? ''}".`}
        </p>
        <div className="twh-no-drag flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void loadWidgetData()}
            className="rounded border border-outline bg-surface-container px-2.5 py-1 text-[11px] font-semibold hover:bg-surface-container-high"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const renderWidgetBody = () => {
    switch (widget.widgetType) {
      case 'analog_clock_3d':
        return (
          <AnalogClock3DWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'digital_clock':
        return (
          <DigitalClockWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'flip_clock':
        return (
          <FlipClockWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'mini_calendar':
        return (
          <MiniCalendarWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'todays_tasks':
        return (
          <TodaysTasksWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'upcoming_events':
        return (
          <UpcomingEventsWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'focus_timer':
        return (
          <FocusTimerWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'quick_notes':
        return (
          <QuickNotesWidget
            widgetId={widget.id}
            settings={mergedSettings}
            styleConfig={styleConfig}
            onUpdateSettings={handleUpdateSettings}
          />
        );
      case 'project_progress':
        return (
          <ProjectProgressWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'daily_productivity':
        return (
          <DailyProductivityWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'system_monitor':
        return (
          <SystemMonitorWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
      case 'network_monitor':
        return (
          <NetworkMonitorWidget
            settings={mergedSettings}
            styleConfig={styleConfig}
          />
        );
    }
  };

  return (
    <WidgetFrame
      widget={widget}
      styleConfig={styleConfig}
      stylePresets={stylePresets}
      onUpdateWidget={handleUpdateWidget}
    >
      {renderWidgetBody()}
    </WidgetFrame>
  );
}
