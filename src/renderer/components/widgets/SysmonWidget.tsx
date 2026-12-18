import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { SystemTelemetrySnapshot } from '../../../shared/ipc';
import type { WatchFont } from './Clock3DWidget';

export type SysmonFaceId = 'radial' | 'bars' | 'hud' | 'bento';

export const SYSMON_FACES: { id: SysmonFaceId; label: string }[] = [
  { id: 'radial', label: 'Radial Gauges' },
  { id: 'bars', label: 'Telemetry Bars' },
  { id: 'hud', label: 'Compact Pill' },
  { id: 'bento', label: 'Bento Glass' },
];

export interface SysmonWidgetProps {
  telemetry: SystemTelemetrySnapshot;
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  anim?: 'Off' | 'Subtle' | 'Full';
  showDetails?: boolean;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
  opacity?: number;
  radius?: number;
}

const FONT_STACK: Record<WatchFont, string> = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  display: "'Mulish', system-ui, sans-serif",
  mono: "'Spline Sans Mono', ui-monospace, monospace",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Mulish', system-ui, sans-serif",
};

const MAX_HISTORY_POINTS = 16;

export function mapStyleToSysmonFace(style?: string): SysmonFaceId {
  const s = (style ?? '').trim().toLowerCase();
  if (
    s === 'radial' ||
    s.includes('radial') ||
    s.includes('cyber hud') ||
    s.includes('3d chrome') ||
    s === 'hud-radial'
  ) {
    return 'radial';
  }
  if (
    s === 'bars' ||
    s.includes('telemetry') ||
    s.includes('bar') ||
    s.includes('terminal')
  ) {
    return 'bars';
  }
  if (
    s === 'hud' ||
    s.includes('pill') ||
    s.includes('compact') ||
    s.includes('minimal')
  ) {
    return 'hud';
  }
  if (
    s === 'bento' ||
    s.includes('bento') ||
    s.includes('neon glass') ||
    s.includes('aurora') ||
    s.includes('frosted')
  ) {
    return 'bento';
  }
  return 'radial';
}

export function normalizeSysmonStyle(style?: string): string {
  const faceId = mapStyleToSysmonFace(style);
  return SYSMON_FACES.find((f) => f.id === faceId)?.label ?? 'Radial Gauges';
}

function clampPct(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function formatGb(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '0.0';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatUptime(seconds: number | undefined): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${secs}s`;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  let clean = (hex || '').trim().replace('#', '');
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  if (!rgb) return `rgba(255, 255, 255, ${clamped.toFixed(3)})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamped.toFixed(3)})`;
}

function isLightColor(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return false;
  const [r, g, b] = rgb.map((v) => v / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.62;
}

function isWhiteHex(hex?: string): boolean {
  if (!hex) return true;
  const normalized = hex.trim().toLowerCase();
  if (normalized === '#fff' || normalized === '#ffffff') return true;
  const rgb = parseHexRgb(hex);
  return rgb !== null && rgb[0] === 255 && rgb[1] === 255 && rgb[2] === 255;
}

function colorsAreClose(hexA: string, hexB: string): boolean {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) {
    return hexA.trim().toLowerCase() === hexB.trim().toLowerCase();
  }
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 85;
}

function buildSparklinePoints(
  values: number[],
  width: number,
  height: number
): string {
  const series = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const stepX = width / Math.max(1, series.length - 1);
  return series
    .map((val, idx) => {
      const x = (idx * stepX).toFixed(1);
      const y = (height - (clampPct(val) / 100) * (height - 4) - 2).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');
}

interface RadialGaugeProps {
  uid: string;
  label: string;
  percent: number;
  subline?: string;
  sizePx: number;
  strokeStart: string;
  strokeEnd: string;
  trackColor: string;
  valueColor: string;
  mutedColor: string;
  animate: boolean;
  scale: number;
  gradientStyle?: CSSProperties;
}

function RadialGauge({
  uid,
  label,
  percent,
  subline,
  sizePx,
  strokeStart,
  strokeEnd,
  trackColor,
  valueColor,
  mutedColor,
  animate,
  scale,
  gradientStyle,
}: RadialGaugeProps) {
  const r = 40;
  const cx = 50;
  const cy = 50;
  const circumference = 2 * Math.PI * r;
  const arcFraction = 270 / 360;
  const arcLength = circumference * arcFraction;
  const dashOffset = arcLength * (1 - percent / 100);
  const gradId = `${uid}-${label.toLowerCase()}-ring`;

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0">
      <div
        className="relative flex items-center justify-center"
        style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
      >
        <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={strokeStart} />
              <stop offset="100%" stopColor={strokeEnd} />
            </linearGradient>
          </defs>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={trackColor}
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            transform={`rotate(135 ${cx} ${cy})`}
          />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(135 ${cx} ${cy})`}
            style={{
              transition: animate
                ? 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span
            className="font-extrabold tabular-nums leading-none"
            style={{
              fontSize: `${Math.round(18 * scale)}px`,
              color: valueColor,
              ...(gradientStyle ?? {}),
            }}
          >
            {percent}%
          </span>
          <span
            className="font-semibold uppercase tracking-wider leading-none mt-1"
            style={{
              fontSize: `${Math.round(8.5 * scale)}px`,
              color: mutedColor,
            }}
          >
            {label}
          </span>
        </div>
      </div>
      {subline && (
        <span
          className="font-medium tabular-nums truncate max-w-full leading-tight -mt-1"
          style={{
            fontSize: `${Math.round(9.5 * scale)}px`,
            color: mutedColor,
          }}
        >
          {subline}
        </span>
      )}
    </div>
  );
}

export function SysmonWidget({
  telemetry,
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  anim = 'Subtle',
  showDetails = true,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
  opacity = 90,
  radius = 16,
}: SysmonWidgetProps) {
  const uid = useId().replace(/:/g, '');
  const [face, setFace] = useState<SysmonFaceId>(() =>
    mapStyleToSysmonFace(initialStyle)
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 230 : 300,
    h: compact ? 165 : 195,
  });

  const cpuPercent = clampPct(telemetry.cpuPercent);
  const ramPercent = clampPct(telemetry.ramPercent);
  const hasDisk = typeof telemetry.diskPercent === 'number';
  const diskPercent = hasDisk ? clampPct(telemetry.diskPercent) : undefined;
  const cpuCores = Math.max(1, Math.round(telemetry.cpuCores || 1));
  const hostname = (telemetry.hostname || '').trim() || 'localhost';
  const uptimeLabel = formatUptime(telemetry.uptimeSeconds);
  const ramLabel = `${formatGb(telemetry.ramUsedGb)}/${formatGb(telemetry.ramTotalGb)} GB`;
  const diskLabel =
    hasDisk && telemetry.diskTotalGb !== undefined
      ? `${telemetry.diskMount ? `${telemetry.diskMount} ` : ''}${formatGb(telemetry.diskUsedGb)}/${formatGb(telemetry.diskTotalGb)} GB`
      : telemetry.diskMount || '';

  const [cpuHistory, setCpuHistory] = useState<number[]>(() => [cpuPercent]);

  useEffect(() => {
    setFace(mapStyleToSysmonFace(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    setCpuHistory((prev) => {
      const next = [...prev, cpuPercent];
      return next.length > MAX_HISTORY_POINTS
        ? next.slice(next.length - MAX_HISTORY_POINTS)
        : next;
    });
  }, [cpuPercent]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw > 0 && ch > 0) {
        setBox((prev) =>
          Math.abs(prev.w - cw) < 1 && Math.abs(prev.h - ch) < 1
            ? prev
            : { w: cw, h: ch }
        );
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox((prev) =>
          Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1
            ? prev
            : { w: rect.width, h: rect.height }
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeFontFamily = FONT_STACK[font] ?? FONT_STACK.sans;
  const animate = anim !== 'Off';
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' && isWhiteHex(dialColor1) && !useGradient;

  const surfaceAlpha = Math.max(0.25, Math.min(1, (opacity ?? 90) / 100));
  const radiusPx = Math.max(4, Math.min(26, radius ?? 16));
  const isSolid = dialMode === 'solid';
  const solidIsLight =
    isSolid &&
    (useGradient ? isLightColor(c1) && isLightColor(c2) : isLightColor(c1));

  const isCloseToSolidSurface = (candidate: string) =>
    isSolid &&
    (colorsAreClose(candidate, c1) ||
      (useGradient && colorsAreClose(candidate, c2)));

  const effectiveAccent = isSolid
    ? !isCloseToSolidSurface(accent)
      ? accent
      : !isCloseToSolidSurface(solidIsLight ? '#4F46E5' : '#38BDF8')
      ? solidIsLight
        ? '#4F46E5'
        : '#38BDF8'
      : solidIsLight
      ? '#0F172A'
      : '#FFFFFF'
    : !isWhiteHex(dialColor1)
    ? dialColor1!
    : accent;

  const secondaryAccent = isSolid
    ? !isCloseToSolidSurface(solidIsLight ? '#0284C7' : '#E2E8F0') &&
      !colorsAreClose(
        solidIsLight ? '#0284C7' : '#E2E8F0',
        effectiveAccent
      )
      ? solidIsLight
        ? '#0284C7'
        : '#E2E8F0'
      : solidIsLight
      ? '#0F172A'
      : '#FFFFFF'
    : useGradient
    ? c2
    : '#36C5F0';

  const diskAccent = isCloseToSolidSurface('#34D399')
    ? solidIsLight
      ? '#047857'
      : '#FFFFFF'
    : '#34D399';

  const primaryText = solidIsLight ? '#0F172A' : '#F8FAFC';
  const mutedText = solidIsLight
    ? 'rgba(15, 23, 42, 0.72)'
    : 'rgba(241, 245, 249, 0.82)';
  const trackBg = solidIsLight
    ? 'rgba(15, 23, 42, 0.14)'
    : isSolid
    ? 'rgba(255, 255, 255, 0.22)'
    : 'rgba(255, 255, 255, 0.13)';
  const tileBg = solidIsLight
    ? 'rgba(15, 23, 42, 0.07)'
    : isSolid
    ? 'rgba(0, 0, 0, 0.22)'
    : isNeutralClear
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(255, 255, 255, 0.09)';
  const tileBorder = solidIsLight
    ? '1px solid rgba(15, 23, 42, 0.14)'
    : isSolid
    ? '1px solid rgba(255, 255, 255, 0.22)'
    : '1px solid rgba(255, 255, 255, 0.16)';

  const surfaceStyle: CSSProperties = isSolid
    ? {
        background: useGradient
          ? `linear-gradient(145deg, ${hexToRgba(c1, surfaceAlpha)}, ${hexToRgba(c2, surfaceAlpha)})`
          : hexToRgba(c1, surfaceAlpha),
        border: solidIsLight
          ? '1px solid rgba(15, 23, 42, 0.16)'
          : '1px solid rgba(255, 255, 255, 0.22)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.32)',
        textShadow: 'none',
      }
    : isNeutralClear
    ? {
        background: `linear-gradient(145deg, rgba(255, 255, 255, ${(0.14 * surfaceAlpha).toFixed(3)}) 0%, rgba(15, 23, 42, ${(0.24 * surfaceAlpha).toFixed(3)}) 55%, rgba(255, 255, 255, ${(0.09 * surfaceAlpha).toFixed(3)}) 100%)`,
        border: '1px solid rgba(255, 255, 255, 0.28)',
        backdropFilter: 'blur(12px) saturate(160%)',
        WebkitBackdropFilter: 'blur(12px) saturate(160%)',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 8px 24px rgba(0, 0, 0, 0.26)',
      }
    : {
        background: `linear-gradient(145deg, ${hexToRgba(c1, 0.28 * surfaceAlpha)} 0%, ${hexToRgba(c2, 0.16 * surfaceAlpha)} 100%)`,
        border: `1px solid ${hexToRgba(c1, 0.48)}`,
        backdropFilter: 'blur(12px) saturate(160%)',
        WebkitBackdropFilter: 'blur(12px) saturate(160%)',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 8px 24px rgba(0, 0, 0, 0.28)',
      };

  const baseScale = Math.max(
    0.62,
    Math.min(2.0, Math.min(box.w / 300, box.h / 195))
  );

  const heroGradientText: CSSProperties | undefined =
    useGradient && !isNeutralClear && !isSolid
      ? {
          backgroundImage: `linear-gradient(135deg, ${c1}, ${c2})`,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          textShadow: 'none',
        }
      : undefined;

  const transitionStyle = animate
    ? 'width 450ms cubic-bezier(0.22, 1, 0.36, 1)'
    : 'none';

  const sparkPoints = buildSparklinePoints(cpuHistory, 64, 18);
  const sparkGradId = `${uid}-spark`;

  const gaugePx = Math.round(
    Math.max(58, Math.min(118, Math.min(box.w * 0.34, box.h * 0.48)))
  );
  const stackedRadial = box.w < 230;
  const padPx = Math.round(11 * baseScale);
  const headerFontPx = Math.round(Math.max(9, 10.5 * baseScale));
  const isWideHudCapsule = face === 'hud' && box.w / Math.max(1, box.h) >= 2.2;
  const pillRadiusPx =
    face === 'hud'
      ? isWideHudCapsule
        ? Math.max(radiusPx, Math.round(box.h / 2))
        : Math.min(Math.max(radiusPx, 20), 26)
      : radiusPx;
  const padXPx = isWideHudCapsule
    ? Math.max(Math.round(padPx * 1.15), Math.round(box.h * 0.28))
    : Math.round(padPx * 1.15);

  return (
    <div
      ref={containerRef}
      style={{ fontFamily: activeFontFamily }}
      className="relative w-full h-full min-w-0 min-h-0 flex items-center justify-center bg-transparent select-none"
    >
      <div
        style={{
          ...surfaceStyle,
          borderRadius: `${pillRadiusPx}px`,
          color: primaryText,
          padding: `${padPx}px ${padXPx}px`,
        }}
        className="relative w-full h-full min-w-0 min-h-0 overflow-hidden flex flex-col justify-between"
      >
        {/* FACE 1: RADIAL GAUGES */}
        {face === 'radial' && (
          <>
            <div className="flex items-center justify-between gap-2 min-w-0 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: effectiveAccent,
                    boxShadow: animate ? `0 0 8px ${effectiveAccent}` : 'none',
                  }}
                />
                <span
                  className="font-semibold truncate"
                  style={{ fontSize: `${headerFontPx}px`, color: primaryText }}
                >
                  {hostname}
                </span>
              </div>
              <span
                className="font-mono font-medium shrink-0 px-1.5 py-0.5 rounded-full"
                style={{
                  fontSize: `${Math.round(9 * baseScale)}px`,
                  background: tileBg,
                  border: tileBorder,
                  color: mutedText,
                }}
              >
                UP {uptimeLabel}
              </span>
            </div>

            <div
              className={`flex-1 min-h-0 flex items-center justify-center ${
                stackedRadial ? 'flex-col gap-1' : 'flex-row gap-3'
              }`}
            >
              <RadialGauge
                uid={uid}
                label="CPU"
                percent={cpuPercent}
                subline={showDetails ? `${cpuCores} cores` : undefined}
                sizePx={gaugePx}
                strokeStart={effectiveAccent}
                strokeEnd={secondaryAccent}
                trackColor={trackBg}
                valueColor={primaryText}
                mutedColor={mutedText}
                animate={animate}
                scale={baseScale}
                gradientStyle={heroGradientText}
              />
              <RadialGauge
                uid={uid}
                label="RAM"
                percent={ramPercent}
                subline={showDetails ? ramLabel : undefined}
                sizePx={gaugePx}
                strokeStart={secondaryAccent}
                strokeEnd={effectiveAccent}
                trackColor={trackBg}
                valueColor={primaryText}
                mutedColor={mutedText}
                animate={animate}
                scale={baseScale}
              />
            </div>

            <div className="flex items-center justify-between gap-2 min-w-0 shrink-0">
              {hasDisk && diskPercent !== undefined ? (
                <div
                  className="flex-1 min-w-0 flex items-center gap-2 rounded-lg px-2 py-1"
                  style={{ background: tileBg, border: tileBorder }}
                >
                  <span
                    className="font-mono font-semibold uppercase shrink-0"
                    style={{
                      fontSize: `${Math.round(9 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    Disk{showDetails && telemetry.diskMount ? ` ${telemetry.diskMount}` : ''}
                  </span>
                  <div
                    className="flex-1 h-1.5 rounded-full overflow-hidden min-w-[24px]"
                    style={{ background: trackBg }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${diskPercent}%`,
                        background: `linear-gradient(90deg, ${diskAccent}, ${secondaryAccent})`,
                        transition: transitionStyle,
                      }}
                    />
                  </div>
                  <span
                    className="font-mono font-bold tabular-nums shrink-0"
                    style={{
                      fontSize: `${Math.round(9.5 * baseScale)}px`,
                      color: primaryText,
                    }}
                  >
                    {diskPercent}%
                    {showDetails && telemetry.diskTotalGb !== undefined
                      ? ` · ${formatGb(telemetry.diskUsedGb)}/${formatGb(telemetry.diskTotalGb)}G`
                      : ''}
                  </span>
                </div>
              ) : (
                <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                  <span
                    className="font-mono uppercase tracking-wider"
                    style={{
                      fontSize: `${Math.round(9 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    CPU Activity
                  </span>
                  <svg
                    viewBox="0 0 64 18"
                    className="h-4 w-16 shrink-0 overflow-visible"
                  >
                    <defs>
                      <linearGradient id={sparkGradId} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={effectiveAccent} />
                        <stop offset="100%" stopColor={secondaryAccent} />
                      </linearGradient>
                    </defs>
                    <polyline
                      fill="none"
                      stroke={`url(#${sparkGradId})`}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={sparkPoints}
                    />
                  </svg>
                </div>
              )}
            </div>
          </>
        )}

        {/* FACE 2: TELEMETRY BARS */}
        {face === 'bars' && (
          <>
            <div className="flex items-center justify-between gap-2 min-w-0 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: effectiveAccent }}
                />
                <span
                  className="font-bold truncate"
                  style={{ fontSize: `${headerFontPx}px`, color: primaryText }}
                >
                  {hostname}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <svg
                  viewBox="0 0 64 18"
                  className="h-3.5 w-12 overflow-visible hidden sm:block"
                >
                  <polyline
                    fill="none"
                    stroke={effectiveAccent}
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkPoints}
                  />
                </svg>
                <span
                  className="font-mono font-medium px-1.5 py-0.5 rounded"
                  style={{
                    fontSize: `${Math.round(9 * baseScale)}px`,
                    background: tileBg,
                    color: mutedText,
                  }}
                >
                  UP {uptimeLabel}
                </span>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center gap-2">
              {/* CPU Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <span
                    className="font-mono font-semibold uppercase tracking-wider"
                    style={{
                      fontSize: `${Math.round(10 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    CPU{showDetails ? ` · ${cpuCores}c` : ''}
                  </span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{
                      fontSize: `${Math.round(12 * baseScale)}px`,
                      color: primaryText,
                      ...(heroGradientText ?? {}),
                    }}
                  >
                    {cpuPercent}%
                  </span>
                </div>
                <div
                  className="w-full rounded-full overflow-hidden"
                  style={{
                    height: `${Math.max(5, Math.round(7 * baseScale))}px`,
                    background: trackBg,
                  }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${cpuPercent}%`,
                      background: `linear-gradient(90deg, ${effectiveAccent}, ${secondaryAccent})`,
                      transition: transitionStyle,
                    }}
                  />
                </div>
              </div>

              {/* RAM Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 min-w-0">
                  <span
                    className="font-mono font-semibold uppercase tracking-wider truncate"
                    style={{
                      fontSize: `${Math.round(10 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    RAM{showDetails ? ` · ${ramLabel}` : ''}
                  </span>
                  <span
                    className="font-mono font-bold tabular-nums shrink-0"
                    style={{
                      fontSize: `${Math.round(12 * baseScale)}px`,
                      color: primaryText,
                    }}
                  >
                    {ramPercent}%
                  </span>
                </div>
                <div
                  className="w-full rounded-full overflow-hidden"
                  style={{
                    height: `${Math.max(5, Math.round(7 * baseScale))}px`,
                    background: trackBg,
                  }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${ramPercent}%`,
                      background: `linear-gradient(90deg, ${secondaryAccent}, ${effectiveAccent})`,
                      transition: transitionStyle,
                    }}
                  />
                </div>
              </div>

              {/* Optional Safe Disk Bar */}
              {hasDisk && diskPercent !== undefined && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2 min-w-0">
                    <span
                      className="font-mono font-semibold uppercase tracking-wider truncate"
                      style={{
                        fontSize: `${Math.round(10 * baseScale)}px`,
                        color: mutedText,
                      }}
                    >
                      DISK{showDetails && diskLabel ? ` · ${diskLabel}` : ''}
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums shrink-0"
                      style={{
                        fontSize: `${Math.round(12 * baseScale)}px`,
                        color: primaryText,
                      }}
                    >
                      {diskPercent}%
                    </span>
                  </div>
                  <div
                    className="w-full rounded-full overflow-hidden"
                    style={{
                      height: `${Math.max(5, Math.round(7 * baseScale))}px`,
                      background: trackBg,
                    }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${diskPercent}%`,
                        background: `linear-gradient(90deg, ${diskAccent}, ${secondaryAccent})`,
                        transition: transitionStyle,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* FACE 3: COMPACT PILL / HUD */}
        {face === 'hud' && (
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-1.5">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: effectiveAccent }}
                />
                <span
                  className="font-semibold truncate"
                  style={{ fontSize: `${headerFontPx}px`, color: primaryText }}
                >
                  {hostname}
                </span>
              </div>
              <span
                className="font-mono shrink-0"
                style={{
                  fontSize: `${Math.round(9.5 * baseScale)}px`,
                  color: mutedText,
                }}
              >
                UP {uptimeLabel}
              </span>
            </div>

            <div
              className={`grid gap-1.5 ${
                hasDisk ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <div
                className="rounded-xl px-2 py-1 flex flex-col gap-0.5 min-w-0"
                style={{ background: tileBg, border: tileBorder }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className="font-mono uppercase"
                    style={{
                      fontSize: `${Math.round(8.5 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    CPU
                  </span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{
                      fontSize: `${Math.round(12.5 * baseScale)}px`,
                      color: primaryText,
                      ...(heroGradientText ?? {}),
                    }}
                  >
                    {cpuPercent}%
                  </span>
                </div>
                <div
                  className="h-1 w-full rounded-full overflow-hidden"
                  style={{ background: trackBg }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${cpuPercent}%`,
                      background: effectiveAccent,
                      transition: transitionStyle,
                    }}
                  />
                </div>
                {showDetails && (
                  <span
                    className="font-mono truncate"
                    style={{
                      fontSize: `${Math.round(8 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    {cpuCores} cores
                  </span>
                )}
              </div>

              <div
                className="rounded-xl px-2 py-1 flex flex-col gap-0.5 min-w-0"
                style={{ background: tileBg, border: tileBorder }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className="font-mono uppercase"
                    style={{
                      fontSize: `${Math.round(8.5 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    RAM
                  </span>
                  <span
                    className="font-mono font-bold tabular-nums"
                    style={{
                      fontSize: `${Math.round(12.5 * baseScale)}px`,
                      color: primaryText,
                    }}
                  >
                    {ramPercent}%
                  </span>
                </div>
                <div
                  className="h-1 w-full rounded-full overflow-hidden"
                  style={{ background: trackBg }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${ramPercent}%`,
                      background: secondaryAccent,
                      transition: transitionStyle,
                    }}
                  />
                </div>
                {showDetails && (
                  <span
                    className="font-mono truncate"
                    style={{
                      fontSize: `${Math.round(8 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    {ramLabel}
                  </span>
                )}
              </div>

              {hasDisk && diskPercent !== undefined && (
                <div
                  className="rounded-xl px-2 py-1 flex flex-col gap-0.5 min-w-0"
                  style={{ background: tileBg, border: tileBorder }}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span
                      className="font-mono uppercase"
                      style={{
                        fontSize: `${Math.round(8.5 * baseScale)}px`,
                        color: mutedText,
                      }}
                    >
                      DISK
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{
                        fontSize: `${Math.round(12.5 * baseScale)}px`,
                        color: primaryText,
                      }}
                    >
                      {diskPercent}%
                    </span>
                  </div>
                  <div
                    className="h-1 w-full rounded-full overflow-hidden"
                    style={{ background: trackBg }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${diskPercent}%`,
                        background: diskAccent,
                        transition: transitionStyle,
                      }}
                    />
                  </div>
                  {showDetails && diskLabel && (
                    <span
                      className="font-mono truncate"
                      style={{
                        fontSize: `${Math.round(8 * baseScale)}px`,
                        color: mutedText,
                      }}
                    >
                      {diskLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FACE 4: BENTO GLASS */}
        {face === 'bento' && (
          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-1.5">
            {/* Tile 1: CPU + Sparkline */}
            <div
              className="rounded-xl px-2.5 py-1.5 flex flex-col justify-between min-w-0 min-h-0"
              style={{ background: tileBg, border: tileBorder }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono font-semibold uppercase tracking-wider"
                  style={{
                    fontSize: `${Math.round(9 * baseScale)}px`,
                    color: mutedText,
                  }}
                >
                  CPU
                </span>
                {showDetails && (
                  <span
                    className="font-mono"
                    style={{
                      fontSize: `${Math.round(8.5 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    {cpuCores}c
                  </span>
                )}
              </div>
              <div className="flex items-end justify-between gap-1">
                <span
                  className="font-extrabold tabular-nums leading-none"
                  style={{
                    fontSize: `${Math.round(20 * baseScale)}px`,
                    color: primaryText,
                    ...(heroGradientText ?? {}),
                  }}
                >
                  {cpuPercent}%
                </span>
                <svg
                  viewBox="0 0 64 18"
                  className="h-4 w-11 shrink-0 overflow-visible"
                >
                  <polyline
                    fill="none"
                    stroke={effectiveAccent}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkPoints}
                  />
                </svg>
              </div>
            </div>

            {/* Tile 2: RAM */}
            <div
              className="rounded-xl px-2.5 py-1.5 flex flex-col justify-between min-w-0 min-h-0"
              style={{ background: tileBg, border: tileBorder }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono font-semibold uppercase tracking-wider"
                  style={{
                    fontSize: `${Math.round(9 * baseScale)}px`,
                    color: mutedText,
                  }}
                >
                  RAM
                </span>
                {showDetails && (
                  <span
                    className="font-mono truncate"
                    style={{
                      fontSize: `${Math.round(8.5 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    {ramLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span
                  className="font-extrabold tabular-nums leading-none"
                  style={{
                    fontSize: `${Math.round(20 * baseScale)}px`,
                    color: primaryText,
                  }}
                >
                  {ramPercent}%
                </span>
                <div
                  className="h-1 w-full rounded-full overflow-hidden"
                  style={{ background: trackBg }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${ramPercent}%`,
                      background: `linear-gradient(90deg, ${secondaryAccent}, ${effectiveAccent})`,
                      transition: transitionStyle,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Tile 3: Disk (when present) or CPU Trend */}
            <div
              className="rounded-xl px-2.5 py-1.5 flex flex-col justify-between min-w-0 min-h-0"
              style={{ background: tileBg, border: tileBorder }}
            >
              {hasDisk && diskPercent !== undefined ? (
                <>
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="font-mono font-semibold uppercase tracking-wider"
                      style={{
                        fontSize: `${Math.round(9 * baseScale)}px`,
                        color: mutedText,
                      }}
                    >
                      DISK{showDetails && telemetry.diskMount ? ` ${telemetry.diskMount}` : ''}
                    </span>
                    {showDetails && telemetry.diskTotalGb !== undefined && (
                      <span
                        className="font-mono truncate"
                        style={{
                          fontSize: `${Math.round(8.5 * baseScale)}px`,
                          color: mutedText,
                        }}
                      >
                        {formatGb(telemetry.diskUsedGb)}/{formatGb(telemetry.diskTotalGb)}G
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <span
                      className="font-extrabold tabular-nums leading-none"
                      style={{
                        fontSize: `${Math.round(18 * baseScale)}px`,
                        color: primaryText,
                      }}
                    >
                      {diskPercent}%
                    </span>
                    <div
                      className="h-1 w-full rounded-full overflow-hidden"
                      style={{ background: trackBg }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${diskPercent}%`,
                          background: diskAccent,
                          transition: transitionStyle,
                        }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <span
                    className="font-mono font-semibold uppercase tracking-wider"
                    style={{
                      fontSize: `${Math.round(9 * baseScale)}px`,
                      color: mutedText,
                    }}
                  >
                    SYSTEM
                  </span>
                  <span
                    className="font-bold tabular-nums leading-tight"
                    style={{
                      fontSize: `${Math.round(14 * baseScale)}px`,
                      color: primaryText,
                    }}
                  >
                    {cpuCores} Cores
                  </span>
                </>
              )}
            </div>

            {/* Tile 4: Hostname & Uptime */}
            <div
              className="rounded-xl px-2.5 py-1.5 flex flex-col justify-between min-w-0 min-h-0"
              style={{ background: tileBg, border: tileBorder }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono font-semibold uppercase tracking-wider"
                  style={{
                    fontSize: `${Math.round(9 * baseScale)}px`,
                    color: mutedText,
                  }}
                >
                  HOST
                </span>
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: diskAccent }}
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span
                  className="font-bold truncate leading-tight"
                  style={{
                    fontSize: `${Math.round(12.5 * baseScale)}px`,
                    color: primaryText,
                  }}
                >
                  {hostname}
                </span>
                <span
                  className="font-mono truncate leading-tight"
                  style={{
                    fontSize: `${Math.round(9.5 * baseScale)}px`,
                    color: mutedText,
                  }}
                >
                  UP {uptimeLabel}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
