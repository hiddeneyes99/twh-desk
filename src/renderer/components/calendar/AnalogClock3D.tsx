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

export function AnalogClock3D() {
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
        <div
          aria-label="Live 3D Analog Clock"
          className="relative w-[154px] h-[154px] rounded-full shrink-0 border-2 border-[#A78BFA]/45"
          style={{
            background:
              'radial-gradient(circle at 30% 25%, #243358 0%, #111A2E 52%, #080D1B 100%)',
            boxShadow:
              '0 14px 32px rgba(4, 8, 20, 0.78), 0 0 28px rgba(117, 69, 245, 0.35), inset 0 2px 6px rgba(255, 255, 255, 0.18), inset 0 -8px 16px rgba(4, 8, 20, 0.85)',
          }}
        >
          <div
            className="absolute inset-2 rounded-full border border-[#36C5F0]/25"
            style={{
              background:
                'radial-gradient(circle at 35% 30%, #17223B 0%, #0C1224 68%, #070B16 100%)',
            }}
          >
            <svg viewBox="0 0 140 140" className="w-full h-full">
              <defs>
                <radialGradient id="dialGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#7545F5" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#080D1B" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="70" cy="70" r="64" fill="url(#dialGlow)" />
              {Array.from({ length: 12 }, (_, idx) => (
                <line
                  key={idx}
                  x1="70"
                  y1={idx % 3 === 0 ? '8' : '10'}
                  x2="70"
                  y2={idx % 3 === 0 ? '14' : '13'}
                  stroke={idx % 3 === 0 ? '#36C5F0' : '#A78BFA'}
                  strokeWidth={idx % 3 === 0 ? '2' : '1.2'}
                  strokeLinecap="round"
                  transform={`rotate(${idx * 30} 70 70)`}
                />
              ))}
              <text
                x="70"
                y="23"
                textAnchor="middle"
                fill="#E8DEFF"
                fontFamily="Mulish, sans-serif"
                fontSize="11"
                fontWeight="800"
              >
                12
              </text>
              <text
                x="121"
                y="74"
                textAnchor="middle"
                fill="#929BB0"
                fontFamily="Mulish, sans-serif"
                fontSize="11"
                fontWeight="700"
              >
                3
              </text>
              <text
                x="70"
                y="124"
                textAnchor="middle"
                fill="#929BB0"
                fontFamily="Mulish, sans-serif"
                fontSize="11"
                fontWeight="700"
              >
                6
              </text>
              <text
                x="19"
                y="74"
                textAnchor="middle"
                fill="#929BB0"
                fontFamily="Mulish, sans-serif"
                fontSize="11"
                fontWeight="700"
              >
                9
              </text>
              <line
                x1="70"
                y1="74"
                x2="70"
                y2="38"
                stroke="#F1F3FA"
                strokeWidth="4"
                strokeLinecap="round"
                transform={`rotate(${hourDeg} 70 70)`}
              />
              <line
                x1="70"
                y1="76"
                x2="70"
                y2="25"
                stroke="#A78BFA"
                strokeWidth="2.75"
                strokeLinecap="round"
                transform={`rotate(${minDeg} 70 70)`}
              />
              <line
                x1="70"
                y1="82"
                x2="70"
                y2="20"
                stroke="#36C5F0"
                strokeWidth="1.5"
                strokeLinecap="round"
                transform={`rotate(${secDeg} 70 70)`}
              />
              <circle
                cx="70"
                cy="70"
                r="4.5"
                fill="#7545F5"
                stroke="#36C5F0"
                strokeWidth="1.5"
              />
            </svg>
          </div>
          <div className="pointer-events-none absolute inset-x-5 top-2 h-8 rounded-full bg-gradient-to-b from-white/15 to-transparent" />
        </div>

        {/* Live Digital Clock & Date Info */}
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-tertiary" />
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
