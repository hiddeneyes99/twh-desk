import { useEffect, useState } from 'react';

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

  const digitalTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const dateLine = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container p-5 flex flex-col items-center gap-4 shadow-lg shadow-primary/10">
      {/* 3D Glossy Analog Clock Dial */}
      <div className="relative h-44 w-44 rounded-full p-2 bg-gradient-to-br from-[#2B1D54] via-[#121931] to-[#080D1B] shadow-[0_14px_30px_rgba(0,0,0,0.45),inset_0_2px_6px_rgba(167,139,250,0.35)] border border-primary/40 flex items-center justify-center">
        <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-md">
          <defs>
            <radialGradient id="twh-clock-face" cx="50%" cy="42%" r="58%">
              <stop offset="0%" stopColor="#1B2342" />
              <stop offset="70%" stopColor="#0E1428" />
              <stop offset="100%" stopColor="#070B17" />
            </radialGradient>
            <linearGradient id="twh-clock-rim" x1="0" y1="0" x2="200" y2="200">
              <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.6" />
              <stop offset="50%" stopColor="#36C5F0" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#7545F5" stopOpacity="0.7" />
            </linearGradient>
          </defs>

          {/* Outer Glass Rim & Inner Recessed Dial */}
          <circle
            cx="100"
            cy="100"
            r="94"
            fill="url(#twh-clock-face)"
            stroke="url(#twh-clock-rim)"
            strokeWidth="3"
          />
          <circle
            cx="100"
            cy="100"
            r="84"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />

          {/* 12 Hour Markers */}
          {Array.from({ length: 12 }, (_, idx) => {
            const angle = idx * 30;
            const isQuarter = idx % 3 === 0;
            return (
              <line
                key={idx}
                x1="100"
                y1={isQuarter ? '16' : '19'}
                x2="100"
                y2={isQuarter ? '28' : '25'}
                stroke={isQuarter ? '#36C5F0' : '#A78BFA'}
                strokeWidth={isQuarter ? '3' : '1.8'}
                strokeLinecap="round"
                transform={`rotate(${angle} 100 100)`}
              />
            );
          })}

          {/* Hour Hand */}
          <line
            x1="100"
            y1="106"
            x2="100"
            y2="52"
            stroke="#F8FAFC"
            strokeWidth="5.5"
            strokeLinecap="round"
            transform={`rotate(${hourDeg} 100 100)`}
          />

          {/* Minute Hand */}
          <line
            x1="100"
            y1="108"
            x2="100"
            y2="34"
            stroke="#C4B5FD"
            strokeWidth="3.5"
            strokeLinecap="round"
            transform={`rotate(${minDeg} 100 100)`}
          />

          {/* Second Hand */}
          <line
            x1="100"
            y1="116"
            x2="100"
            y2="26"
            stroke="#36C5F0"
            strokeWidth="1.8"
            strokeLinecap="round"
            transform={`rotate(${secDeg} 100 100)`}
          />

          {/* Center 3D Jewel Cap */}
          <circle cx="100" cy="100" r="6" fill="#7545F5" stroke="#36C5F0" strokeWidth="2" />
        </svg>

        {/* Subtle Top Glass Specular Arc */}
        <div className="pointer-events-none absolute inset-x-6 top-2.5 h-8 rounded-full bg-gradient-to-b from-white/15 to-transparent" />
      </div>

      {/* Live Digital Clock */}
      <div className="text-center flex flex-col items-center gap-0.5">
        <div className="font-mono text-2xl font-bold tracking-tight text-on-surface tabular-nums">
          {digitalTime}
        </div>
        <div className="font-body text-body-sm text-secondary font-medium">
          {dateLine}
        </div>
      </div>
    </div>
  );
}
