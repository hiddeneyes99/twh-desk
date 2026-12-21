import type { AppSettings } from '../../shared/settings';

export type DateFormatSetting = AppSettings['general']['dateFormat'];
export type TimeFormatSetting = AppSettings['general']['timeFormat'];

const TIMEZONE_IANA_MAP: Record<string, string> = {
  'UTC+05:30 IST': 'Asia/Kolkata',
  'UTC-08:00 Pacific': 'America/Los_Angeles',
  'UTC+00:00 UTC': 'UTC',
  'UTC+01:00 CET': 'Europe/Berlin',
};

export function resolveIanaTimezone(timezone?: string): string {
  if (!timezone) {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }
  return (
    TIMEZONE_IANA_MAP[timezone] ??
    Intl.DateTimeFormat().resolvedOptions().timeZone ??
    'UTC'
  );
}

/**
 * Returns a Date whose local getters (getFullYear, getMonth, getDate,
 * getHours, getMinutes, getSeconds) reflect the wall-clock time in `timezone`.
 */
export function getZonedDate(date: Date, timezone?: string): Date {
  const tz = resolveIanaTimezone(timezone);
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === type)?.value ?? '0');
    const hour = get('hour') % 24;
    return new Date(
      get('year'),
      get('month') - 1,
      get('day'),
      hour,
      get('minute'),
      get('second'),
      date.getMilliseconds()
    );
  } catch {
    return date;
  }
}

export function formatDateBySetting(
  input: Date | string,
  dateFormat: DateFormatSetting,
  options?: { withWeekday?: boolean; timezone?: string }
): string {
  const raw = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(raw.getTime())) return String(input);
  const d = options?.timezone ? getZonedDate(raw, options.timezone) : raw;

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  if (dateFormat === 'YYYY-MM-DD') {
    return options?.withWeekday
      ? `${d.toLocaleDateString('en-US', { weekday: 'short' })} · ${y}-${m}-${day}`
      : `${y}-${m}-${day}`;
  }
  if (dateFormat === 'MM/DD/YYYY') {
    return options?.withWeekday
      ? `${d.toLocaleDateString('en-US', { weekday: 'short' })} · ${m}/${day}/${y}`
      : `${m}/${day}/${y}`;
  }

  // 'DD MMM YYYY'
  const formatted = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return options?.withWeekday
    ? `${d.toLocaleDateString('en-US', { weekday: 'short' })} · ${formatted}`
    : formatted;
}

export function formatTimeBySetting(
  date: Date,
  timeFormat: TimeFormatSetting,
  options?: { withSeconds?: boolean; timezone?: string }
): string {
  const d = options?.timezone ? getZonedDate(date, options.timezone) : date;
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    ...(options?.withSeconds ? { second: '2-digit' } : {}),
    hour12: timeFormat !== '24-hour',
  });
}
