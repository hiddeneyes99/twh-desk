import { useEffect, useState } from 'react';
import type { WidgetStyleConfig } from '../../../../shared/widgets';

interface DigitalClockWidgetProps {
  settings: Record<string, unknown>;
  styleConfig: WidgetStyleConfig;
}

export function DigitalClockWidget({
  settings,
  styleConfig,
}: DigitalClockWidgetProps) {
  const [now, setNow] = useState(() => new Date());
  const [use24h, setUse24h] = useState(settings.timeFormat === '24h');
  const showSeconds = settings.showSeconds !== false;

  useEffect(() => {
    setUse24h(settings.timeFormat === '24h');
  }, [settings.timeFormat]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rawHours = now.getHours();
  const period = rawHours >= 12 ? 'PM' : 'AM';
  const displayHours = use24h ? rawHours : rawHours % 12 || 12;

  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const dateText = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="flex h-full flex-col items-center justify-center text-center gap-1.5">
      <div className="flex items-baseline gap-1.5">
        <span className="font-headline text-[34px] font-extrabold tracking-tight tabular-nums leading-none">
          {hh}:{mm}
        </span>
        {showSeconds && (
          <span
            className="font-mono text-[15px] font-medium tabular-nums"
            style={{ color: styleConfig.accentColor }}
          >
            :{ss}
          </span>
        )}
        {!use24h && (
          <span className="font-label text-[12px] font-semibold opacity-80 ml-0.5">
            {period}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 text-[11px] opacity-75">
        <span className="font-body tabular-nums">{dateText}</span>
        <button
          type="button"
          onClick={() => setUse24h((prev) => !prev)}
          className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] hover:bg-white/15 transition-colors"
          title="Toggle 12h / 24h"
        >
          {use24h ? '24H' : '12H'}
        </button>
      </div>
    </div>
  );
}
