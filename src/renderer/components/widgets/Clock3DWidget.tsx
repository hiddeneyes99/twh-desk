import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';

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

interface Clock3DWidgetProps {
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  interactive?: boolean;
}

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
        <>
          <rect x="4" y="3" width="36" height="44" rx="18" />
        </>
      );
    case '1':
      return (
        <>
          <circle cx="11" cy="14" r="7.5" />
          <rect x="22" y="3" width="16" height="44" rx="8" />
        </>
      );
    case '2':
      return (
        <>
          <path d="M8,17 C8,7 16,3 24,3 C33,3 39,9 39,17 C39,25 32,29 22,34 L39,34 C41,34 41,47 39,47 L8,47 C5,47 5,36 12,31 C20,25 25,22 25,17 C25,14 22,13 19,13 C16,13 13,15 12,18 Z" />
        </>
      );
    case '3':
      return (
        <>
          <rect x="8" y="3" width="31" height="20" rx="10" />
          <rect x="8" y="27" width="31" height="20" rx="10" />
          <circle cx="33" cy="25" r="7" />
        </>
      );
    case '4':
      return (
        <>
          <rect x="5" y="4" width="14" height="28" rx="7" />
          <rect x="25" y="3" width="14" height="44" rx="7" />
          <rect x="5" y="24" width="34" height="11" rx="5.5" />
        </>
      );
    case '5':
      return (
        <>
          <rect x="7" y="3" width="31" height="12" rx="6" />
          <rect x="7" y="3" width="13" height="24" rx="6.5" />
          <rect x="7" y="22" width="32" height="25" rx="12.5" />
        </>
      );
    case '6':
      return (
        <>
          <circle cx="28" cy="10" r="7" />
          <rect x="6" y="4" width="14" height="39" rx="7" />
          <rect x="6" y="21" width="33" height="26" rx="13" />
        </>
      );
    case '7':
      return (
        <>
          <rect x="5" y="3" width="34" height="13" rx="6.5" />
          <path d="M26,12 L39,12 L25,47 L11,47 Z" />
        </>
      );
    case '8':
      return (
        <>
          <rect x="7" y="3" width="30" height="21" rx="10.5" />
          <rect x="5" y="24" width="34" height="23" rx="11.5" />
        </>
      );
    case '9':
    default:
      return (
        <>
          <path d="M5,16 C5,7 11,3 18,3 C22,3 24,5 24,10 L24,25 C24,29 21,31 16,31 C9,31 5,25 5,16 Z" />
          <rect x="27" y="3" width="13" height="44" rx="6.5" />
          <circle cx="14" cy="40" r="7" />
        </>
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
}: Clock3DWidgetProps) {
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

  const sky = useMemo(
    () => computeFujiSky(now),
    [now.getHours(), now.getMinutes()]
  );

  const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6;
  const hourDeg = hours * 30;
  const gearDeg = (seconds * 12) % 360;

  const h12 = now.getHours() % 12 || 12;
  const timeStr = `${String(h12).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const secStr = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  const dayNum = now.getDate();
  const weekdayShort = now.toLocaleDateString('en-US', { weekday: 'short' });
  const monthDayYear = now.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const dayProgressPct = Math.round(
    ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100
  );

  const isStacked = box.w < 230 || box.h > box.w * 1.25;
  const dialPx = Math.round(
    isStacked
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
                      fontFamily="Mulish, sans-serif"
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
                <circle cx="60" cy="60" r="4.2" fill={accent} stroke="#FFFFFF" strokeWidth="1.4" />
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

        {/* WATCHFACE 2: TRANSPARENT LIQUID GLASS 2x2 */}
        {watchface === 'liquid' && (
          <div
            className="relative shrink-0 p-2"
            style={{
              ...dialStyle,
              borderRadius: '28%',
              background:
                'linear-gradient(145deg, rgba(255,255,255,0.11) 0%, rgba(167,139,250,0.06) 50%, rgba(56,189,248,0.08) 100%)',
              border: '1.5px solid rgba(255,255,255,0.34)',
              boxShadow:
                'inset 0 1.5px 3px rgba(255,255,255,0.5), inset 0 -4px 10px rgba(139,92,246,0.18), 0 6px 14px rgba(0,0,0,0.28)',
              backdropFilter: 'blur(6px)',
            }}
          >
            <svg viewBox="0 0 100 108" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id={`${uid}-liq-fill`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.42)" />
                  <stop offset="45%" stopColor="rgba(244,114,182,0.26)" />
                  <stop offset="80%" stopColor="rgba(129,140,248,0.24)" />
                  <stop offset="100%" stopColor="rgba(56,189,248,0.32)" />
                </linearGradient>
                <linearGradient id={`${uid}-liq-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.92)" />
                  <stop offset="50%" stopColor="rgba(244,114,182,0.55)" />
                  <stop offset="100%" stopColor="rgba(96,165,250,0.85)" />
                </linearGradient>
                <filter id={`${uid}-liq-shadow`} x="-15%" y="-15%" width="130%" height="130%">
                  <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#090d1a" floodOpacity="0.45" />
                </filter>
              </defs>

              {/* Top-left subtle glass sheen */}
              <ellipse
                cx="30"
                cy="14"
                rx="22"
                ry="6"
                fill="rgba(255,255,255,0.16)"
              />

              {/* 2x2 Sculptural Liquid-Glass Digits (HH over MM) */}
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
                  strokeWidth="1.5"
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
                <text x="86" y="62.5" textAnchor="middle" fill="#F8FAFC" fontSize="7.5" fontWeight="700" fontFamily="monospace">{dayNum}</text>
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
                <text x="60" y="27" textAnchor="middle" fill="#F8FAFC" fontSize="9" fontWeight="800">12</text>
                <text x="98" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">3</text>
                <text x="60" y="100" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">6</text>
                <text x="22" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">9</text>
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
              <text x="60" y="58" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="800" fontFamily="monospace">{timeStr}</text>
              <text x="60" y="70" textAnchor="middle" fill="#36C5F0" fontSize="8" fontWeight="700" fontFamily="monospace">:{secStr} {ampm}</text>
            </svg>
          </div>
        )}

        {/* Live Digital Readout & Full Date (Time, Day, Month, Year) */}
        <div
          className={`flex flex-col gap-1 min-w-0 ${
            isStacked ? 'items-center w-full' : 'items-start flex-1'
          }`}
        >
          {watchface === 'fuji' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10px] text-cyan-200 max-w-full truncate">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: sky.celColor }} />
              {sky.phase}
            </span>
          )}
          <div
            className="font-mono font-bold tracking-tight text-white tabular-nums leading-none whitespace-nowrap"
            style={{ fontSize: `${timeFontPx}px` }}
          >
            {timeStr}
            <span className="text-cyan-300" style={{ fontSize: `${secFontPx}px` }}>
              :{secStr}
            </span>
            <span
              className="ml-1.5 font-semibold text-slate-300 align-middle"
              style={{ fontSize: `${Math.max(9, secFontPx - 1)}px` }}
            >
              {ampm}
            </span>
          </div>
          <div
            className="font-mono text-slate-300 leading-tight break-words max-w-full"
            style={{ fontSize: `${dateFontPx}px` }}
          >
            {weekdayShort} · {monthDayYear}
          </div>
        </div>
      </div>
    </div>
  );
}
