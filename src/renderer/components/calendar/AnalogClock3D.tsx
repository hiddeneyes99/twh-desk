interface AnalogClock3DProps {
  now: Date;
  showSeconds?: boolean;
  size?: number;
  className?: string;
}

const HOUR_MARKS = Array.from({ length: 12 }, (_, i) => i);
const MINUTE_MARKS = Array.from({ length: 60 }, (_, i) => i);

export function AnalogClock3D({
  now,
  showSeconds = true,
  size = 192,
  className = '',
}: AnalogClock3DProps) {
  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;

  const secDeg = seconds * 6;
  const minDeg = minutes * 6;
  const hourDeg = hours * 30;

  return (
    <div
      className={`relative mx-auto select-none flex items-center justify-center ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: '720px',
      }}
      aria-label={`Analog clock showing ${now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`}
    >
      {/* Ambient 3D outer pedestal shadow */}
      <div
        className="absolute inset-1 rounded-full"
        style={{
          background:
            'radial-gradient(circle at 30% 25%, rgba(117, 69, 245, 0.28), rgba(54, 197, 240, 0.12) 45%, rgba(8, 13, 27, 0.85) 75%)',
          boxShadow:
            '0 18px 34px -10px rgba(4, 8, 20, 0.78), 0 0 24px -6px rgba(117, 69, 245, 0.28)',
          transform: 'rotateX(6deg)',
        }}
        aria-hidden="true"
      />

      {/* Metallic 3D machined bezel */}
      <div
        className="relative w-full h-full rounded-full p-[9px] flex items-center justify-center"
        style={{
          background:
            'conic-gradient(from 215deg, #3a496e 0deg, #1b253d 70deg, #4b5c86 140deg, #131c31 220deg, #2f3e60 300deg, #3a496e 360deg)',
          boxShadow:
            'inset 0 2px 3px rgba(255, 255, 255, 0.22), inset 0 -3px 6px rgba(0, 0, 0, 0.75), 0 8px 20px rgba(4, 8, 20, 0.55)',
          transform: 'rotateX(6deg)',
        }}
      >
        {/* Inner chamfered metallic ring */}
        <div
          className="relative w-full h-full rounded-full p-[4px] flex items-center justify-center"
          style={{
            background:
              'linear-gradient(145deg, #0b1122 0%, #263452 50%, #0b1122 100%)',
            boxShadow:
              'inset 0 2px 6px rgba(0, 0, 0, 0.85), 0 1px 0 rgba(255, 255, 255, 0.08)',
          }}
        >
          {/* Recessed nocturnal glass dial */}
          <div
            className="relative w-full h-full rounded-full overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 50% 42%, #17223b 0%, #0c1224 62%, #070b17 100%)',
              boxShadow:
                'inset 0 8px 18px rgba(0, 0, 0, 0.85), inset 0 0 0 1px rgba(167, 139, 250, 0.16)',
            }}
          >
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full"
              aria-hidden="true"
            >
              <defs>
                <filter id="twh-hand-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow
                    dx="0"
                    dy="2.5"
                    stdDeviation="1.8"
                    floodColor="#020617"
                    floodOpacity="0.75"
                  />
                </filter>
                <linearGradient id="twh-dial-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.35" />
                  <stop offset="50%" stopColor="#36C5F0" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#7545F5" stopOpacity="0.35" />
                </linearGradient>
              </defs>

              {/* Concentric chapter ring */}
              <circle
                cx="100"
                cy="100"
                r="88"
                fill="none"
                stroke="url(#twh-dial-ring)"
                strokeWidth="1"
              />
              <circle
                cx="100"
                cy="100"
                r="52"
                fill="none"
                stroke="rgba(146, 155, 176, 0.12)"
                strokeWidth="0.75"
                strokeDasharray="2 4"
              />

              {/* 60 minute ticks */}
              {MINUTE_MARKS.map((m) => {
                if (m % 5 === 0) return null;
                const angle = m * 6;
                return (
                  <line
                    key={`m-${m}`}
                    x1="100"
                    y1="14"
                    x2="100"
                    y2="18.5"
                    stroke="rgba(146, 155, 176, 0.4)"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    transform={`rotate(${angle} 100 100)`}
                  />
                );
              })}

              {/* 12 hour markers */}
              {HOUR_MARKS.map((h) => {
                const angle = h * 30;
                const isCardinal = h % 3 === 0;
                return (
                  <line
                    key={`h-${h}`}
                    x1="100"
                    y1="12.5"
                    x2="100"
                    y2={isCardinal ? '24' : '21'}
                    stroke={isCardinal ? '#36C5F0' : '#E8DEFF'}
                    strokeWidth={isCardinal ? '2.8' : '2'}
                    strokeLinecap="round"
                    transform={`rotate(${angle} 100 100)`}
                  />
                );
              })}

              {/* Subtle TWH brand mark */}
              <text
                x="100"
                y="64"
                textAnchor="middle"
                fill="rgba(167, 139, 250, 0.7)"
                fontSize="8.5"
                fontWeight="700"
                letterSpacing="2.2"
                fontFamily="Spline Sans Mono, monospace"
              >
                TWH
              </text>

              {/* Hour hand */}
              <g
                transform={`rotate(${hourDeg} 100 100)`}
                filter="url(#twh-hand-shadow)"
              >
                <polygon
                  points="96.8,108 98.2,52 100,47 101.8,52 103.2,108"
                  fill="#F1F3FA"
                />
              </g>

              {/* Minute hand */}
              <g
                transform={`rotate(${minDeg} 100 100)`}
                filter="url(#twh-hand-shadow)"
              >
                <polygon
                  points="97.8,112 98.8,31 100,25 101.2,31 102.2,112"
                  fill="#E8DEFF"
                />
              </g>

              {/* Second hand */}
              {showSeconds && (
                <g
                  transform={`rotate(${secDeg} 100 100)`}
                  filter="url(#twh-hand-shadow)"
                >
                  <line
                    x1="100"
                    y1="120"
                    x2="100"
                    y2="22"
                    stroke="#36C5F0"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <circle cx="100" cy="116" r="2.2" fill="#36C5F0" />
                </g>
              )}

              {/* Center metallic jewel pin */}
              <circle
                cx="100"
                cy="100"
                r="6.2"
                fill="#111A2E"
                stroke="#A78BFA"
                strokeWidth="1.8"
              />
              <circle cx="100" cy="100" r="2.5" fill="#36C5F0" />
            </svg>

            {/* Curved glass specular dome highlight */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 36%, rgba(255, 255, 255, 0) 56%)',
              }}
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
