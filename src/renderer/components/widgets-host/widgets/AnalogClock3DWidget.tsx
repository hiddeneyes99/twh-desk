import { useEffect, useState } from 'react';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface AnalogClock3DWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

export function AnalogClock3DWidget({
  settings,
  styleConfig,
}: AnalogClock3DWidgetProps) {
  const [now, setNow] = useState(() => new Date());
  const showSeconds = settings.showSeconds !== false;
  const showDate = settings.showDate !== false;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const seconds = now.getSeconds();
  const minutes = now.getMinutes();
  const hours = now.getHours() % 12;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;

  const dateText = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <div
        className="relative flex items-center justify-center rounded-full p-1.5"
        style={{
          width: '154px',
          height: '154px',
          background:
            'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.14), rgba(8,13,27,0.85) 70%)',
          boxShadow: `0 10px 24px rgba(0,0,0,0.45), inset 0 1px 2px rgba(255,255,255,0.22), 0 0 0 1px ${styleConfig.accentColor}40`,
        }}
      >
        <svg viewBox="0 0 140 140" className="h-full w-full">
          <defs>
            <radialGradient id="twhClockDial" cx="35%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#1E2C4A" />
              <stop offset="65%" stopColor="#0C1224" />
              <stop offset="100%" stopColor="#080D1B" />
            </radialGradient>
            <linearGradient id="twhBezel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={styleConfig.accentColor} stopOpacity="0.65" />
              <stop offset="50%" stopColor="#36C5F0" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#080D1B" stopOpacity="0.9" />
            </linearGradient>
          </defs>

          {/* Outer metallic bezel */}
          <circle
            cx="70"
            cy="70"
            r="66"
            fill="url(#twhClockDial)"
            stroke="url(#twhBezel)"
            strokeWidth="3"
          />
          <circle
            cx="70"
            cy="70"
            r="59"
            fill="none"
            stroke="rgba(241,243,250,0.08)"
            strokeWidth="1"
          />

          {/* 12 hour markers */}
          {Array.from({ length: 12 }).map((_, idx) => {
            const angle = (idx * 30 * Math.PI) / 180;
            const isMajor = idx % 3 === 0;
            const r1 = isMajor ? 50 : 53;
            const r2 = 57;
            const x1 = 70 + r1 * Math.sin(angle);
            const y1 = 70 - r1 * Math.cos(angle);
            const x2 = 70 + r2 * Math.sin(angle);
            const y2 = 70 - r2 * Math.cos(angle);
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isMajor ? styleConfig.accentColor : 'rgba(241,243,250,0.4)'}
                strokeWidth={isMajor ? '2.4' : '1.3'}
                strokeLinecap="round"
              />
            );
          })}

          {/* Hour hand */}
          <g transform={`rotate(${hourDeg} 70 70)`}>
            <line
              x1="70"
              y1="74"
              x2="70"
              y2="38"
              stroke={styleConfig.textColor}
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>

          {/* Minute hand */}
          <g transform={`rotate(${minDeg} 70 70)`}>
            <line
              x1="70"
              y1="76"
              x2="70"
              y2="25"
              stroke={styleConfig.textColor}
              strokeOpacity="0.9"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>

          {/* Second hand */}
          {showSeconds && (
            <g transform={`rotate(${secDeg} 70 70)`}>
              <line
                x1="70"
                y1="82"
                x2="70"
                y2="20"
                stroke="#36C5F0"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Center hub */}
          <circle cx="70" cy="70" r="4.2" fill={styleConfig.accentColor} />
          <circle cx="70" cy="70" r="1.8" fill="#F1F3FA" />
        </svg>
      </div>

      {showDate && (
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/25 px-2.5 py-0.5 font-mono text-[11px] tabular-nums opacity-85">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: styleConfig.accentColor }}
          />
          <span>{dateText}</span>
        </div>
      )}
    </div>
  );
}
