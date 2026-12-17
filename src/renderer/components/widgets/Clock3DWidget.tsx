import { useEffect, useState, type CSSProperties } from 'react';

export type Clock3DDesignId =
  | 'obsidian'
  | 'tourbillon'
  | 'aurora'
  | 'minimal'
  | 'orbitron';

export const CLOCK_3D_DESIGNS: {
  id: Clock3DDesignId;
  label: string;
  tagline: string;
}[] = [
  { id: 'obsidian', label: 'Obsidian', tagline: '3D Chrome & Date Window' },
  { id: 'tourbillon', label: 'Tourbillon', tagline: 'Skeleton Gears & HUD' },
  { id: 'aurora', label: 'Aurora', tagline: 'Frosted Glass & Day Arc' },
  { id: 'minimal', label: 'Ceramic', tagline: 'Matte Tactile Minimal' },
  { id: 'orbitron', label: 'Orbitron', tagline: '3D Orbital Rings' },
];

interface Clock3DWidgetProps {
  initialStyle?: string;
  accent?: string;
  compact?: boolean;
  interactive?: boolean;
}

function mapStyleToDesign(style?: string): Clock3DDesignId {
  const s = (style ?? '').toLowerCase();
  if (s.includes('aurora')) return 'aurora';
  if (s.includes('cyber') || s.includes('tourbillon') || s.includes('hud')) {
    return 'tourbillon';
  }
  if (s.includes('minimal') || s.includes('ceramic')) return 'minimal';
  if (s.includes('orbit') || s.includes('midnight')) return 'orbitron';
  return 'obsidian';
}

export function Clock3DWidget({
  initialStyle,
  accent = '#7545F5',
  compact = false,
  interactive = true,
}: Clock3DWidgetProps) {
  const [design, setDesign] = useState<Clock3DDesignId>(() =>
    mapStyleToDesign(initialStyle)
  );
  const [smoothSweep, setSmoothSweep] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchSec, setStopwatchSec] = useState(0);
  const [showStopwatch, setShowStopwatch] = useState(false);

  useEffect(() => {
    setDesign(mapStyleToDesign(initialStyle));
  }, [initialStyle]);

  useEffect(() => {
    if (!smoothSweep) {
      const t = window.setInterval(() => setNow(new Date()), 1000);
      return () => window.clearInterval(t);
    }
    let rafId = 0;
    const tick = () => {
      setNow(new Date());
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [smoothSweep]);

  useEffect(() => {
    if (!stopwatchRunning) return;
    const t = window.setInterval(() => setStopwatchSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [stopwatchRunning]);

  const ms = smoothSweep ? now.getMilliseconds() : 0;
  const seconds = now.getSeconds() + ms / 1000;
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
  const weekdayShort = now
    .toLocaleDateString('en-US', { weekday: 'short' })
    .toUpperCase();
  const dayNum = now.getDate();
  const dayProgressPct = Math.round(
    ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100
  );

  const dialSize = compact ? 'h-24 w-24' : 'h-32 w-32';
  const noDragStyle = { WebkitAppRegion: 'no-drag' } as CSSProperties;

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex items-center justify-center gap-3.5">
        {/* STYLE 1: CHRONO OBSIDIAN (3D Chrome & Date Window) */}
        {design === 'obsidian' && (
          <div
            className={`relative ${dialSize} rounded-full shrink-0 p-[5px]`}
            style={{
              background:
                'conic-gradient(from 215deg, #475569, #E2E8F0 18%, #1E293B 40%, #7545F5 62%, #36C5F0 78%, #0F172A 92%, #475569)',
              boxShadow:
                '0 14px 28px rgba(0,0,0,0.72), 0 0 22px rgba(117,69,245,0.32), inset 0 2px 3px rgba(255,255,255,0.4)',
            }}
          >
            <div
              className="relative w-full h-full rounded-full overflow-hidden border border-white/15"
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, #1E294B 0%, #0B1124 62%, #050814 100%)',
                boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.85)',
              }}
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {Array.from({ length: 60 }, (_, i) => {
                  const isH = i % 5 === 0;
                  return (
                    <line
                      key={i}
                      x1="60"
                      y1={isH ? '6' : '8'}
                      x2="60"
                      y2={isH ? '13' : '10.5'}
                      stroke={isH ? '#E2E8F0' : 'rgba(148,163,184,0.4)'}
                      strokeWidth={isH ? '2' : '0.8'}
                      strokeLinecap="round"
                      transform={`rotate(${i * 6} 60 60)`}
                    />
                  );
                })}
                {/* Date Window at 3 o'clock */}
                <rect
                  x="77"
                  y="54"
                  width="18"
                  height="12"
                  rx="2.5"
                  fill="#0F172A"
                  stroke="#36C5F0"
                  strokeOpacity="0.55"
                  strokeWidth="0.9"
                />
                <text
                  x="86"
                  y="62.5"
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {dayNum}
                </text>
                {/* Hands */}
                <g transform={`rotate(${hourDeg} 60 60)`}>
                  <polygon points="57.6,65 58.6,30 61.4,30 62.4,65" fill="#F8FAFC" />
                </g>
                <g transform={`rotate(${minDeg} 60 60)`}>
                  <polygon points="58.3,67 59.1,19 60.9,19 61.7,67" fill="#C4B5FD" />
                </g>
                <g transform={`rotate(${secDeg} 60 60)`}>
                  <line
                    x1="60"
                    y1="72"
                    x2="60"
                    y2="14"
                    stroke="#36C5F0"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </g>
                <circle cx="60" cy="60" r="4.5" fill={accent} stroke="#36C5F0" strokeWidth="1.4" />
              </svg>
              <div
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'linear-gradient(150deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.02) 42%, transparent 55%)',
                }}
              />
            </div>
          </div>
        )}

        {/* STYLE 2: CYBER TOURBILLON (Skeleton Mechanical Gears & HUD) */}
        {design === 'tourbillon' && (
          <div
            className={`relative ${dialSize} rounded-full shrink-0 p-[4px]`}
            style={{
              background:
                'conic-gradient(from 90deg, #0EA5E9, #7545F5, #06B6D4, #3B0764, #0EA5E9)',
              boxShadow: '0 0 24px rgba(54,197,240,0.4), inset 0 0 8px rgba(0,0,0,0.8)',
            }}
          >
            <div className="relative w-full h-full rounded-full bg-[#050A18] overflow-hidden">
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {/* Outer HUD Ring */}
                <circle
                  cx="60"
                  cy="60"
                  r="53"
                  fill="none"
                  stroke="#36C5F0"
                  strokeOpacity="0.35"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                />
                {/* Skeleton Rotating Gear */}
                <g transform={`rotate(${gearDeg} 60 60)`} opacity="0.48">
                  <circle cx="60" cy="60" r="26" fill="none" stroke="#A78BFA" strokeWidth="2.5" strokeDasharray="6 4" />
                  <line x1="34" y1="60" x2="86" y2="60" stroke="#7545F5" strokeWidth="1.8" />
                  <line x1="60" y1="34" x2="60" y2="86" stroke="#7545F5" strokeWidth="1.8" />
                </g>
                {/* Secondary Counter-Gear */}
                <g transform={`rotate(${-gearDeg * 1.5} 60 79)`} opacity="0.6">
                  <circle cx="60" cy="79" r="11" fill="none" stroke="#36C5F0" strokeWidth="2" strokeDasharray="3 2.5" />
                </g>
                {/* Cardinal HUD Ticks */}
                {[0, 90, 180, 270].map((deg) => (
                  <rect
                    key={deg}
                    x="58.5"
                    y="6"
                    width="3"
                    height="9"
                    rx="1"
                    fill="#36C5F0"
                    transform={`rotate(${deg} 60 60)`}
                  />
                ))}
                {/* Hands */}
                <g transform={`rotate(${hourDeg} 60 60)`}>
                  <polygon points="57.5,64 59,30 61,30 62.5,64" fill="#E0F2FE" />
                </g>
                <g transform={`rotate(${minDeg} 60 60)`}>
                  <polygon points="58.4,66 59.3,18 60.7,18 61.6,66" fill="#36C5F0" />
                </g>
                <g transform={`rotate(${secDeg} 60 60)`}>
                  <line x1="60" y1="73" x2="60" y2="12" stroke="#F472B6" strokeWidth="1.5" strokeLinecap="round" />
                </g>
                <circle cx="60" cy="60" r="4.5" fill="#0EA5E9" stroke="#F8FAFC" strokeWidth="1.2" />
              </svg>
            </div>
          </div>
        )}

        {/* STYLE 3: AURORA FROSTED (Apple/Fluent Glass + Day Progress Arc) */}
        {design === 'aurora' && (
          <div
            className={`relative ${dialSize} rounded-full shrink-0 p-[4px]`}
            style={{
              background:
                'linear-gradient(135deg, rgba(167,139,250,0.8), rgba(54,197,240,0.8))',
              boxShadow: '0 12px 30px rgba(117,69,245,0.35)',
            }}
          >
            <div
              className="relative w-full h-full rounded-full overflow-hidden"
              style={{
                background:
                  'radial-gradient(circle at 25% 20%, rgba(167,139,250,0.28), rgba(15,23,42,0.92) 70%)',
              }}
            >
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {/* Day Progress Arc */}
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#36C5F0"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={`${(dayProgressPct / 100) * 326.7} 326.7`}
                  transform="rotate(-90 60 60)"
                />
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((d) => (
                  <circle
                    key={d}
                    cx="60"
                    cy="15"
                    r={d % 90 === 0 ? '2' : '1.1'}
                    fill="rgba(255,255,255,0.7)"
                    transform={`rotate(${d} 60 60)`}
                  />
                ))}
                <g transform={`rotate(${hourDeg} 60 60)`}>
                  <line x1="60" y1="64" x2="60" y2="33" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${minDeg} 60 60)`}>
                  <line x1="60" y1="66" x2="60" y2="21" stroke="#DDD6FE" strokeWidth="2.8" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${secDeg} 60 60)`}>
                  <line x1="60" y1="70" x2="60" y2="16" stroke="#36C5F0" strokeWidth="1.4" strokeLinecap="round" />
                </g>
                <circle cx="60" cy="60" r="4" fill="#FFFFFF" />
              </svg>
            </div>
          </div>
        )}

        {/* STYLE 4: TACTILE CERAMIC MINIMAL (Dieter Rams Inspired) */}
        {design === 'minimal' && (
          <div
            className={`relative ${dialSize} rounded-full shrink-0 p-[6px]`}
            style={{
              background: 'linear-gradient(145deg, #27272A, #09090B)',
              boxShadow:
                '0 14px 26px rgba(0,0,0,0.75), inset 0 1px 2px rgba(255,255,255,0.2)',
            }}
          >
            <div className="relative w-full h-full rounded-full bg-[#11131C] border border-white/10">
              <svg viewBox="0 0 120 120" className="w-full h-full">
                {Array.from({ length: 12 }, (_, i) => (
                  <line
                    key={i}
                    x1="60"
                    y1="8"
                    x2="60"
                    y2="15"
                    stroke={i % 3 === 0 ? '#F8FAFC' : '#64748B'}
                    strokeWidth={i % 3 === 0 ? '2.6' : '1.4'}
                    transform={`rotate(${i * 30} 60 60)`}
                  />
                ))}
                <text x="60" y="27" textAnchor="middle" fill="#F8FAFC" fontSize="9" fontWeight="800">12</text>
                <text x="98" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">3</text>
                <text x="60" y="100" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">6</text>
                <text x="22" y="63" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">9</text>
                <g transform={`rotate(${hourDeg} 60 60)`}>
                  <line x1="60" y1="64" x2="60" y2="34" stroke="#F8FAFC" strokeWidth="4.4" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${minDeg} 60 60)`}>
                  <line x1="60" y1="66" x2="60" y2="20" stroke="#CBD5E1" strokeWidth="2.6" strokeLinecap="round" />
                </g>
                <g transform={`rotate(${secDeg} 60 60)`}>
                  <line x1="60" y1="72" x2="60" y2="15" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" />
                </g>
                <circle cx="60" cy="60" r="4" fill="#F59E0B" />
              </svg>
            </div>
          </div>
        )}

        {/* STYLE 5: ORBITRON 3D ORBITAL RINGS */}
        {design === 'orbitron' && (
          <div
            className={`relative ${dialSize} rounded-full shrink-0 p-[4px]`}
            style={{
              background:
                'radial-gradient(circle at 30% 30%, #3B0764, #050814 80%)',
              boxShadow: '0 0 26px rgba(117,69,245,0.45)',
              border: '1px solid rgba(167,139,250,0.45)',
            }}
          >
            <svg viewBox="0 0 120 120" className="w-full h-full">
              {/* Outer Minutes Track */}
              <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(167,139,250,0.22)" strokeWidth="4" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#A78BFA"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(minutes / 60) * 326.7} 326.7`}
                transform="rotate(-90 60 60)"
              />
              {/* Inner Hours Track */}
              <circle cx="60" cy="60" r="39" fill="none" stroke="rgba(54,197,240,0.2)" strokeWidth="4" />
              <circle
                cx="60"
                cy="60"
                r="39"
                fill="none"
                stroke="#36C5F0"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(hours / 12) * 245} 245`}
                transform="rotate(-90 60 60)"
              />
              {/* Orbiting Seconds Planet */}
              <g transform={`rotate(${secDeg} 60 60)`}>
                <circle cx="60" cy="8" r="4.2" fill="#36C5F0" />
                <circle cx="60" cy="8" r="2" fill="#FFFFFF" />
              </g>
              {/* Core Digital Readout */}
              <text x="60" y="58" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="800" fontFamily="monospace">
                {timeStr}
              </text>
              <text x="60" y="70" textAnchor="middle" fill="#36C5F0" fontSize="8" fontWeight="700" fontFamily="monospace">
                :{secStr} {ampm}
              </text>
            </svg>
          </div>
        )}

        {/* Right Side Digital + Stopwatch + Day Stats */}
        <div className="flex flex-col gap-1 min-w-0">
          {showStopwatch ? (
            <div className="flex flex-col gap-1" style={noDragStyle}>
              <span className="text-[10px] font-mono uppercase text-cyan-300">
                Stopwatch
              </span>
              <div className="font-mono text-xl font-bold text-white tabular-nums">
                {String(Math.floor(stopwatchSec / 60)).padStart(2, '0')}:
                {String(stopwatchSec % 60).padStart(2, '0')}
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setStopwatchRunning((v) => !v)}
                  className="px-2 py-0.5 rounded bg-violet-600 text-[10px] font-semibold text-white"
                >
                  {stopwatchRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStopwatchRunning(false);
                    setStopwatchSec(0);
                  }}
                  className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-slate-200"
                >
                  Reset
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="font-mono text-xl font-bold tracking-tight text-white tabular-nums leading-none">
                {timeStr}
                <span className="text-xs text-cyan-300">:{secStr}</span>
              </div>
              <div className="text-[11px] font-mono text-slate-300">
                {ampm} · {weekdayShort} {dayNum}
              </div>
              <div className="text-[10px] font-mono text-violet-300">
                Day {dayProgressPct}% done
              </div>
            </>
          )}

          {interactive && (
            <div className="flex items-center gap-1 pt-0.5" style={noDragStyle}>
              <button
                type="button"
                onClick={() => setSmoothSweep((v) => !v)}
                className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[9px] font-mono text-slate-200"
                title="Toggle 60fps smooth sweep vs 1s tick"
              >
                {smoothSweep ? '60fps' : '1s'}
              </button>
              <button
                type="button"
                onClick={() => setShowStopwatch((v) => !v)}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                  showStopwatch
                    ? 'bg-cyan-500/30 text-cyan-200'
                    : 'bg-white/10 hover:bg-white/20 text-slate-200'
                }`}
              >
                {showStopwatch ? 'Clock' : 'Timer'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 5-Design Switcher Pills */}
      {interactive && (
        <div
          className="flex flex-wrap items-center justify-center gap-1 pt-1"
          style={noDragStyle}
        >
          {CLOCK_3D_DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDesign(d.id)}
              title={d.tagline}
              className={`px-2 py-0.5 rounded-full text-[9px] font-mono transition-colors ${
                design === d.id
                  ? 'bg-violet-600 text-white shadow'
                  : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
