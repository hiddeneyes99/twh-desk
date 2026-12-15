import { useState, type ReactNode } from 'react';
import type {
  UpdateWidgetInput,
  WidgetInstanceRecord,
  WidgetStyleConfig,
  WidgetStylePreset,
  WidgetZMode,
} from '../../../shared/widgets';
import { hexToRgba } from './widget-style-utils';

interface WidgetFrameProps {
  widget: WidgetInstanceRecord;
  styleConfig: WidgetStyleConfig;
  stylePresets: readonly WidgetStylePreset[];
  onUpdateWidget: (patch: UpdateWidgetInput) => Promise<void>;
  children: ReactNode;
}

const Z_MODE_OPTIONS: { value: WidgetZMode; label: string }[] = [
  { value: 'always_on_top', label: 'Always on Top' },
  { value: 'desktop', label: 'Desktop Level' },
  { value: 'normal', label: 'Normal' },
];

export function WidgetFrame({
  widget,
  styleConfig,
  stylePresets,
  onUpdateWidget,
  children,
}: WidgetFrameProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const bgRgba = hexToRgba(styleConfig.surfaceColor, widget.opacity);
  const borderRgba = hexToRgba(
    styleConfig.accentColor,
    Math.min(1, Math.max(0.12, styleConfig.borderOpacity))
  );

  const handlePatch = async (patch: UpdateWidgetInput) => {
    setBusy(true);
    try {
      await onUpdateWidget(patch);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="group relative flex h-full w-full flex-col overflow-hidden border shadow-xl transition-colors duration-150"
      style={{
        backgroundColor: bgRgba,
        borderColor: borderRgba,
        borderRadius: `${styleConfig.borderRadius}px`,
        color: styleConfig.textColor,
        backdropFilter: styleConfig.blurEnabled ? 'blur(16px)' : 'none',
        WebkitBackdropFilter: styleConfig.blurEnabled ? 'blur(16px)' : 'none',
      }}
    >
      {/* Top highlight edge */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-50"
        style={{
          background: `linear-gradient(90deg, transparent, ${styleConfig.accentColor}, transparent)`,
        }}
      />

      {/* Header bar: drag region when unlocked; all buttons wrapped in .twh-no-drag */}
      <header
        className={`flex items-center justify-between gap-2 px-3 py-2 border-b ${
          widget.isLocked ? '' : 'twh-drag-region cursor-grab active:cursor-grabbing'
        }`}
        style={{
          borderColor: hexToRgba(styleConfig.accentColor, 0.16),
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: styleConfig.accentColor }}
          />
          <span className="font-headline text-[12px] font-bold tracking-wide truncate opacity-90">
            {widget.title}
          </span>
          {widget.isLocked && (
            <span
              className="material-symbols-outlined text-[12px] opacity-60 shrink-0"
              title="Position Locked"
              aria-label="Position Locked"
            >
              lock
            </span>
          )}
        </div>

        <div className="twh-no-drag flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            disabled={busy}
            title={widget.isLocked ? 'Unlock Position' : 'Lock Position'}
            aria-label={widget.isLocked ? 'Unlock Position' : 'Lock Position'}
            onClick={() => void handlePatch({ isLocked: !widget.isLocked })}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-white/10 ${
              widget.isLocked ? 'text-warning' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {widget.isLocked ? 'lock' : 'lock_open'}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            title={
              widget.zMode === 'always_on_top'
                ? 'Always on Top (click to switch to Desktop Level)'
                : 'Desktop / Normal Layer (click to pin Always on Top)'
            }
            aria-label="Toggle Always on Top"
            onClick={() =>
              void handlePatch({
                zMode:
                  widget.zMode === 'always_on_top' ? 'desktop' : 'always_on_top',
              })
            }
            className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-white/10"
            style={
              widget.zMode === 'always_on_top'
                ? { color: styleConfig.accentColor }
                : undefined
            }
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              push_pin
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            title="Widget Appearance Settings"
            aria-label="Widget Appearance Settings"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-white/10 ${
              settingsOpen ? 'bg-white/15' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              tune
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            title="Hide Widget"
            aria-label="Hide Widget"
            onClick={() => void handlePatch({ isVisible: false })}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-error/25 hover:text-error"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      </header>

      {/* Inline Quick Settings Popover (never triggers drag) */}
      {settingsOpen && (
        <div
          className="twh-no-drag border-b px-3 py-2.5 flex flex-col gap-2 text-[11px]"
          style={{
            backgroundColor: hexToRgba('#080D1B', 0.72),
            borderColor: hexToRgba(styleConfig.accentColor, 0.25),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="opacity-75 font-label">Opacity</span>
            <div className="flex items-center gap-2 flex-1 max-w-[150px]">
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(widget.opacity * 100)}
                aria-label="Widget Opacity"
                onChange={(e) =>
                  void handlePatch({ opacity: Number(e.target.value) / 100 })
                }
                className="w-full accent-primary cursor-pointer"
              />
              <span className="font-mono tabular-nums w-8 text-right">
                {Math.round(widget.opacity * 100)}%
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="opacity-75 font-label">Layer</span>
            <div className="flex items-center gap-1">
              {Z_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void handlePatch({ zMode: opt.value })}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-label border transition-colors ${
                    widget.zMode === opt.value
                      ? 'border-secondary bg-primary/30 text-on-primary'
                      : 'border-white/10 bg-white/5 opacity-75 hover:opacity-100'
                  }`}
                >
                  {opt.label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {stylePresets.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="opacity-75 font-label">Style</span>
              <div className="flex flex-wrap justify-end gap-1">
                {stylePresets.slice(0, 4).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void handlePatch({ stylePresetId: preset.id })}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-label border transition-colors ${
                      widget.stylePresetId === preset.id
                        ? 'border-secondary bg-primary/30 text-on-primary'
                        : 'border-white/10 bg-white/5 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {preset.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Widget Content (strictly .twh-no-drag so controls work reliably) */}
      <div className="twh-no-drag flex-1 min-h-0 overflow-y-auto p-3">
        {children}
      </div>
    </div>
  );
}
