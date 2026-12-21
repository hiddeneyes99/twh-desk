import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  formatDateBySetting,
  getZonedDate,
  type DateFormatSetting,
} from '../../utils/regional-format';
import type { WatchFont } from './Clock3DWidget';

export type DigitalFaceId =
  | 'hero-hour'
  | 'hero-minute'
  | 'standby'
  | 'oneui'
  | 'glass-pill'
  | 'editorial';

export const DIGITAL_FACES: { id: DigitalFaceId; label: string }[] = [
  { id: 'hero-hour', label: 'Hero Hour' },
  { id: 'hero-minute', label: 'Hero Minute' },
  { id: 'standby', label: 'iOS StandBy' },
  { id: 'oneui', label: 'One UI Stack' },
  { id: 'glass-pill', label: 'Glass Pill' },
  { id: 'editorial', label: 'Editorial' },
];

interface DigitalClockWidgetProps {
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  font?: WatchFont;
  showSeconds?: boolean;
  showDate?: boolean;
  use24Hour?: boolean;
  dateFormat?: DateFormatSetting;
  timezone?: string;
  dialMode?: 'glass' | 'solid';
  dialColor1?: string;
  dialColor2?: string;
  useGradient?: boolean;
}

const FONT_STACK: Record<WatchFont, string> = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  display: "'Mulish', system-ui, sans-serif",
  mono: "'Spline Sans Mono', ui-monospace, monospace",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Mulish', system-ui, sans-serif",
};

function mapStyleToDigitalFace(style?: string): DigitalFaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('hero minute') || s.includes('min')) return 'hero-minute';
  if (s.includes('standby') || s.includes('ios') || s.includes('apple')) {
    return 'standby';
  }
  if (s.includes('one ui') || s.includes('stack') || s.includes('samsung')) {
    return 'oneui';
  }
  if (s.includes('glass') || s.includes('pill')) return 'glass-pill';
  if (s.includes('editorial') || s.includes('minimal') || s.includes('hud')) {
    return 'editorial';
  }
  return 'hero-hour';
}

export function DigitalClockWidget({
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'display',
  showSeconds = true,
  showDate = true,
  use24Hour = false,
  dateFormat = 'DD MMM YYYY',
  timezone,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
}: DigitalClockWidgetProps) {
  const [face, setFace] = useState<DigitalFaceId>(() =>
    mapStyleToDigitalFace(initialStyle)
  );
  const [now, setNow] = useState(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 240 : 330,
    h: compact ? 130 : 170,
  });

  useEffect(() => {
    setFace(mapStyleToDigitalFace(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const zonedNow = getZonedDate(now, timezone);
  const rawHours = zonedNow.getHours();
  const displayHour = use24Hour ? rawHours : rawHours % 12 || 12;
  const hh = String(displayHour).padStart(2, '0');
  const mm = String(zonedNow.getMinutes()).padStart(2, '0');
  const ss = String(zonedNow.getSeconds()).padStart(2, '0');
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const secPct = Math.round((zonedNow.getSeconds() / 60) * 100);

  const dateLine = formatDateBySetting(zonedNow, dateFormat, {
    withWeekday: true,
  });

  const activeFont = FONT_STACK[font] ?? FONT_STACK.display;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? dialColor2 || '#38BDF8' : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const effectiveAccent =
    dialColor1 && dialColor1.toLowerCase() !== '#ffffff' ? dialColor1 : accent;

  // Responsive scale factor based on widget container dimensions
  const baseScale = Math.max(
    0.58,
    Math.min(2.1, Math.min(box.w / 320, box.h / 160))
  );

  // Typography style for digits (Glass translucent vs Solid/Gradient)
  const digitTextStyle: CSSProperties =
    dialMode === 'solid'
      ? useGradient
        ? {
            backgroundImage: `linear-gradient(135deg, ${c1}, ${c2})`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 3px 10px rgba(0,0,0,0.45))',
          }
        : {
            color: c1,
            textShadow: '0 3px 12px rgba(0,0,0,0.5)',
          }
      : isNeutralClear
      ? {
          color: 'rgba(255,255,255,0.84)',
          WebkitTextStroke: '1px rgba(255,255,255,0.35)',
          textShadow: '0 4px 16px rgba(0,0,0,0.42)',
        }
      : useGradient
      ? {
          backgroundImage: `linear-gradient(135deg, ${c1}d9, ${c2}b8)`,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 3px 10px rgba(0,0,0,0.38))',
        }
      : {
          color: `${c1}d9`,
          textShadow: '0 4px 14px rgba(0,0,0,0.42)',
        };

  const glassSurfaceStyle: CSSProperties =
    dialMode === 'solid'
      ? {
          background: useGradient
            ? `linear-gradient(145deg, ${c1}, ${c2})`
            : c1,
          border: '1.5px solid rgba(255,255,255,0.3)',
          boxShadow: '0 6px 16px rgba(0,0,0,0.32)',
        }
      : {
          background: isNeutralClear
            ? 'linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.03))'
            : `linear-gradient(145deg, ${c1}36, ${c2}1a)`,
          border: isNeutralClear
            ? '1.5px solid rgba(255,255,255,0.4)'
            : `1.5px solid ${c1}80`,
          backdropFilter: 'blur(8px) saturate(165%) brightness(1.06)',
          WebkitBackdropFilter: 'blur(8px) saturate(165%) brightness(1.06)',
          boxShadow:
            'inset 0 1.5px 3px rgba(255,255,255,0.5), 0 6px 14px rgba(0,0,0,0.22)',
        };

  const metaFontPx = Math.round(Math.max(10, Math.min(15, 11.5 * baseScale)));

  return (
    <div
      ref={containerRef}
      style={{ fontFamily: activeFont }}
      className="relative flex flex-col items-center justify-center w-full h-full min-w-0 select-none"
    >
      {/* FACE 1: HERO HOUR (Left Hour Big, Right Minute Small) */}
      {face === 'hero-hour' && (
        <div className="flex flex-col items-center justify-center gap-1 w-full">
          <div className="flex items-baseline justify-center gap-2 leading-none tabular-nums">
            <span
              className="font-black tracking-tighter"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(82 * baseScale)}px`,
                lineHeight: 0.88,
              }}
            >
              {hh}
            </span>
            <div className="flex flex-col items-start justify-center gap-0.5">
              <span
                className="font-bold tracking-tight"
                style={{
                  ...digitTextStyle,
                  fontSize: `${Math.round(38 * baseScale)}px`,
                  lineHeight: 0.95,
                  opacity: 0.92,
                }}
              >
                {mm}
              </span>
              {(showSeconds || !use24Hour) && (
                <span
                  className="font-semibold tracking-wider text-cyan-200/90"
                  style={{ fontSize: `${Math.round(11 * baseScale)}px` }}
                >
                  {showSeconds ? `:${ss}` : ''} {!use24Hour ? ampm : ''}
                </span>
              )}
            </div>
          </div>
          {showDate && (
            <div
              className="text-slate-200/90 font-medium tracking-wide truncate max-w-full"
              style={{ fontSize: `${metaFontPx}px` }}
            >
              {dateLine}
            </div>
          )}
        </div>
      )}

      {/* FACE 2: HERO MINUTE (Left Hour Small, Right Minute Big) */}
      {face === 'hero-minute' && (
        <div className="flex flex-col items-center justify-center gap-1 w-full">
          <div className="flex items-baseline justify-center gap-2 leading-none tabular-nums">
            <div className="flex flex-col items-end justify-center gap-0.5">
              <span
                className="font-bold tracking-tight"
                style={{
                  ...digitTextStyle,
                  fontSize: `${Math.round(38 * baseScale)}px`,
                  lineHeight: 0.95,
                  opacity: 0.92,
                }}
              >
                {hh}
              </span>
              {(showSeconds || !use24Hour) && (
                <span
                  className="font-semibold tracking-wider text-cyan-200/90"
                  style={{ fontSize: `${Math.round(11 * baseScale)}px` }}
                >
                  {!use24Hour ? ampm : ''} {showSeconds ? `:${ss}` : ''}
                </span>
              )}
            </div>
            <span
              className="font-black tracking-tighter"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(82 * baseScale)}px`,
                lineHeight: 0.88,
              }}
            >
              {mm}
            </span>
          </div>
          {showDate && (
            <div
              className="text-slate-200/90 font-medium tracking-wide truncate max-w-full"
              style={{ fontSize: `${metaFontPx}px` }}
            >
              {dateLine}
            </div>
          )}
        </div>
      )}

      {/* FACE 3: APPLE iOS STANDBY */}
      {face === 'standby' && (
        <div className="flex flex-col items-center justify-center gap-1.5 w-full">
          <div className="flex items-baseline justify-center leading-none tabular-nums">
            <span
              className="font-extrabold tracking-tight"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(68 * baseScale)}px`,
                lineHeight: 0.9,
              }}
            >
              {hh}:{mm}
            </span>
            {showSeconds && (
              <span
                className="ml-1.5 font-bold"
                style={{
                  color: effectiveAccent,
                  fontSize: `${Math.round(22 * baseScale)}px`,
                }}
              >
                {ss}
              </span>
            )}
          </div>
          {(showDate || !use24Hour) && (
            <div
              className="flex items-center gap-2 text-slate-200/90 font-medium"
              style={{ fontSize: `${metaFontPx}px` }}
            >
              {!use24Hour && (
                <span
                  className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-bold tracking-wider"
                  style={{ color: effectiveAccent }}
                >
                  {ampm}
                </span>
              )}
              {showDate && <span className="truncate">{dateLine}</span>}
            </div>
          )}
        </div>
      )}

      {/* FACE 4: SAMSUNG ONE UI STACK */}
      {face === 'oneui' && (
        <div className="flex items-center justify-center gap-3.5 w-full">
          <div className="flex flex-col items-center leading-none tabular-nums">
            <span
              className="font-black tracking-tight"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(54 * baseScale)}px`,
                lineHeight: 0.88,
              }}
            >
              {hh}
            </span>
            <div
              className="my-1 h-[2px] rounded-full"
              style={{
                width: `${Math.round(44 * baseScale)}px`,
                background: useGradient
                  ? `linear-gradient(90deg, ${c1}, ${c2})`
                  : effectiveAccent,
              }}
            />
            <span
              className="font-extrabold tracking-tight"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(54 * baseScale)}px`,
                lineHeight: 0.88,
                opacity: 0.9,
              }}
            >
              {mm}
            </span>
          </div>
          {(showSeconds || showDate || !use24Hour) && (
            <div className="flex flex-col items-start justify-center gap-1 min-w-0">
              {(showSeconds || !use24Hour) && (
                <div className="flex items-center gap-1.5">
                  {showSeconds && (
                    <span
                      className="font-bold tabular-nums text-cyan-200"
                      style={{ fontSize: `${Math.round(18 * baseScale)}px` }}
                    >
                      :{ss}
                    </span>
                  )}
                  {!use24Hour && (
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/15 text-white"
                    >
                      {ampm}
                    </span>
                  )}
                </div>
              )}
              {showDate && (
                <div
                  className="text-slate-200/90 font-medium leading-snug"
                  style={{ fontSize: `${metaFontPx}px` }}
                >
                  {dateLine}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* FACE 5: ADAPTIVE GLASS PILL SPLIT */}
      {face === 'glass-pill' && (
        <div className="flex flex-col items-center justify-center gap-2 w-full">
          <div className="flex items-center justify-center gap-2 tabular-nums">
            <div
              className="flex items-center justify-center rounded-2xl px-3.5 py-1.5"
              style={glassSurfaceStyle}
            >
              <span
                className="font-black tracking-tight text-white"
                style={{ fontSize: `${Math.round(50 * baseScale)}px`, lineHeight: 1 }}
              >
                {hh}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: effectiveAccent }}
              />
              <span
                className="h-1.5 w-1.5 rounded-full opacity-70"
                style={{ backgroundColor: effectiveAccent }}
              />
            </div>
            <div
              className="flex items-center justify-center rounded-2xl px-3.5 py-1.5"
              style={glassSurfaceStyle}
            >
              <span
                className="font-black tracking-tight text-white"
                style={{ fontSize: `${Math.round(50 * baseScale)}px`, lineHeight: 1 }}
              >
                {mm}
              </span>
            </div>
          </div>
          {(showSeconds || showDate || !use24Hour) && (
            <div
              className="flex items-center gap-2 text-slate-200/90 font-medium"
              style={{ fontSize: `${metaFontPx}px` }}
            >
              {showSeconds && <span className="tabular-nums">:{ss}</span>}
              {!use24Hour && <span>{ampm}</span>}
              {showDate && <span className="truncate">{dateLine}</span>}
            </div>
          )}
        </div>
      )}

      {/* FACE 6: EDITORIAL CONTRAST + SECONDS BAR */}
      {face === 'editorial' && (
        <div className="flex flex-col items-center justify-center gap-1.5 w-full max-w-[92%]">
          <div className="flex items-baseline justify-center gap-1.5 leading-none tabular-nums">
            <span
              className="font-black tracking-tight"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(64 * baseScale)}px`,
                lineHeight: 0.9,
              }}
            >
              {hh}
            </span>
            <span
              className="font-light"
              style={{
                ...digitTextStyle,
                fontSize: `${Math.round(64 * baseScale)}px`,
                lineHeight: 0.9,
                opacity: 0.85,
              }}
            >
              {mm}
            </span>
            {showSeconds && (
              <span
                className="ml-1 font-semibold text-cyan-300"
                style={{ fontSize: `${Math.round(16 * baseScale)}px` }}
              >
                :{ss}
              </span>
            )}
          </div>
          <div className="w-full max-w-[210px] h-1 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${secPct}%`,
                background: useGradient
                  ? `linear-gradient(90deg, ${c1}, ${c2})`
                  : effectiveAccent,
              }}
            />
          </div>
          {(showDate || !use24Hour) && (
            <div
              className="flex items-center gap-2 text-slate-200/90 font-medium"
              style={{ fontSize: `${metaFontPx}px` }}
            >
              {!use24Hour && <span>{ampm}</span>}
              {showDate && <span className="truncate">{dateLine}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
