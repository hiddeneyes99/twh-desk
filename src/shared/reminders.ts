export type ReminderTargetType = 'task' | 'subtask' | 'project' | 'note';

export type ReminderFrequency = 'once' | 'daily' | 'interval';

export type ReminderStopRule =
  | 'once'
  | 'count'
  | 'until_completed'
  | 'forever';

export interface ReminderRecord {
  id: string;
  targetType: ReminderTargetType;
  targetId: string;
  parentId: string | null;
  title: string;
  note: string;
  frequency: ReminderFrequency;
  remindDate: string; // YYYY-MM-DD (local date)
  remindTime: string; // HH:MM (24-hour local time)
  repeatIntervalMinutes: number;
  stopRule: ReminderStopRule;
  maxCount: number | null;
  fireCount: number;
  lastFiredAt: string | null;
  nextFireAt: string | null;
  isEnabled: boolean;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReminderInput {
  targetType: ReminderTargetType;
  targetId: string;
  parentId?: string | null;
  title: string;
  note?: string;
  frequency?: ReminderFrequency;
  remindDate: string;
  remindTime: string;
  repeatIntervalMinutes?: number;
  stopRule?: ReminderStopRule;
  maxCount?: number | null;
  isEnabled?: boolean;
}

export interface UpdateReminderInput {
  title?: string;
  note?: string;
  frequency?: ReminderFrequency;
  remindDate?: string;
  remindTime?: string;
  repeatIntervalMinutes?: number;
  stopRule?: ReminderStopRule;
  maxCount?: number | null;
  isEnabled?: boolean;
  isCompleted?: boolean;
  resetCounter?: boolean;
}

export function getTodayLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultReminderTime(
  offsetMinutes = 30,
  now: Date = new Date()
): { remindDate: string; remindTime: string } {
  const next = new Date(now.getTime() + offsetMinutes * 60_000);
  return {
    remindDate: getTodayLocalDateKey(next),
    remindTime: `${String(next.getHours()).padStart(2, '0')}:${String(
      next.getMinutes()
    ).padStart(2, '0')}`,
  };
}

/** Parses YYYY-MM-DD + HH:MM in local wall-clock time. */
export function parseLocalDateTime(
  dateStr: string,
  timeStr: string
): Date | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const tm = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!dm || !tm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]) - 1;
  const day = Number(dm[3]);
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (hour > 23 || minute > 59 || month < 0 || month > 11 || day < 1 || day > 31) {
    return null;
  }
  const parsed = new Date(year, month, day, hour, minute, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function clampRepeatIntervalMinutes(minutes?: number): number {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n < 1) return 30;
  return Math.min(1440, Math.round(n));
}

/** Computes initial ISO trigger timestamp when a reminder is created or edited. */
export function computeInitialNextFireAt(
  params: {
    frequency: ReminderFrequency;
    remindDate: string;
    remindTime: string;
    isEnabled: boolean;
    isCompleted: boolean;
  },
  now: Date = new Date()
): string | null {
  if (!params.isEnabled || params.isCompleted) return null;
  const scheduled = parseLocalDateTime(params.remindDate, params.remindTime);
  if (!scheduled) return null;

  if (params.frequency === 'daily') {
    // Allow up to 60s grace if user picked the current minute; otherwise move past today's slot to tomorrow
    const candidate = new Date(scheduled.getTime());
    if (candidate.getTime() < now.getTime() - 60_000) {
      while (candidate.getTime() < now.getTime() - 60_000) {
        candidate.setDate(candidate.getDate() + 1);
      }
    }
    return candidate.toISOString();
  }

  return scheduled.toISOString();
}

/** Computes next state immediately after a notification has fired. */
export function computeNextFireAfterTrigger(
  reminder: Pick<
    ReminderRecord,
    | 'frequency'
    | 'remindTime'
    | 'repeatIntervalMinutes'
    | 'stopRule'
    | 'maxCount'
    | 'fireCount'
    | 'nextFireAt'
  >,
  firedAt: Date = new Date()
): {
  fireCount: number;
  lastFiredAt: string;
  nextFireAt: string | null;
  isEnabled: boolean;
  isCompleted: boolean;
} {
  const nextFireCount = reminder.fireCount + 1;
  const lastFiredAt = firedAt.toISOString();

  if (reminder.stopRule === 'once') {
    return {
      fireCount: nextFireCount,
      lastFiredAt,
      nextFireAt: null,
      isEnabled: false,
      isCompleted: true,
    };
  }

  if (
    reminder.stopRule === 'count' &&
    reminder.maxCount !== null &&
    nextFireCount >= Math.max(1, reminder.maxCount)
  ) {
    return {
      fireCount: nextFireCount,
      lastFiredAt,
      nextFireAt: null,
      isEnabled: false,
      isCompleted: true,
    };
  }

  if (reminder.frequency === 'daily') {
    const tm = /^(\d{2}):(\d{2})$/.exec(reminder.remindTime.trim());
    const hour = tm ? Number(tm[1]) : firedAt.getHours();
    const minute = tm ? Number(tm[2]) : firedAt.getMinutes();

    const base = reminder.nextFireAt ? new Date(reminder.nextFireAt) : new Date(firedAt);
    const nextLocal = new Date(
      Math.max(base.getTime(), firedAt.getTime())
    );
    nextLocal.setHours(hour, minute, 0, 0);
    // Advance by whole calendar days until strictly in the future relative to firedAt
    while (nextLocal.getTime() <= firedAt.getTime() + 60_000) {
      nextLocal.setDate(nextLocal.getDate() + 1);
    }
    return {
      fireCount: nextFireCount,
      lastFiredAt,
      nextFireAt: nextLocal.toISOString(),
      isEnabled: true,
      isCompleted: false,
    };
  }

  // 'interval' OR 'once' with count/until_completed repeats
  const stepMs = clampRepeatIntervalMinutes(reminder.repeatIntervalMinutes) * 60_000;
  const nextTrigger = new Date(firedAt.getTime() + stepMs);
  return {
    fireCount: nextFireCount,
    lastFiredAt,
    nextFireAt: nextTrigger.toISOString(),
    isEnabled: true,
    isCompleted: false,
  };
}

export function formatReminderSummary(r: ReminderRecord): string {
  const timeLabel = r.remindTime;
  const freqLabel =
    r.frequency === 'daily'
      ? `Daily at ${timeLabel}`
      : r.frequency === 'interval'
      ? `Every ${r.repeatIntervalMinutes}m from ${r.remindDate} ${timeLabel}`
      : `${r.remindDate} at ${timeLabel}`;

  if (r.isCompleted) {
    return `${freqLabel} · Completed (${r.fireCount} sent)`;
  }

  switch (r.stopRule) {
    case 'until_completed':
      return r.frequency === 'once'
        ? `${freqLabel} (every ${r.repeatIntervalMinutes}m until done)`
        : `${freqLabel} · Until completed`;
    case 'count': {
      const total = r.maxCount ?? 1;
      return r.frequency === 'once' && total > 1
        ? `${freqLabel} · ${r.fireCount}/${total} (${r.repeatIntervalMinutes}m gap)`
        : `${freqLabel} · ${r.fireCount}/${total} times`;
    }
    case 'forever':
      return `${freqLabel} · Ongoing`;
    default:
      return `${freqLabel} · 1 time`;
  }
}
