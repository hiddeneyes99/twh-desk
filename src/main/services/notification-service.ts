import fs from 'node:fs';
import { Notification, nativeImage } from 'electron';
import type { DatabaseAdapter } from '../db/adapter';
import type { SettingsState } from '../../shared/settings';
import type { AppRouteTarget, NotificationAlert } from '../../shared/workspace';

export interface NotificationServiceOptions {
  iconPath?: string;
  getAdapter: () => DatabaseAdapter | null;
  getSettings: () => Promise<SettingsState>;
  onNavigate?: (target: AppRouteTarget) => void;
}

interface RawTaskAlertRow extends Record<string, unknown> {
  id: string;
  title: string;
  due_date: string;
  priority: string;
}

interface RawEventAlertRow extends Record<string, unknown> {
  id: string;
  title: string;
  start_at: string;
  all_day: number;
  location: string;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class NotificationService {
  private readonly options: NotificationServiceOptions;
  private readonly sentKeys = new Set<string>();
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private launchOverdueChecked = false;

  constructor(options: NotificationServiceOptions) {
    this.options = options;
  }

  public start(intervalMs = 60_000): void {
    this.stop();
    void this.checkUpcomingReminders(true);
    this.intervalHandle = setInterval(() => {
      void this.checkUpcomingReminders(false);
    }, Math.max(15_000, intervalMs));
    this.intervalHandle.unref?.();
  }

  public stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  public async sendTestNotification(): Promise<boolean> {
    let silent = false;
    try {
      const settings = await this.options.getSettings();
      silent = !settings.notifications.soundEnabled;
    } catch {
      silent = false;
    }

    return this.notify({
      title: 'TWH Desk — Notifications Ready',
      body: 'Windows native alerts for deadlines, calendar events, and Focus Mode are active.',
      silent,
      target: { route: 'settings' },
    });
  }

  public notify(params: {
    title: string;
    body: string;
    silent?: boolean;
    target?: AppRouteTarget;
  }): boolean {
    if (!Notification.isSupported()) {
      return false;
    }

    const icon =
      this.options.iconPath && fs.existsSync(this.options.iconPath)
        ? nativeImage.createFromPath(this.options.iconPath)
        : undefined;

    const notification = new Notification({
      title: params.title,
      body: params.body,
      silent: params.silent ?? false,
      icon: icon && !icon.isEmpty() ? icon : undefined,
    });

    if (params.target && this.options.onNavigate) {
      const target = params.target;
      const navigate = this.options.onNavigate;
      notification.on('click', () => {
        navigate(target);
      });
    }

    notification.show();
    return true;
  }

  public async getNotificationAlerts(): Promise<NotificationAlert[]> {
    const adapter = this.options.getAdapter();
    if (!adapter) return [];

    const now = new Date();
    const todayIso = toIsoDate(now);
    const tomorrowIso = toIsoDate(new Date(now.getTime() + 24 * 60 * 60_000));

    const [overdueRows, dueTodayRows, eventRows] = await Promise.all([
      adapter.query<RawTaskAlertRow>(
        `
          SELECT id, title, due_date, priority
          FROM tasks
          WHERE status != 'completed'
            AND due_date IS NOT NULL
            AND due_date < ?
          ORDER BY due_date ASC
          LIMIT 25;
        `,
        [todayIso]
      ),
      adapter.query<RawTaskAlertRow>(
        `
          SELECT id, title, due_date, priority
          FROM tasks
          WHERE status != 'completed'
            AND due_date = ?
          ORDER BY sort_order ASC, created_at DESC
          LIMIT 25;
        `,
        [todayIso]
      ),
      adapter.query<RawEventAlertRow>(
        `
          SELECT id, title, start_at, all_day, location
          FROM calendar_events
          WHERE substr(start_at, 1, 10) >= ?
            AND substr(start_at, 1, 10) <= ?
          ORDER BY start_at ASC
          LIMIT 25;
        `,
        [todayIso, tomorrowIso]
      ),
    ]);

    const alerts: NotificationAlert[] = [];

    for (const row of overdueRows) {
      alerts.push({
        id: `overdue:${row.id}`,
        kind: 'overdue_task',
        title: row.title,
        subtitle: `Overdue · Due ${row.due_date}`,
        timestamp: row.due_date,
        target: { route: 'tasks', taskId: row.id },
      });
    }

    for (const row of dueTodayRows) {
      alerts.push({
        id: `due-today:${row.id}`,
        kind: 'due_today_task',
        title: row.title,
        subtitle: `Due today (${row.due_date})`,
        timestamp: row.due_date,
        target: { route: 'tasks', taskId: row.id },
      });
    }

    for (const row of eventRows) {
      const timePart =
        Number(row.all_day) === 1
          ? 'All day'
          : row.start_at.length > 10
          ? row.start_at.slice(11, 16)
          : row.start_at;
      const loc = row.location ? ` · ${row.location}` : '';
      alerts.push({
        id: `event:${row.id}`,
        kind: 'upcoming_event',
        title: row.title,
        subtitle: `${row.start_at.slice(0, 10)} ${timePart}${loc}`,
        timestamp: row.start_at,
        target: { route: 'calendar' },
      });
    }

    return alerts;
  }

  public async checkUpcomingReminders(isLaunchCheck = false): Promise<void> {
    const adapter = this.options.getAdapter();
    if (!adapter) return;

    let settings: SettingsState;
    try {
      settings = await this.options.getSettings();
    } catch {
      return;
    }

    if (!settings.notifications.nativeNotificationsEnabled) {
      return;
    }

    const silent = !settings.notifications.soundEnabled;
    const now = new Date();
    const todayIso = toIsoDate(now);

    if (
      isLaunchCheck &&
      !this.launchOverdueChecked &&
      settings.notifications.notifyOverdueOnLaunch
    ) {
      this.launchOverdueChecked = true;
      const overdueRow = await adapter.queryOne<{ cnt: number }>(
        `
          SELECT COUNT(*) AS cnt
          FROM tasks
          WHERE status != 'completed'
            AND due_date IS NOT NULL
            AND due_date < ?;
        `,
        [todayIso]
      );
      const overdueCount = Number(overdueRow?.cnt ?? 0);
      if (overdueCount > 0) {
        this.rememberAndNotify(
          `launch-overdue:${todayIso}`,
          {
            title: `${overdueCount} Overdue Task${overdueCount === 1 ? '' : 's'}`,
            body: 'Review overdue deadlines in My Tasks.',
            silent,
            target: { route: 'tasks' },
          }
        );
      }
    }

    const leadMs = Math.max(0, settings.notifications.dueReminderLeadMinutes) * 60_000;
    const windowEnd = new Date(now.getTime() + leadMs);
    const todayEvents = await adapter.query<RawEventAlertRow>(
      `
        SELECT id, title, start_at, all_day, location
        FROM calendar_events
        WHERE substr(start_at, 1, 10) = ?;
      `,
      [todayIso]
    );

    for (const ev of todayEvents) {
      if (Number(ev.all_day) === 1 || ev.start_at.length <= 10) continue;
      const eventStart = new Date(ev.start_at);
      if (Number.isNaN(eventStart.getTime())) continue;
      if (eventStart.getTime() >= now.getTime() && eventStart.getTime() <= windowEnd.getTime()) {
        this.rememberAndNotify(`event:${ev.id}:${ev.start_at}`, {
          title: `Upcoming Event: ${ev.title}`,
          body: ev.location
            ? `Starts at ${ev.start_at.slice(11, 16)} · ${ev.location}`
            : `Starts at ${ev.start_at.slice(11, 16)}`,
          silent,
          target: { route: 'calendar' },
        });
      }
    }

    const dueTodayTasks = await adapter.query<RawTaskAlertRow>(
      `
        SELECT id, title, due_date, priority
        FROM tasks
        WHERE status != 'completed'
          AND due_date = ?
        LIMIT 5;
      `,
      [todayIso]
    );

    for (const task of dueTodayTasks) {
      this.rememberAndNotify(`due-today:${task.id}:${todayIso}`, {
        title: 'Task Due Today',
        body: task.title,
        silent,
        target: { route: 'tasks', taskId: task.id },
      });
    }
  }

  private rememberAndNotify(
    key: string,
    payload: {
      title: string;
      body: string;
      silent: boolean;
      target?: AppRouteTarget;
    }
  ): void {
    if (this.sentKeys.has(key)) return;
    if (this.sentKeys.size >= 500) {
      this.sentKeys.clear();
    }
    this.sentKeys.add(key);
    this.notify(payload);
  }
}
