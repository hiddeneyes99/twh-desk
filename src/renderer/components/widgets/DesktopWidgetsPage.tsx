import { useCallback, useState } from 'react';
import { useAppSettings } from '../../contexts/SettingsContext';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ToastStack, type ToastItem } from '../common/ToastStack';
import { SettingsWidgetsPanel } from '../settings/SettingsWidgetsPanel';

interface DesktopWidgetsPageProps {
  onNavigateIntegrations: () => void;
}

export function DesktopWidgetsPage({
  onNavigateIntegrations,
}: DesktopWidgetsPageProps) {
  const { settings, saving, updateSettings } = useAppSettings();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => undefined,
  });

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

  const activeList =
    settings.widgets.savedLayouts[settings.widgets.activeLayoutName] ?? [];
  const pinnedCount = activeList.filter((w) => w.pinnedToDesktop === true).length;

  return (
    <div
      id="page-desktop-widgets"
      className="col-span-12 flex-1 flex flex-col gap-5 animate-page-enter"
    >
      {/* Top Header */}
      <section className="rounded-lg border border-outline-variant bg-surface-container p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/20 text-secondary border border-primary/35">
            <span className="material-symbols-outlined text-2xl">widgets</span>
          </span>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Desktop Widgets
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant">
              Manage Windows desktop overlay widgets, gallery, style presets, and saved layouts
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {pinnedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                updateSettings((prev) => ({
                  ...prev,
                  widgets: {
                    ...prev.widgets,
                    global: { ...prev.widgets.global, widgetsEnabled: false },
                    savedLayouts: {
                      ...prev.widgets.savedLayouts,
                      [prev.widgets.activeLayoutName]: activeList.map((w) => ({
                        ...w,
                        pinnedToDesktop: false,
                      })),
                    },
                  },
                }));
                void window.twhDesk?.syncDesktopWidgets?.([], false, false);
                pushToast('Closed all Windows Desktop widgets', 'info');
              }}
              className="twh-btn twh-btn-secondary h-8 px-3"
            >
              Hide All from Desktop ({pinnedCount})
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 font-mono text-[11px] text-secondary">
            <span
              className={`h-2 w-2 rounded-full ${
                saving ? 'bg-warning animate-pulse' : 'bg-success'
              }`}
            />
            {pinnedCount} on desktop · {settings.widgets.activeLayoutName}
          </span>
        </div>
      </section>

      <SettingsWidgetsPanel
        settings={settings}
        updateSettings={updateSettings}
        onPushToast={pushToast}
        onNavigateIntegrations={onNavigateIntegrations}
        onConfirmResetLayout={(layoutName) =>
          setConfirmState({
            open: true,
            title: 'Reset Desktop Layout',
            message: `Remove all widgets from "${layoutName}"?`,
            onConfirm: () => {
              updateSettings((prev) => ({
                ...prev,
                widgets: {
                  ...prev.widgets,
                  savedLayouts: {
                    ...prev.widgets.savedLayouts,
                    [layoutName]: [],
                  },
                },
              }));
              pushToast('Desktop layout cleared', 'info');
            },
          })
        }
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={() => {
          const fn = confirmState.onConfirm;
          setConfirmState((prev) => ({ ...prev, open: false }));
          fn();
        }}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
