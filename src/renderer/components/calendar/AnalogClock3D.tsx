import { useEffect, useState } from 'react';
import bannerImg from '../../assets/banner_mountain_ref.jpg';

function getWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function getDayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0);
  const diff = d.getTime() - start.getTime();
  return Math.floor(diff / 86400000);
}

export type ClockDisplayMode =
  | '3D Analog + Digital'
  | 'Digital Only'
  | 'Compact Header';

export function AnalogClock3D({
  displayMode = '3D Analog + Digital',
}: {
  displayMode?: ClockDisplayMode;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6;
  const hourDeg = hours * 30;

  const h12 = now.getHours() % 12 || 12;
  const timeStr = `${String(h12).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';

  const dateLine = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const weekNum = getWeekNumber(now);
  const dayNum = getDayOfYear(now);

  if (displayMode === 'Compact Header') {
    return (
      <div className="xl:col-span-7 relative overflow-hidden rounded-lg border border-outline bg-surface-container px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-md shadow-primary/10">
        <div className="flex items-center gap-3">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-tertiary animate-pulse" />
          <span className="font-display text-headline-lg text-on-surface tabular-nums">
            {timeStr}
          </span>
          <span className="rounded-md border border-secondary/40 bg-primary-container px-2 py-0.5 font-label text-label-sm text-secondary">
            {ampm}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-body text-body-md text-on-surface-variant">
            {dateLine}
          </span>
          <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 font-mono text-mono-sm text-secondary tabular-nums">
            W{weekNum}
          </span>
          <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
            Day {dayNum}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="xl:col-span-7 relative overflow-hidden rounded-lg border border-outline bg-surface-container p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg shadow-primary/10">
      <img
        src={bannerImg}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover opacity-30 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-surface-container-low/95 via-surface-container/85 to-surface-container-low/75 pointer-events-none" />

      {/* 3D Analog Clock + Live Digital Clock */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center gap-6">
        {displayMode === '3D Analog + Digital' && (
          <div
            aria-label="Live 3D Analog Clock"
            className="relative w-[168px] h-[168px] rounded-full shrink-0 p-[7px]"
            style={{
              background:
                'conic-gradient(from 210deg, #2D3B66, #7545F5 22%, #131B33 45%, #36C5F0 68%, #1C2544 88%, #2D3B66)',
              boxShadow:
                '0 18px 38px rgba(3, 6, 18, 0.82), 0 0 32px rgba(117, 69, 245, 0.38), inset 0 2px 4px rgba(255,255,255,0.28)',
            }}
          >
          {/* Inner Recessed Obsidian Dial */}
          <div
            className="relative w-full h-full rounded-full border border-white/15 overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 32% 26%, #1D294A 0%, #0E152B 58%, #060A15 100%)',
              boxShadow:
                'inset 0 8px 18px rgba(0, 0, 0, 0.85), inset 0 -4px 10px rgba(117, 69, 245, 0.22)',
            }}
          >
            <svg viewBox="0 0 160 160" className="w-full h-full">
              <defs>
                <radialGradient id="dialGlow3D" cx="50%" cy="45%" r="52%">
                  <stop offset="0%" stopColor="#7545F5" stopOpacity="0.24" />
                  <stop offset="65%" stopColor="#36C5F0" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#060A15" stopOpacity="0" />
                </radialGradient>
              </defs>

              <circle cx="80" cy="80" r="74" fill="url(#dialGlow3D)" />
              <circle
                cx="80"
                cy="80"
                r="66"
                fill="none"
                stroke="rgba(167,139,250,0.16)"
                strokeWidth="1"
              />

              {/* 60 Minute / 12 Hour Ticks */}
              {Array.from({ length: 60 }, (_, idx) => {
                const isHour = idx % 5 === 0;
                const isQuarter = idx % 15 === 0;
                return (
                  <line
                    key={idx}
                    x1="80"
                    y1={isHour ? '8' : '10'}
                    x2="80"
                    y2={isQuarter ? '18' : isHour ? '15' : '13'}
                    stroke={
                      isQuarter
                        ? '#36C5F0'
                        : isHour
                        ? '#C4B5FD'
                        : 'rgba(148,163,184,0.38)'
                    }
                    strokeWidth={isQuarter ? '2.4' : isHour ? '1.6' : '0.9'}
                    strokeLinecap="round"
                    transform={`rotate(${idx * 6} 80 80)`}
                  />
                );
              })}

              {/* Cardinal Numerals */}
              <text
                x="80"
                y="30"
                textAnchor="middle"
                fill="#F3E8FF"
                fontFamily="Mulish, sans-serif"
                fontSize="12"
                fontWeight="800"
              >
                12
              </text>
              <text
                x="134"
                y="84"
                textAnchor="middle"
                fill="#CBD5E1"
                fontFamily="Mulish, sans-serif"
                fontSize="11.5"
                fontWeight="700"
              >
                3
              </text>
              <text
                x="80"
                y="138"
                textAnchor="middle"
                fill="#CBD5E1"
                fontFamily="Mulish, sans-serif"
                fontSize="11.5"
                fontWeight="700"
              >
                6
              </text>
              <text
                x="26"
                y="84"
                textAnchor="middle"
                fill="#CBD5E1"
                fontFamily="Mulish, sans-serif"
                fontSize="11.5"
                fontWeight="700"
              >
                9
              </text>

              {/* Hour Hand (3D polygon, no zero-width filter bug) */}
              <g transform={`rotate(${hourDeg} 80 80)`}>
                <polygon
                  points="77.2,86 78.2,40 81.8,40 82.8,86"
                  fill="#F8FAFC"
                  style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))' }}
                />
              </g>

              {/* Minute Hand */}
              <g transform={`rotate(${minDeg} 80 80)`}>
                <polygon
                  points="78,89 78.8,25 81.2,25 82,89"
                  fill="#C4B5FD"
                  style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))' }}
                />
              </g>

              {/* Second Hand */}
              <g transform={`rotate(${secDeg} 80 80)`}>
                <line
                  x1="80"
                  y1="96"
                  x2="80"
                  y2="19"
                  stroke="#36C5F0"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx="80" cy="24" r="2.2" fill="#36C5F0" />
              </g>

              {/* Center 3D Jewel Cap */}
              <circle
                cx="80"
                cy="80"
                r="6.5"
                fill="#7545F5"
                stroke="#36C5F0"
                strokeWidth="2"
              />
              <circle cx="80" cy="80" r="2.2" fill="#FFFFFF" />
            </svg>

            {/* Glossy Domed Glass Sheen */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'linear-gradient(155deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 38%, rgba(0,0,0,0) 55%)',
              }}
            />
          </div>
        </div>
        )}

        {/* Live Digital Clock & Date Info */}
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-tertiary animate-pulse" />
            <span className="font-label text-label-sm uppercase tracking-wider text-tertiary">
              Live Command Clock
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-display-md text-on-surface tabular-nums">
              {timeStr}
            </span>
            <span className="rounded-md border border-secondary/40 bg-primary-container px-2 py-0.5 font-headline text-title-lg text-secondary">
              {ampm}
            </span>
          </div>
          <div className="font-headline text-title-lg text-on-surface text-balance">
            {dateLine}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="rounded border border-outline bg-surface-container-low/90 px-2 py-0.5 font-mono text-mono-sm text-secondary tabular-nums">
              Week {weekNum}
            </span>
            <span className="rounded border border-outline bg-surface-container-low/90 px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
              Day {dayNum}
            </span>
          </div>
        </div>
      </div>

      {/* Motivational Quote */}
      <div className="relative z-10 flex flex-col md:items-end md:text-right max-w-xs border-t md:border-t-0 md:border-l border-outline-variant/80 pt-3 md:pt-0 md:pl-5">
        <span
          className="material-symbols-outlined text-2xl text-secondary mb-1"
          aria-hidden="true"
        >
          format_quote
        </span>
        <p className="font-body text-body-md text-on-surface italic text-pretty">
          &ldquo;Small steps lead to big changes.&rdquo;
        </p>
        <span className="mt-1 font-label text-label-sm text-on-surface-variant">
          — TWH Desk
        </span>
      </div>
    </div>
  );
}
