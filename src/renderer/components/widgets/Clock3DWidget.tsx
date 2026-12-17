import { useEffect, useId, useMemo, useState } from 'react';

interface Clock3DWidgetProps {
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  interactive?: boolean;
}

type DayPhase = 'Sunrise' | 'Daylight' | 'Sunset' | 'Night';

interface SkyTheme {
  phase: DayPhase;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  mtnFar: string;
  mtnMid: string;
  mtnNear: string;
  celestialColor: string;
  celestialGlow: string;
  isNight: boolean;
  celestialX: number; // 15..105 in 120x120 viewBox
  celestialY: number; // 18..68
}

function computeSkyTheme(date: Date): SkyTheme {
  const hourFloat = date.getHours() + date.getMinutes() / 60;

  // Sunrise: 05:00 - 07:30
  if (hourFloat >= 5 && hourFloat < 7.5) {
    const t = (hourFloat - 5) / 2.5; // 0..1
    return {
      phase: 'Sunrise',
      skyTop: '#1E1B4B',
      skyMid: '#9D174D',
      skyHorizon: '#F59E0B',
      mtnFar: '#4C1D95',
      mtnMid: '#2E1065',
      mtnNear: '#140A2B',
      celestialColor: '#FDE68A',
      celestialGlow: 'rgba(251, 191, 36, 0.75)',
      isNight: false,
      celestialX: 24 + t * 20,
      celestialY: 64 - t * 24,
    };
  }

  // Daylight: 07:30 - 16:30
  if (hourFloat >= 7.5 && hourFloat < 16.5) {
    const t = (hourFloat - 7.5) / 9; // 0..1
    const arcY = 20 + Math.pow((t - 0.5) * 2, 2) * 22;
    return {
      phase: 'Daylight',
      skyTop: '#0284C7',
      skyMid: '#38BDF8',
      skyHorizon: '#BAE6FD',
      mtnFar: '#1E3A8A',
      mtnMid: '#1E293B',
      mtnNear: '#0F172A',
      celestialColor: '#FEF08A',
      celestialGlow: 'rgba(253, 224, 71, 0.75)',
      isNight: false,
      celestialX: 25 + t * 70,
      celestialY: arcY,
    };
  }

  // Sunset: 16:30 - 19:30
  if (hourFloat >= 16.5 && hourFloat < 19.5) {
    const t = (hourFloat - 16.5) / 3; // 0..1
    return {
      phase: 'Sunset',
      skyTop: '#1E1B4B',
      skyMid: '#7C2D12',
      skyHorizon: '#FB7185',
      mtnFar: '#4C1D95',
      mtnMid: '#2E1065',
      mtnNear: '#0D081D',
      celestialColor: '#FDBA74',
      celestialGlow: 'rgba(251, 113, 133, 0.8)',
      isNight: false,
      celestialX: 78 + t * 20,
      celestialY: 42 + t * 22,
    };
  }

  // Night: 19:30 - 05:00
  const nightT =
    hourFloat >= 19.5 ? (hourFloat - 19.5) / 9.5 : (hourFloat + 4.5) / 9.5;
  const moonArcY = 22 + Math.pow((nightT - 0.5) * 2, 2) * 20;
  return {
    phase: 'Night',
    skyTop: '#030712',
    skyMid: '#0F172A',
    skyHorizon: '#312E81',
    mtnFar: '#1E1B4B',
    mtnMid: '#0F172A',
    mtnNear: '#050814',
    celestialColor: '#E2E8F0',
    celestialGlow: 'rgba(196, 181, 253, 0.65)',
    isNight: true,
    celestialX: 26 + nightT * 68,
    celestialY: moonArcY,
  };
}

const CLOCK_NUMERALS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const NIGHT_STARS = [
  { x: 26, y: 24, r: 0.9 },
  { x: 42, y: 18, r: 1.1 },
  { x: 58, y: 28, r: 0.8 },
  { x: 76, y: 20, r: 1.2 },
  { x: 92, y: 31, r: 0.9 },
  { x: 34, y: 38, r: 0.7 },
  { x: 84, y: 42, r: 0.8 },
];

export function Clock3DWidget({
  accent = '#7545F5',
  compact = false,
}: Clock3DWidgetProps) {
  const uid = useId().replace(/:/g, '');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      setNow(new Date());
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const sky = useMemo(() => computeSkyTheme(now), [
    now.getHours(),
    Math.floor(now.getMinutes() / 5),
  ]);

  const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6;
  const hourDeg = hours * 30;

  const h12 = now.getHours() % 12 || 12;
  const timeStr = `${String(h12).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const secStr = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const dialSize = compact ? 'h-32 w-32' : 'h-40 w-40';

  return (
    <div className="flex items-center justify-center gap-4 w-full">
      {/* 3D Mountain Time-of-Day Analog Clock */}
      <div
        className={`relative ${dialSize} rounded-full shrink-0 p-[6px]`}
        style={{
          background: `conic-gradient(from 215deg, #475569, #E2E8F0 18%, #1E293B 42%, ${accent} 65%, #36C5F0 82%, #0F172A 94%, #475569)`,
          boxShadow:
            '0 16px 32px rgba(0,0,0,0.72), 0 0 24px rgba(117,69,245,0.32), inset 0 2px 3px rgba(255,255,255,0.4)',
        }}
      >
        <div
          className="relative w-full h-full rounded-full overflow-hidden border border-white/20"
          style={{
            boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.65)',
          }}
        >
          <svg viewBox="0 0 120 120" className="w-full h-full">
            <defs>
              <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={sky.skyTop} />
                <stop offset="55%" stopColor={sky.skyMid} />
                <stop offset="100%" stopColor={sky.skyHorizon} />
              </linearGradient>
              <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={sky.celestialGlow} />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
              <clipPath id={`${uid}-dial-clip`}>
                <circle cx="60" cy="60" r="59" />
              </clipPath>
            </defs>

            <g clipPath={`url(#${uid}-dial-clip)`}>
              {/* Dynamic Sky */}
              <rect x="0" y="0" width="120" height="120" fill={`url(#${uid}-sky)`} />

              {/* Night Stars */}
              {sky.isNight &&
                NIGHT_STARS.map((st, idx) => (
                  <circle
                    key={idx}
                    cx={st.x}
                    cy={st.y}
                    r={st.r}
                    fill="#FFFFFF"
                    opacity={0.75}
                  />
                ))}

              {/* Sun / Moon + Atmospheric Halo */}
              <circle
                cx={sky.celestialX}
                cy={sky.celestialY}
                r="18"
                fill={`url(#${uid}-glow)`}
              />
              <circle
                cx={sky.celestialX}
                cy={sky.celestialY}
                r={sky.isNight ? '6' : '7.5'}
                fill={sky.celestialColor}
              />

              {/* 3 Layered 3D Mountain Ridges */}
              <path
                d="M0,78 L18,62 L36,72 L58,52 L82,69 L102,57 L120,74 L120,120 L0,120 Z"
                fill={sky.mtnFar}
                opacity="0.9"
              />
              <path
                d="M0,88 L24,69 L46,82 L72,62 L94,79 L120,66 L120,120 L0,120 Z"
                fill={sky.mtnMid}
              />
              <path
                d="M0,98 L16,84 L38,94 L62,75 L88,92 L110,82 L120,90 L120,120 L0,120 Z"
                fill={sky.mtnNear}
              />

              {/* Subtle Glass Vignette for Numeral Readability */}
              <circle
                cx="60"
                cy="60"
                r="58"
                fill="none"
                stroke="rgba(0,0,0,0.28)"
                strokeWidth="12"
              />
            </g>

            {/* 60 Minute Tick Marks */}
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

            {/* Full 1–12 Numerals */}
            {CLOCK_NUMERALS.map((num, idx) => {
              const angleRad = ((idx * 30 - 90) * Math.PI) / 180;
              const radius = 44.5;
              const nx = 60 + Math.cos(angleRad) * radius;
              const ny = 60 + Math.sin(angleRad) * radius + 3;
              return (
                <text
                  key={num}
                  x={nx}
                  y={ny}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="Mulish, sans-serif"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}
                >
                  {num}
                </text>
              );
            })}

            {/* 3D Hour Hand */}
            <g transform={`rotate(${hourDeg} 60 60)`}>
              <polygon
                points="57.6,65 58.6,31 61.4,31 62.4,65"
                fill="#FFFFFF"
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))' }}
              />
            </g>

            {/* 3D Minute Hand */}
            <g transform={`rotate(${minDeg} 60 60)`}>
              <polygon
                points="58.4,67 59.1,19 60.9,19 61.6,67"
                fill="#E2E8F0"
                style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))' }}
              />
            </g>

            {/* Smooth Second Hand */}
            <g transform={`rotate(${secDeg} 60 60)`}>
              <line
                x1="60"
                y1="72"
                x2="60"
                y2="13"
                stroke="#36C5F0"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>

            {/* Center 3D Jewel */}
            <circle
              cx="60"
              cy="60"
              r="4.2"
              fill={accent}
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          </svg>

          {/* Top Glass Specular Sheen */}
          <div
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'linear-gradient(150deg, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.03) 40%, transparent 56%)',
            }}
          />
        </div>
      </div>

      {/* Live Digital Readout & Time-of-Day Phase */}
      <div className="flex flex-col gap-1 min-w-0">
        <span className="inline-flex items-center gap-1 self-start rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: sky.celestialColor }}
          />
          {sky.phase}
        </span>
        <div className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums leading-none">
          {timeStr}
          <span className="text-xs text-cyan-300">:{secStr}</span>
        </div>
        <div className="text-xs font-mono text-slate-300">
          {ampm} · {dateLabel}
        </div>
      </div>
    </div>
  );
}
