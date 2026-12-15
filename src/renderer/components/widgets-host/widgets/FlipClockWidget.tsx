import { useEffect, useState } from 'react';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface FlipClockWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

function FlipTile({
  value,
  label,
  accentColor,
}: {
  value: string;
  label: string;
  accentColor: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        className="relative flex h-14 w-16 items-center justify-center rounded-md border border-white/15 bg-black/45 shadow-inner overflow-hidden"
        style={{
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.1), 0 4px 10px rgba(0,0,0,0.35)`,
        }}
      >
        <span className="font-headline text-[28px] font-extrabold tabular-nums tracking-tight">
          {value}
        </span>
        {/* Split-flap horizontal seam */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/60" />
        <div
          className="pointer-events-none absolute inset-x-0 top-1/2 h-px opacity-20"
          style={{ backgroundColor: accentColor, transform: 'translateY(1px)' }}
        />
      </div>
      <span className="font-mono text-[9px] uppercase tracking-wider opacity-60">
        {label}
      </span>
    </div>
  );
}

export function FlipClockWidget({
  settings,
  styleConfig,
}: FlipClockWidgetProps) {
  const [now, setNow] = useState(() => new Date());
  const use24h = settings.timeFormat === '24h';
  const showSeconds = settings.showSeconds !== false;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rawH = now.getHours();
  const period = rawH >= 12 ? 'PM' : 'AM';
  const h = use24h ? rawH : rawH % 12 || 12;

  const hh = String(h).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <div className="flex items-center gap-2">
        <FlipTile value={hh} label="hrs" accentColor={styleConfig.accentColor} />
        <span
          className="font-mono text-xl font-bold pb-4 opacity-70"
          style={{ color: styleConfig.accentColor }}
        >
          :
        </span>
        <FlipTile value={mm} label="min" accentColor={styleConfig.accentColor} />
        {showSeconds && (
          <>
            <span
              className="font-mono text-xl font-bold pb-4 opacity-70"
              style={{ color: styleConfig.accentColor }}
            >
              :
            </span>
            <FlipTile value={ss} label="sec" accentColor={styleConfig.accentColor} />
          </>
        )}
      </div>

      <div className="flex items-center gap-2 font-mono text-[10px] opacity-75">
        {!use24h && (
          <span
            className="rounded px-1.5 py-0.5 font-semibold"
            style={{
              backgroundColor: `${styleConfig.accentColor}26`,
              color: styleConfig.accentColor,
            }}
          >
            {period}
          </span>
        )}
        <span className="tabular-nums">
          {now.toLocaleDateString('en-GB', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          })}
        </span>
      </div>
    </div>
  );
}
