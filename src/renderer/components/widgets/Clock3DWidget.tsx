import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  formatDateBySetting,
  getZonedDate,
  type DateFormatSetting,
} from '../../utils/regional-format';

export type WatchfaceId =
  | 'fuji'
  | 'liquid'
  | 'obsidian'
  | 'tourbillon'
  | 'aurora'
  | 'minimal'
  | 'orbitron';

export const WATCHFACES: { id: WatchfaceId; label: string }[] = [
  { id: 'fuji', label: 'Mt. Fuji' },
  { id: 'liquid', label: 'Liquid Glass' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'tourbillon', label: 'Tourbillon' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'minimal', label: 'Ceramic' },
  { id: 'orbitron', label: 'Orbitron' },
];

export type WatchFont = 'sans' | 'display' | 'mono' | 'serif' | 'rounded';

interface Clock3DWidgetProps {
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  interactive?: boolean;
  font?: WatchFont;
  showDigitalTime?: boolean;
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

type DayPhase = 'Sunrise' | 'Daylight' | 'Sunset' | 'Night';

interface FujiSkyTheme {
  phase: DayPhase;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fujiBodyTop: string;
  fujiBodyBot: string;
  snowCap: string;
  snowShadow: string;
  mistColor: string;
  lakeTop: string;
  lakeBot: string;
  celColor: string;
  celHalo: string;
  isNight: boolean;
  celX: number;
  celY: number;
}

function computeFujiSky(date: Date): FujiSkyTheme {
  const h = date.getHours() + date.getMinutes() / 60;

  // Sunrise: 05:00 - 07:30 (Makoto Shinkai warm violet-rose-gold dawn)
  if (h >= 5 && h < 7.5) {
    const t = (h - 5) / 2.5;
    return {
      phase: 'Sunrise',
      skyTop: '#1E1B4B',
      skyMid: '#BE185D',
      skyHorizon: '#FBBF24',
      fujiBodyTop: '#4C1D95',
      fujiBodyBot: '#1E1B4B',
      snowCap: '#FDE68A',
      snowShadow: '#C084FC',
      mistColor: 'rgba(253, 224, 71, 0.25)',
      lakeTop: '#7C2D12',
      lakeBot: '#1E1B4B',
      celColor: '#FEF3C7',
      celHalo: 'rgba(251, 191, 36, 0.85)',
      isNight: false,
      celX: 25 + t * 18,
      celY: 58 - t * 22,
    };
  }

  // Daylight: 07:30 - 16:30 (Crisp Japanese azure sky + bright snow peak)
  if (h >= 7.5 && h < 16.5) {
    const t = (h - 7.5) / 9;
    return {
      phase: 'Daylight',
      skyTop: '#0369A1',
      skyMid: '#38BDF8',
      skyHorizon: '#E0F2FE',
      fujiBodyTop: '#334155',
      fujiBodyBot: '#1E293B',
      snowCap: '#FFFFFF',
      snowShadow: '#93C5FD',
      mistColor: 'rgba(255, 255, 255, 0.32)',
      lakeTop: '#0284C7',
      lakeBot: '#0F172A',
      celColor: '#FEF9C3',
      celHalo: 'rgba(253, 224, 71, 0.78)',
      isNight: false,
      celX: 26 + t * 68,
      celY: 18 + Math.pow((t - 0.5) * 2, 2) * 20,
    };
  }

  // Sunset: 16:30 - 19:30 (Anime crimson-indigo twilight)
  if (h >= 16.5 && h < 19.5) {
    const t = (h - 16.5) / 3;
    return {
      phase: 'Sunset',
      skyTop: '#1E1B4B',
      skyMid: '#9D174D',
      skyHorizon: '#FB7185',
      fujiBodyTop: '#3B0764',
      fujiBodyBot: '#0F0720',
      snowCap: '#FECDD3',
      snowShadow: '#A855F7',
      mistColor: 'rgba(251, 113, 133, 0.25)',
      lakeTop: '#881337',
      lakeBot: '#090D1B',
      celColor: '#FFEDD5',
      celHalo: 'rgba(251, 113, 133, 0.85)',
      isNight: false,
      celX: 78 + t * 18,
      celY: 36 + t * 22,
    };
  }

  // Night: 19:30 - 05:00 (Starry obsidian sky + moonlight Mt. Fuji)
  const nt = h >= 19.5 ? (h - 19.5) / 9.5 : (h + 4.5) / 9.5;
  return {
    phase: 'Night',
    skyTop: '#020617',
    skyMid: '#0F172A',
    skyHorizon: '#312E81',
    fujiBodyTop: '#1E1B4B',
    fujiBodyBot: '#090D1A',
    snowCap: '#E0E7FF',
    snowShadow: '#6366F1',
    mistColor: 'rgba(165, 180, 252, 0.16)',
    lakeTop: '#1E1B4B',
    lakeBot: '#020617',
    celColor: '#F8FAFC',
    celHalo: 'rgba(196, 181, 253, 0.7)',
    isNight: true,
    celX: 28 + nt * 64,
    celY: 20 + Math.pow((nt - 0.5) * 2, 2) * 18,
  };
}

function mapStyleToWatchface(style?: string): WatchfaceId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('liquid') || s.includes('glass')) return 'liquid';
  if (s.includes('obsidian')) return 'obsidian';
  if (s.includes('tourbillon') || s.includes('cyber') || s.includes('hud')) {
    return 'tourbillon';
  }
  if (s.includes('aurora')) return 'aurora';
  if (s.includes('ceramic') || s.includes('minimal')) return 'minimal';
  if (s.includes('orbit') || s.includes('midnight')) return 'orbitron';
  return 'fuji';
}

function renderLiquidDigitShapes(digit: string) {
  switch (digit) {
    case '0':
      return (
        <path
          fillRule="evenodd"
          d="M22,3 C33,3 40,10 40,21 L40,29 C40,40 33,47 22,47 C11,47 4,40 4,29 L4,21 C4,10 11,3 22,3 Z M22,14 C17.5,14 15,16.8 15,21.5 L15,28.5 C15,33.2 17.5,36 22,36 C26.5,36 29,33.2 29,28.5 L29,21.5 C29,16.8 26.5,14 22,14 Z"
        />
      );
    case '1':
      return (
        <>
          <circle cx="11.5" cy="14" r="6.5" />
          <rect x="21.5" y="3" width="14.5" height="44" rx="7.25" />
        </>
      );
    case '2':
      return (
        <path d="M8,16 C8,8 14.5,3 23.5,3 C32.5,3 38.5,8.5 38.5,16 C38.5,22.5 34.5,26.5 25.5,32.5 L21,35.5 L35,35.5 C38,35.5 40,38 40,41 C40,44.5 37.5,47 34,47 L9.5,47 C6,47 4,44.5 4,41 C4,37.5 6.5,34 12.5,29.8 L22,23.2 C25.5,20.8 27,18.8 27,16.2 C27,13.8 25,12.5 22.5,12.5 C19.8,12.5 18,14 17.5,16.5 C17,19 14.5,20.5 12,20 C9.5,19.5 8,18 8,16 Z" />
      );
    case '3':
      return (
        <path d="M10,9 C10,5.5 13,3 17,3 L25,3 C33,3 38.5,7.8 38.5,15 C38.5,19.5 36,22.8 32,24.5 C36.5,26.2 39.5,30 39.5,35 C39.5,42.2 33.5,47 24.5,47 L15.5,47 C11.5,47 8.5,44.5 8.5,41 C8.5,37.8 11,35.8 14.5,35.8 L23.5,35.8 C26.8,35.8 28.5,34.4 28.5,32.2 C28.5,30 26.5,28.8 22.5,28.8 L19.5,28.8 C16.5,28.8 14.5,27 14.5,24.5 C14.5,22 16.5,20.2 19.5,20.2 L22,20.2 C25.5,20.2 27.5,18.8 27.5,16.6 C27.5,14.5 25.8,13.2 23,13.2 L16,13.2 C12.5,13.2 10,11.8 10,9 Z" />
      );
    case '4':
      return (
        <path
          fillRule="evenodd"
          d="M23,3 C27.5,3 31,4.5 34,8 L34,29 L37,29 C39.5,29 41,31 41,33.5 C41,36 39.5,38 37,38 L34,38 L34,42 C34,45 31.5,47 28.5,47 C25.5,47 23,45 23,42 L23,38 L8,38 C4.5,38 3,35.5 3,32 C3,29.5 4.2,27 6.5,24 L19.5,5.5 C20.8,3.8 21.8,3 23,3 Z M23,17 L14.5,29 L23,29 Z"
        />
      );
    case '5':
      return (
        <path d="M13.5,3 L34,3 C37.2,3 39.5,5 39.5,8 C39.5,11 37.2,13 34,13 L18.5,13 L17.8,19.5 C19.8,18.5 22.2,18 24.8,18 C33.5,18 39.5,23.8 39.5,32.5 C39.5,41.5 32.8,47 22.5,47 C14.5,47 8.5,43 8.5,38.5 C8.5,35.5 10.8,33.5 14,33.5 C16.8,33.5 18.5,36.2 22.5,36.2 C26.5,36.2 28.8,34.4 28.8,31.5 C28.8,28.5 26.2,26.8 22.2,26.8 C19.5,26.8 17.5,27.8 15.5,28.8 C12.5,30 8,28 8.5,23.5 L10,7.5 C10.3,4.8 11.5,3 13.5,3 Z" />
      );
    case '6':
      return (
        <path
          fillRule="evenodd"
          d="M25.5,3 C30.5,3 35,5 35,8.5 C35,11.5 32.5,13.5 29.5,13.5 C26.5,13.5 24.5,12.5 22.5,12.5 C17.8,12.5 15,16.2 14.5,22.2 C16.8,19.8 20.2,18.5 24.2,18.5 C33.2,18.5 39.5,24.2 39.5,32.8 C39.5,41.5 32.5,47 22.2,47 C11.5,47 5,40.5 5,27.5 C5,12 12.8,3 25.5,3 Z M22.2,27.5 C18.2,27.5 15.5,29.8 15.5,33 C15.5,36.2 18.2,38.2 22.2,38.2 C26.2,38.2 28.8,36.2 28.8,33 C28.8,29.8 26.2,27.5 22.2,27.5 Z"
        />
      );
    case '7':
      return (
        <path d="M9.5,3 L34.5,3 C38,3 40,5.2 40,8.2 C40,10.2 39,12.2 37.5,15 L23.5,43.5 C22.2,46 20,47 17.5,47 C14,47 11.8,44.5 13.2,41 L26.2,13.5 L9.5,13.5 C6.2,13.5 4,11.2 4,8.2 C4,5.2 6.2,3 9.5,3 Z" />
      );
    case '8':
      return (
        <path
          fillRule="evenodd"
          d="M22,3 C31.5,3 37.5,8 37.5,15 C37.5,19.2 35.2,22.2 31.8,24 C36.2,26 39.5,29.8 39.5,35 C39.5,42.5 32.5,47 22,47 C11.5,47 4.5,42.5 4.5,35 C4.5,29.8 7.8,26 12.2,24 C8.8,22.2 6.5,19.2 6.5,15 C6.5,8 12.5,3 22,3 Z M22,11.2 C18.5,11.2 16.5,12.8 16.5,15.2 C16.5,17.6 18.5,19.2 22,19.2 C25.5,19.2 27.5,17.6 27.5,15.2 C27.5,12.8 25.5,11.2 22,11.2 Z M22,27.8 C17.8,27.8 15.2,30 15.2,33.5 C15.2,37 17.8,38.8 22,38.8 C26.2,38.8 28.8,37 28.8,33.5 C28.8,30 26.2,27.8 22,27.8 Z"
        />
      );
    case '9':
    default:
      return (
        <path
          fillRule="evenodd"
          d="M21.8,3 C32.5,3 39,9.5 39,22.5 C39,38 31.2,47 18.5,47 C13.5,47 9,45 9,41.5 C9,38.5 11.5,36.5 14.5,36.5 C17.5,36.5 19.5,37.5 21.5,37.5 C26.2,37.5 29,33.8 29.5,27.8 C27.2,30.2 23.8,31.5 19.8,31.5 C10.8,31.5 4.5,25.8 4.5,17.2 C4.5,8.5 11.5,3 21.8,3 Z M21.8,11.8 C17.8,11.8 15.2,13.8 15.2,17 C15.2,20.2 17.8,22.5 21.8,22.5 C25.8,22.5 28.5,20.2 28.5,17 C28.5,13.8 25.8,11.8 21.8,11.8 Z"
        />
      );
  }
}

const NUMERALS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const STAR_COORDS = [
  { x: 24, y: 22, r: 0.9 },
  { x: 38, y: 15, r: 1.1 },
  { x: 52, y: 25, r: 0.7 },
  { x: 68, y: 17, r: 1.2 },
  { x: 85, y: 24, r: 0.8 },
  { x: 96, y: 36, r: 0.9 },
  { x: 20, y: 38, r: 0.7 },
  { x: 78, y: 38, r: 1.0 },
  { x: 44, y: 34, r: 0.6 },
];

export function Clock3DWidget({
  initialStyle,
  accent = '#7545F5',
  compact = false,
  font = 'sans',
  showDigitalTime = true,
  showDate = true,
  use24Hour = false,
  dateFormat = 'DD MMM YYYY',
  timezone,
  dialMode = 'glass',
  dialColor1,
  dialColor2,
  useGradient = false,
}: Clock3DWidgetProps) {
  const activeFontFamily = FONT_STACK[font] ?? FONT_STACK.sans;
  const effectiveAccent = dialColor1 && dialColor1.toLowerCase() !== '#ffffff' ? dialColor1 : accent;
  const c1 = dialColor1 || '#FFFFFF';
  const c2 = useGradient ? (dialColor2 || '#38BDF8') : c1;
  const isNeutralClear =
    dialMode === 'glass' &&
    (!dialColor1 || dialColor1.toLowerCase() === '#ffffff') &&
    !useGradient;
  const uid = useId().replace(/:/g, '');
  const [watchface, setWatchface] = useState<WatchfaceId>(() =>
    mapStyleToWatchface(initialStyle)
  );
  const [now, setNow] = useState(() => new Date());

  const containerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({
    w: compact ? 220 : 310,
    h: compact ? 190 : 200,
  });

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
    setWatchface(mapStyleToWatchface(initialStyle));
  }, [initialStyle]);

  // 1s tick instead of 60fps requestAnimationFrame to keep idle CPU near 0%
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const zonedNow = useMemo(
    () => getZonedDate(now, timezone),
    [now, timezone]
  );

  const sky = useMemo(
    () => computeFujiSky(zonedNow),
    [zonedNow.getHours(), zonedNow.getMinutes()]
  );

  const seconds = zonedNow.getSeconds() + zonedNow.getMilliseconds() / 1000;
  const minutes = zonedNow.getMinutes() + seconds / 60;
  const hours = (zonedNow.getHours() % 12) + minutes / 60;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6;
  const hourDeg = hours * 30;
  const gearDeg = (seconds * 12) % 360;

  const rawHours = zonedNow.getHours();
  const displayHour = use24Hour ? rawHours : rawHours % 12 || 12;
  const timeStr = `${String(displayHour).padStart(2, '0')}:${String(
    zonedNow.getMinutes()
  ).padStart(2, '0')}`;
  const secStr = String(zonedNow.getSeconds()).padStart(2, '0');
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const hasReadout = showDigitalTime || showDate;
  const dayNum = zonedNow.getDate();
  const formattedDateLine = formatDateBySetting(zonedNow, dateFormat, {
    withWeekday: true,
  });
  const dayProgressPct = Math.round(
    ((zonedNow.getHours() * 60 + zonedNow.getMinutes()) / 1440) * 100
  );

  const isStacked = hasReadout && (box.w < 230 || box.h > box.w * 1.25);
  const dialPx = Math.round(
    !hasReadout
      ? Math.max(96, Math.min(box.w - 16, box.h - 16, 230))
      : isStacked
      ? Math.max(88, Math.min(box.w - 16, Math.max(100, box.h - 72), 200))
      : Math.max(104, Math.min(box.w * 0.44, Math.max(116, box.h - 16), 210))
  );
  const scale = dialPx / 148;
  const timeFontPx = Math.round(Math.max(17, Math.min(34, 24 * scale)));
  const secFontPx = Math.round(Math.max(10, Math.min(18, 12.5 * scale)));
  const dateFontPx = Math.round(Math.max(10, Math.min(15, 11.5 * scale)));
  const dialStyle: CSSProperties = { width: `${dialPx}px`, height: `${dialPx}px` };

  return (
    <div
      ref={containerRef}
      className="relative flex items-center justify-center w-full h-full min-w-0 bg-transparent"
    >
      <div
        className={`flex items-center justify-center ${
          isStacked ? 'flex-col gap-2 text-center' : 'flex-row gap-4 text-left'
        } min-w-0 w-full`}
      >
        {/* WATCHFACE 1: ANIME MT. FUJI SKY + LAKE REFLECTION */}
        {watchface === 'fuji' && (
          <div
            className="relative rounded-full shrink-0 p-[5px]"
            style={{
              ...dialStyle,
              background: `conic-gradient(from 215deg, #475569, #F8FAFC 18%, #1E293B 42%, ${accent} 65%, #36C5F0 82%, #0F172A 94%, #475569)`,
              boxShadow:
                '0 6px 14px rgba(0,0,0,0.55), inset 0 2px 3px rgba(255,255,255,0.4)',
            }}
          >
            <div
              className="relative w-full h-full rounded-full overflow-hidden border border-white/25"
              style={{ boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.65)' }}
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <defs>
                  <linearGradient id={`${uid}-fsky`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sky.skyTop} />
                    <stop offset="55%" stopColor={sky.skyMid} />
                    <stop offset="100%" stopColor={sky.skyHorizon} />
                  </linearGradient>
                  <linearGradient id={`${uid}-fbody`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sky.fujiBodyTop} />
                    <stop offset="100%" stopColor={sky.fujiBodyBot} />
                  </linearGradient>
                  <linearGradient id={`${uid}-flake`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={sky.lakeTop} />
                    <stop offset="100%" stopColor={sky.lakeBot} />
                  </linearGradient>
                  <radialGradient id={`${uid}-fhalo`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={sky.celHalo} />
                    <stop offset="100%" stopColor="transparent" />
                  </radialGradient>
                  <clipPath id={`${uid}-fclip`}>
                    <circle cx="60" cy="60" r="59" />
                  </clipPath>
                </defs>

                <g clipPath={`url(#${uid}-fclip)`}>
                  {/* Anime Sky */}
                  <rect x="0" y="0" width="120" height="86" fill={`url(#${uid}-fsky)`} />

                  {/* Stars & Shooting Star at Night */}
                  {sky.isNight && (
                    <>
                      {STAR_COORDS.map((st, idx) => (
                        <circle
                          key={idx}
                          cx={st.x}
                          cy={st.y}
                          r={st.r}
                          fill="#FFFFFF"
                          opacity={0.85}
                        />
                      ))}
                      <line
                        x1="28"
                        y1="26"
                        x2="44"
                        y2="18"
                        stroke="#E0F2FE"
                        strokeWidth="0.9"
                        strokeLinecap="round"
                        opacity="0.7"
                      />
                    </>
                  )}

                  {/* Sun / Moon + Corona */}
                  <circle cx={sky.celX} cy={sky.celY} r="20" fill={`url(#${uid}-fhalo)`} />
                  <circle
                    cx={sky.celX}
                    cy={sky.celY}
                    r={sky.isNight ? '6.2' : '7.5'}
                    fill={sky.celColor}
                  />
                  {sky.isNight && (
                    <circle
                      cx={sky.celX - 2.2}
                      cy={sky.celY - 1.5}
                      r="5.2"
                      fill={sky.skyTop}
                      opacity="0.45"
                    />
                  )}

                  {/* Distant Side Ridges */}
                  <path
                    d="M0,84 L16,71 L35,79 L48,74 L120,84 L0,84 Z"
                    fill={sky.fujiBodyTop}
                    opacity="0.55"
                  />

                  {/* Iconic Mt. Fuji Silhouette */}
                  <path
                    d="M8,84 Q34,74 52,48 L68,48 Q86,74 112,84 Z"
                    fill={`url(#${uid}-fbody)`}
                  />
                  {/* Snow-capped Mt. Fuji Peak (left lit + right shadow) */}
                  <path
                    d="M52,48 L60,48 L63,58 L57,55 L52,61 L48,57 L43,60 Q48,54 52,48 Z"
                    fill={sky.snowCap}
                  />
                  <path
                    d="M60,48 L68,48 Q72,54 77,60 L71,57 L66,61 L63,58 Z"
                    fill={sky.snowShadow}
                    opacity="0.9"
                  />

                  {/* Drifting Mist at Mt. Fuji Base */}
                  <ellipse cx="42" cy="81" rx="26" ry="3.5" fill={sky.mistColor} />
                  <ellipse cx="82" cy="82" rx="22" ry="3" fill={sky.mistColor} />

                  {/* Lake Kawaguchiko Water + Inverted Fuji & Sun/Moon Shimmer */}
                  <rect x="0" y="84" width="120" height="36" fill={`url(#${uid}-flake)`} />
                  <path
                    d="M20,84 L100,84 Q80,96 60,104 Q40,96 20,84 Z"
                    fill={sky.fujiBodyBot}
                    opacity="0.48"
                  />
                  {/* Shimmering Water Ripples */}
                  <line x1={sky.celX - 7} y1="88" x2={sky.celX + 7} y2="88" stroke={sky.celColor} strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
                  <line x1={sky.celX - 5} y1="92" x2={sky.celX + 5} y2="92" stroke={sky.celColor} strokeWidth="1" opacity="0.5" strokeLinecap="round" />
                  <line x1={sky.celX - 3} y1="96" x2={sky.celX + 3} y2="96" stroke={sky.celColor} strokeWidth="0.8" opacity="0.35" strokeLinecap="round" />

                  {/* Foreground Pine Silhouette */}
                  <path
                    d="M0,120 L0,96 L6,90 L12,98 L19,92 L26,103 L120,120 Z"
                    fill="#040712"
                    opacity="0.85"
                  />
                </g>

                {/* 60 Minute Ticks + 1-12 Numerals */}
                {Array.from({ length: 60 }, (_, i) => {
                  const isH = i % 5 === 0;
                  return (
                    <line
                      key={i}
                      x1="60"
                      y1="3.5"
                      x2="60"
                      y2={isH ? '7.5' : '5.5'}
                      stroke={isH ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
                      strokeWidth={isH ? '1.4' : '0.7'}
                      strokeLinecap="round"
                      transform={`rotate(${i * 6} 60 60)`}
                    />
                  );
                })}
                {NUMERALS.map((num, idx) => {
                  const rad = ((idx * 30 - 90) * Math.PI) / 180;
                  return (
                    <text
                      key={num}
                      x={60 + Math.cos(rad) * 44.5}
                      y={60 + Math.sin(rad) * 44.5 + 3}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="8.5"
                      fontWeight="800"
                      fontFamily={activeFontFamily}
                      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                    >
                      {num}
                    </text>
                  );
                })}

                {/* Hands */}
                <g transform={`rotate(${hourDeg} 60 60)`}>
                  <polygon points="57.6,65 58.6,31 61.4,31 62.4,65" fill="#FFFFFF" />
                </g>
                <g transform={`rotate(${minDeg} 60 60)`}>
                  <polygon points="58.4,67 59.1,19 60.9,19 61.6,67" fill="#E2E8F0" />
                </g>
                <g transform={`rotate(${secDeg} 60 60)`}>
                  <line x1="60" y1="72" x2="60" y2="13" stroke="#36C5F0" strokeWidth="1.4" strokeLinecap="round" />
                </g>
                <circle cx="60" cy="60" r="4.2" fill={effectiveAccent} stroke="#FFFFFF" strokeWidth="1.4" />
              </svg>
              <div
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'linear-gradient(150deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 40%, transparent 56%)',
                }}
              />
            </div>
          </div>
        )}

        {/* WATCHFACE 2: ADAPTIVE TRANSPARENT LIQUID GLASS / SOLID 2x2 */}
        {watchface === 'liquid' && (
          <div
            className="relative shrink-0 p-2"
            style={{
              ...dialStyle,
              borderRadius: '28%',
              background:
                dialMode === 'solid'
                  ? useGradient
                    ? `linear-gradient(145deg, ${c1}, ${c2})`
                    : c1
                  : isNeutralClear
                  ? 'linear-gradient(145deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 55%, rgba(255,255,255,0.10) 100%)'
                  : `linear-gradient(145deg, ${c1}38 0%, ${c2}1c 100%)`,
              border:
                dialMode === 'solid'
                  ? '1.5px solid rgba(255,255,255,0.35)'
                  : isNeutralClear
                  ? '1.5px solid rgba(255,255,255,0.42)'
                  : `1.5px solid ${c1}88`,
              boxShadow:
                dialMode === 'solid'
                  ? 'inset 0 1.5px 3px rgba(255,255,255,0.45), 0 6px 14px rgba(0,0,0,0.35)'
                  : 'inset 0 1.5px 3px rgba(255,255,255,0.6), inset 0 -3px 8px rgba(255,255,255,0.16), 0 6px 14px rgba(0,0,0,0.24)',
              backdropFilter:
                dialMode === 'glass'
                  ? 'blur(8px) saturate(165%) brightness(1.06)'
                  : undefined,
              WebkitBackdropFilter:
                dialMode === 'glass'
                  ? 'blur(8px) saturate(165%) brightness(1.06)'
                  : undefined,
            }}
          >
            <svg viewBox="0 0 100 108" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id={`${uid}-liq-fill`} x1="0%" y1="0%" x2="100%" y2="100%">
                  {dialMode === 'solid' ? (
                    <>
                      <stop offset="0%" stopColor="rgba(255,255,255,0.94)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.74)" />
                    </>
                  ) : isNeutralClear ? (
                    <>
                      <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
                      <stop offset="48%" stopColor="rgba(255,255,255,0.08)" />
                      <stop offset="100%" stopColor="rgba(255,255,255,0.24)" />
                    </>
                  ) : (
                    <>
                      <stop offset="0%" stopColor={c1} stopOpacity="0.46" />
                      <stop offset="50%" stopColor={c2} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={c1} stopOpacity="0.38" />
                    </>
                  )}
                </linearGradient>
                <linearGradient id={`${uid}-liq-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.95)" />
                  <stop offset="50%" stopColor={isNeutralClear ? 'rgba(255,255,255,0.45)' : c1} stopOpacity="0.65" />
                  <stop offset="100%" stopColor={isNeutralClear ? 'rgba(255,255,255,0.85)' : c2} stopOpacity="0.9" />
                </linearGradient>
                <filter id={`${uid}-liq-shadow`} x="-15%" y="-15%" width="130%" height="130%">
                  <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" floodColor="#000000" floodOpacity="0.45" />
                </filter>
              </defs>

              {/* Subtle top-left specular glass reflection */}
              <ellipse
                cx="30"
                cy="12"
                rx="22"
                ry="5"
                fill="rgba(255,255,255,0.18)"
              />

              {/* 2x2 Clear Refractive Liquid-Glass / Solid Digits (HH over MM) */}
              {[
                { ch: timeStr[0] ?? '1', x: 4, y: 3 },
                { ch: timeStr[1] ?? '2', x: 52, y: 3 },
                { ch: timeStr[3] ?? '0', x: 4, y: 55 },
                { ch: timeStr[4] ?? '0', x: 52, y: 55 },
              ].map((cell, idx) => (
                <g
                  key={idx}
                  transform={`translate(${cell.x}, ${cell.y})`}
                  fill={`url(#${uid}-liq-fill)`}
                  stroke={`url(#${uid}-liq-rim)`}
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                  filter={`url(#${uid}-liq-shadow)`}
                >
                  {renderLiquidDigitShapes(cell.ch)}
                </g>
              ))}
            </svg>
          </div>
        )}

        {/* WATCHFACE 3: CHRONO OBSIDIAN */}
        {watchface === 'obsidian' && (
          <div
            className="relative rounded-full shrink-0 p-[5px]"
            style={{
              ...dialStyle,
              background:
                'conic-gradient(from 215deg, #475569, #E2E8F0 18%, #1E293B 40%, #7545F5 62%, #36C5F0 78%, #0F172A 92%, #475569)',
              boxShadow: '0 6px 14px rgba(0,0,0,0.55)',
            }}
          >
            <div
              className="relative w-full h-full rounded-full overflow-hidden border border-white/15"
              style={{
                background: 'radial-gradient(circle at 32% 28%, #1E294B 0%, #0B1124 62%, #050814 100%)',
                boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.85)',
              }}
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {Array.from({ length: 60 }, (_, i) => (
                  <line
                    key={i}
                    x1="60"
                    y1={i % 5 === 0 ? '6' : '8'}
                    x2="60"
                    y2={i % 5 === 0 ? '13' : '10.5'}
                    stroke={i % 5 === 0 ? '#E2E8F0' : 'rgba(148,163,184,0.4)'}
                    strokeWidth={i % 5 === 0 ? '2' : '0.8'}
                    transform={`rotate(${i * 6} 60 60)`}
                  />
                ))}
                <rect x="77" y="54" width="18" height="12" rx="2.5" fill="#0F172A" stroke="#36C5F0" strokeOpacity="0.55" strokeWidth="0.9" />
                <text x="86" y="62.5" textAnchor="middle" fill="#F8FAFC" fontSize="7.5" fontWeight="700" fontFamily={activeFontFamily}>{dayNum}</text>
                <g transform={`rotate(${hourDeg} 60 60)`}><polygon points="57.6,65 58.6,30 61.4,30 62.4,65" fill="#F8FAFC" /></g>
                <g transform={`rotate(${minDeg} 60 60)`}><polygon points="58.3,67 59.1,19 60.9,19 61.7,67" fill="#C4B5FD" /></g>
                <g transform={`rotate(${secDeg} 60 60)`}><line x1="60" y1="72" x2="60" y2="14" stroke="#36C5F0" strokeWidth="1.4" strokeLinecap="round" /></g>
                <circle cx="60" cy="60" r="4.5" fill={accent} stroke="#36C5F0" strokeWidth="1.4" />
              </svg>
            </div>
          </div>
        )}

        {/* WATCHFACE 3: CYBER TOURBILLON */}
        {watchface === 'tourbillon' && (
          <div
            className="relative rounded-full shrink-0 p-[4px]"
            style={{
              ...dialStyle,
              background: 'conic-gradient(from 90deg, #0EA5E9, #7545F5, #06B6D4, #3B0764, #0EA5E9)',
              boxShadow: '0 6px 14px rgba(0,0,0,0.55)',
            }}
          >
            <div className="relative w-full h-full rounded-full bg-[#050A18] overflow-hidden">
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <circle cx="60" cy="60" r="53" fill="none" stroke="#36C5F0" strokeOpacity="0.35" strokeDasharray="3 3" strokeWidth="1.5" />
                <g transform={`rotate(${gearDeg} 60 60)`} opacity="0.48">
                  <circle cx="60" cy="60" r="26" fill="none" stroke="#A78BFA" strokeWidth="2.5" strokeDasharray="6 4" />
                  <line x1="34" y1="60" x2="86" y2="60" stroke="#7545F5" strokeWidth="1.8" />
                  <line x1="60" y1="34" x2="60" y2="86" stroke="#7545F5" strokeWidth="1.8" />
                </g>
                <g transform={`rotate(${-gearDeg * 1.5} 60 79)`} opacity="0.6">
                  <circle cx="60" cy="79" r="11" fill="none" stroke="#36C5F0" strokeWidth="2" strokeDasharray="3 2.5" />
                </g>
                <g transform={`rotate(${hourDeg} 60 60)`}><polygon points="57.5,64 59,30 61,30 62.5,64" fill="#E0F2FE" /></g>
                <g transform={`rotate(${minDeg} 60 60)`}><polygon points="58.4,66 59.3,18 60.7,18 61.6,66" fill="#36C5F0" /></g>
                <g transform={`rotate(${secDeg} 60 60)`}><line x1="60" y1="73" x2="60" y2="12" stroke="#F472B6" strokeWidth="1.5" strokeLinecap="round" /></g>
                <circle cx="60" cy="60" r="4.5" fill="#0EA5E9" stroke="#F8FAFC" strokeWidth="1.2" />
              </svg>
            </div>
          </div>
        )}

        {/* WATCHFACE 4: AURORA FROSTED */}
        {watchface === 'aurora' && (
          <div
            className="relative rounded-full shrink-0 p-[4px]"
            style={{
              ...dialStyle,
              background: 'linear-gradient(135deg, rgba(167,139,250,0.8), rgba(54,197,240,0.8))',
              boxShadow: '0 6px 14px rgba(0,0,0,0.55)',
            }}
          >
            <div
              className="relative w-full h-full rounded-full overflow-hidden"
              style={{
                background: 'radial-gradient(circle at 25% 20%, rgba(167,139,250,0.28), rgba(15,23,42,0.92) 70%)',
              }}
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3.5" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="#36C5F0" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(dayProgressPct / 100) * 326.7} 326.7`} transform="rotate(-90 60 60)" />
                <g transform={`rotate(${hourDeg} 60 60)`}><line x1="60" y1="64" x2="60" y2="33" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" /></g>
                <g transform={`rotate(${minDeg} 60 60)`}><line x1="60" y1="66" x2="60" y2="21" stroke="#DDD6FE" strokeWidth="2.8" strokeLinecap="round" /></g>
                <g transform={`rotate(${secDeg} 60 60)`}><line x1="60" y1="70" x2="60" y2="16" stroke="#36C5F0" strokeWidth="1.4" strokeLinecap="round" /></g>
                <circle cx="60" cy="60" r="4" fill="#FFFFFF" />
              </svg>
            </div>
          </div>
        )}

        {/* WATCHFACE 5: CERAMIC MINIMAL */}
        {watchface === 'minimal' && (
          <div
            className="relative rounded-full shrink-0 p-[6px]"
            style={{
              ...dialStyle,
              background: 'linear-gradient(145deg, #27272A, #09090B)',
              boxShadow: '0 6px 14px rgba(0,0,0,0.55)',
            }}
          >
            <div className="relative w-full h-full rounded-full bg-[#11131C] border border-white/10">
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {Array.from({ length: 12 }, (_, i) => (
                  <line key={i} x1="60" y1="8" x2="60" y2="15" stroke={i % 3 === 0 ? '#F8FAFC' : '#64748B'} strokeWidth={i % 3 === 0 ? '2.6' : '1.4'} transform={`rotate(${i * 30} 60 60)`} />
                ))}
                <text x="60" y="27" textAnchor="middle" fill="#F8FAFC" fontSize="9" fontWeight="800" fontFamily={activeFontFamily}>12</text>
                <text x="98" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700" fontFamily={activeFontFamily}>3</text>
                <text x="60" y="100" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700" fontFamily={activeFontFamily}>6</text>
                <text x="22" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700" fontFamily={activeFontFamily}>9</text>
                <g transform={`rotate(${hourDeg} 60 60)`}><line x1="60" y1="64" x2="60" y2="34" stroke="#F8FAFC" strokeWidth="4.4" strokeLinecap="round" /></g>
                <g transform={`rotate(${minDeg} 60 60)`}><line x1="60" y1="66" x2="60" y2="20" stroke="#CBD5E1" strokeWidth="2.6" strokeLinecap="round" /></g>
                <g transform={`rotate(${secDeg} 60 60)`}><line x1="60" y1="72" x2="60" y2="15" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" /></g>
                <circle cx="60" cy="60" r="4" fill="#F59E0B" />
              </svg>
            </div>
          </div>
        )}

        {/* WATCHFACE 6: ORBITRON RINGS */}
        {watchface === 'orbitron' && (
          <div
            className="relative rounded-full shrink-0 p-[4px]"
            style={{
              ...dialStyle,
              background: 'radial-gradient(circle at 30% 30%, #3B0764, #050814 80%)',
              boxShadow: '0 6px 14px rgba(0,0,0,0.55)',
              border: '1px solid rgba(167,139,250,0.45)',
            }}
          >
            <svg viewBox="0 0 120 120" className="w-full h-full">
              <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(167,139,250,0.22)" strokeWidth="4" />
              <circle cx="60" cy="60" r="52" fill="none" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(minutes / 60) * 326.7} 326.7`} transform="rotate(-90 60 60)" />
              <circle cx="60" cy="60" r="39" fill="none" stroke="rgba(54,197,240,0.2)" strokeWidth="4" />
              <circle cx="60" cy="60" r="39" fill="none" stroke="#36C5F0" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(hours / 12) * 245} 245`} transform="rotate(-90 60 60)" />
              <g transform={`rotate(${secDeg} 60 60)`}>
                <circle cx="60" cy="8" r="4.2" fill="#36C5F0" />
                <circle cx="60" cy="8" r="2" fill="#FFFFFF" />
              </g>
              <text x="60" y="58" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="800" fontFamily={activeFontFamily}>{timeStr}</text>
              <text x="60" y="70" textAnchor="middle" fill="#36C5F0" fontSize="8" fontWeight="700" fontFamily={activeFontFamily}>:{secStr} {ampm}</text>
            </svg>
          </div>
        )}

        {/* Live Digital Readout & Full Date (Configurable via Customize) */}
        {hasReadout && (
          <div
            className={`flex flex-col gap-1 min-w-0 ${
              isStacked ? 'items-center w-full' : 'items-start flex-1'
            }`}
            style={{ fontFamily: activeFontFamily }}
          >
            {watchface === 'fuji' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-cyan-200 max-w-full truncate">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: sky.celColor }} />
                {sky.phase}
              </span>
            )}
            {showDigitalTime && (
              <div
                className="font-bold tracking-tight text-white tabular-nums leading-none whitespace-nowrap"
                style={{ fontSize: `${timeFontPx}px`, fontFamily: activeFontFamily }}
              >
                {timeStr}
                <span className="text-cyan-300" style={{ fontSize: `${secFontPx}px` }}>
                  :{secStr}
                </span>
                {!use24Hour && (
                  <span
                    className="ml-1.5 font-semibold text-slate-300 align-middle"
                    style={{ fontSize: `${Math.max(9, secFontPx - 1)}px` }}
                  >
                    {ampm}
                  </span>
                )}
              </div>
            )}
            {showDate && (
              <div
                className="text-slate-300 leading-tight break-words max-w-full"
                style={{ fontSize: `${dateFontPx}px`, fontFamily: activeFontFamily }}
              >
                {formattedDateLine}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
