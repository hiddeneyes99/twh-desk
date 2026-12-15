interface DigitalClockCardProps {
  now: Date;
  timeFormat: '12h' | '24h';
  showSeconds?: boolean;
  onToggleTimeFormat?: () => void;
}

function getUtcOffsetLabel(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = String(Math.floor(abs / 60)).padStart(2, '0');
  const mins = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hours}:${mins}`;
}

export function DigitalClockCard({
  now,
  timeFormat,
  showSeconds = true,
  onToggleTimeFormat,
}: DigitalClockCardProps) {
  const rawHours = now.getHours();
  const displayHours =
    timeFormat === '12h'
      ? String(rawHours % 12 === 0 ? 12 : rawHours % 12).padStart(2, '0')
      : String(rawHours).padStart(2, '0');
  const displayMinutes = String(now.getMinutes()).padStart(2, '0');
  const displaySeconds = String(now.getSeconds()).padStart(2, '0');
  const meridiem = rawHours >= 12 ? 'PM' : 'AM';

  const dateLabel = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  const offsetLabel = getUtcOffsetLabel(now);

  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3.5 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
          <span className="h-2 w-2 rounded-full bg-tertiary" aria-hidden="true" />
          Live Time
        </span>
        {onToggleTimeFormat && (
          <button
            type="button"
            onClick={onToggleTimeFormat}
            className="rounded-sm border border-outline-variant bg-surface-container px-2 py-0.5 font-mono text-mono-sm text-on-surface-variant hover:border-secondary/50 hover:text-on-surface transition-colors"
            title="Switch between 24-hour and 12-hour clock"
          >
            {timeFormat.toUpperCase()}
          </button>
        )}
      </div>

      <div className="flex items-baseline gap-2">
        <span className="font-mono text-3xl font-semibold tracking-tight text-on-surface tabular-nums">
          {displayHours}:{displayMinutes}
          {showSeconds && (
            <span className="text-secondary text-xl ml-0.5">:{displaySeconds}</span>
          )}
        </span>
        {timeFormat === '12h' && (
          <span className="rounded-sm border border-primary/35 bg-primary-container px-1.5 py-0.5 font-mono text-mono-sm text-on-primary-container">
            {meridiem}
          </span>
        )}
      </div>

      <p className="font-body text-body-sm text-on-surface font-medium">
        {dateLabel}
      </p>

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/60 font-mono text-mono-sm text-on-surface-variant">
        <span className="truncate">{tzName}</span>
        <span className="shrink-0 text-tertiary">{offsetLabel}</span>
      </div>
    </div>
  );
}
