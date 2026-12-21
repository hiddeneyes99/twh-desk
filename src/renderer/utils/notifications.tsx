import { useCallback, useEffect, useRef, useState } from 'react';
import type { NotificationHistoryItem } from '../../shared/settings';
import { useAppSettings } from '../contexts/SettingsContext';

export type NotificationSoundPreset = 'Subtle Pulse' | 'Chime' | 'Silent';

export function playNotificationSound(sound: NotificationSoundPreset): void {
  if (sound === 'Silent') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (sound === 'Subtle Pulse') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
      window.setTimeout(() => void ctx.close(), 350);
    } else {
      const notes = [587.33, 880];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.11;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
      window.setTimeout(() => void ctx.close(), 550);
    }
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}

function isInQuietHours(
  enabled: boolean,
  start: string,
  end: string,
  now: Date
): boolean {
  if (!enabled) return false;
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  return start <= end
    ? hhmm >= start && hhmm <= end
    : hhmm >= start || hhmm <= end;
}

function getLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface BannerToast {
  id: string;
  title: string;
  body: string;
  kind: NotificationHistoryItem['kind'];
  time: string;
}

const KIND_STYLE: Record<
  NotificationHistoryItem['kind'],
  { icon: string; border: string; badge: string; bar: string }
> = {
  Task: {
    icon: 'task_alt',
    border: 'border-l-warning',
    badge: 'bg-warning/15 text-warning border-warning/30',
    bar: 'bg-warning',
  },
  Event: {
    icon: 'event',
    border: 'border-l-secondary',
    badge: 'bg-secondary/15 text-secondary border-secondary/30',
    bar: 'bg-secondary',
  },
  Milestone: {
    icon: 'flag',
    border: 'border-l-success',
    badge: 'bg-success/15 text-success border-success/30',
    bar: 'bg-success',
  },
  System: {
    icon: 'notifications_active',
    border: 'border-l-primary',
    badge: 'bg-primary/20 text-tertiary border-primary/35',
    bar: 'bg-primary',
  },
};

export function NotificationEngine() {
  const { settings, updateSettings } = useAppSettings();
  const firedKeysRef = useRef<Set<string>>(new Set());
  const [banners, setBanners] = useState<BannerToast[]>([]);

  const emitNotification = useCallback(
    async (
      key: string,
      title: string,
      body: string,
      kind: NotificationHistoryItem['kind']
    ) => {
      if (firedKeysRef.current.has(key)) return;
      const now = new Date();
      if (
        !settings.notifications.enabled ||
        isInQuietHours(
          settings.notifications.quietHours,
          settings.notifications.quietStart,
          settings.notifications.quietEnd,
          now
        )
      ) {
        return;
      }
      firedKeysRef.current.add(key);

      const safeBody = settings.privacy.hideSensitive
        ? 'You have an active reminder in TWH Desk.'
        : body;

      const res = await window.twhDesk?.sendNotification({
        title,
        body: safeBody,
      });
      if (res && !res.delivered) return;

      playNotificationSound(settings.notifications.sound);

      const timeStr = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const bannerId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setBanners((prev) => [
        ...prev.slice(-2),
        { id: bannerId, title, body: safeBody, kind, time: timeStr },
      ]);
      window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== bannerId));
      }, 5000);
      updateSettings((prev) => ({
        ...prev,
        notifications: {
          ...prev.notifications,
          history: [
            {
              id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              title: settings.privacy.hideSensitive ? `${kind} Reminder` : body,
              time: timeStr,
              kind,
            },
            ...prev.notifications.history.slice(0, 14),
          ],
        },
      }));
    },
    [
      settings.notifications.enabled,
      settings.notifications.quietHours,
      settings.notifications.quietStart,
      settings.notifications.quietEnd,
      settings.notifications.sound,
      settings.privacy.hideSensitive,
      updateSettings,
    ]
  );

  useEffect(() => {
    const onMilestone = (ev: Event) => {
      if (!settings.notifications.enabled || !settings.notifications.milestones) {
        return;
      }
      const detail = (ev as CustomEvent<{ id?: string; title?: string }>).detail;
      const msTitle = detail?.title || 'Project milestone';
      void emitNotification(
        `ms-done-${detail?.id ?? msTitle}`,
        'Milestone Completed',
        `Milestone reached: ${msTitle}`,
        'Milestone'
      );
    };
    window.addEventListener('twh:milestone-completed', onMilestone);
    const onPreview = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          title?: string;
          body?: string;
          kind?: NotificationHistoryItem['kind'];
        }>
      ).detail;
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const bannerId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setBanners((prev) => [
        ...prev.slice(-2),
        {
          id: bannerId,
          title: detail?.title || 'TWH Desk',
          body: detail?.body || 'Desktop notifications and sound are active.',
          kind: detail?.kind || 'System',
          time: timeStr,
        },
      ]);
      window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== bannerId));
      }, 5000);
    };
    window.addEventListener('twh:preview-notification', onPreview);
    return () => {
      window.removeEventListener('twh:milestone-completed', onMilestone);
      window.removeEventListener('twh:preview-notification', onPreview);
    };
  }, [
    settings.notifications.enabled,
    settings.notifications.milestones,
    emitNotification,
  ]);

  useEffect(() => {
    if (!settings.notifications.enabled) return;

    const checkReminders = async () => {
      const api = window.twhDesk;
      if (!api) return;
      const now = new Date();
      if (
        isInQuietHours(
          settings.notifications.quietHours,
          settings.notifications.quietStart,
          settings.notifications.quietEnd,
          now
        )
      ) {
        return;
      }
      const todayKey = getLocalDateKey(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const lead = settings.notifications.reminderMinutesBefore;

      if (settings.notifications.upcomingEvents) {
        try {
          const events = await api.listCalendarEvents();
          for (const ev of events) {
            if (ev.eventDate !== todayKey || ev.isAllDay || !ev.startTime) {
              continue;
            }
            const [eh, em] = ev.startTime.split(':').map(Number);
            if (!Number.isFinite(eh) || !Number.isFinite(em)) continue;
            const diff = eh * 60 + em - nowMins;
            if (diff >= 0 && diff <= lead) {
              await emitNotification(
                `ev-${ev.id}-${todayKey}`,
                'Upcoming Event',
                `${ev.title} starts at ${ev.startTime}`,
                'Event'
              );
            }
          }
        } catch {
          // ignore transient IPC error
        }
      }

      if (settings.notifications.taskDeadlines) {
        try {
          const tasks = await api.listTasks();
          for (const t of tasks) {
            if (t.status === 'completed' || !t.dueDate) continue;
            const datePart = t.dueDate.slice(0, 10);
            if (datePart !== todayKey) continue;
            const timeMatch = t.dueDate.match(/T(\d{2}):(\d{2})/);
            if (timeMatch) {
              const th = Number(timeMatch[1]);
              const tm = Number(timeMatch[2]);
              const diff = th * 60 + tm - nowMins;
              if (diff >= 0 && diff <= lead) {
                await emitNotification(
                  `task-${t.id}-${todayKey}`,
                  'Task Deadline',
                  `Task due at ${timeMatch[1]}:${timeMatch[2]}: ${t.title}`,
                  'Task'
                );
              }
            } else {
              await emitNotification(
                `task-day-${t.id}-${todayKey}`,
                'Task Due Today',
                `Due today: ${t.title}`,
                'Task'
              );
            }
          }
        } catch {
          // ignore transient IPC error
        }
      }

      if (settings.notifications.milestones) {
        try {
          const projects = await api.listProjects();
          for (const p of projects) {
            for (const m of p.milestones) {
              if (m.isCompleted || !m.targetDate) continue;
              if (m.targetDate.slice(0, 10) === todayKey) {
                await emitNotification(
                  `ms-due-${m.id}-${todayKey}`,
                  'Milestone Due Today',
                  `${p.name}: ${m.title}`,
                  'Milestone'
                );
              }
            }
          }
        } catch {
          // ignore transient IPC error
        }
      }
    };

    const initTimer = window.setTimeout(() => void checkReminders(), 5000);
    const interval = window.setInterval(() => void checkReminders(), 30_000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [
    settings.notifications.enabled,
    settings.notifications.quietHours,
    settings.notifications.quietStart,
    settings.notifications.quietEnd,
    settings.notifications.upcomingEvents,
    settings.notifications.taskDeadlines,
    settings.notifications.milestones,
    settings.notifications.reminderMinutesBefore,
    emitNotification,
  ]);

  if (banners.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[85] flex flex-col gap-2.5 w-80 sm:w-96 pointer-events-none">
      {banners.map((b) => {
        const style = KIND_STYLE[b.kind] ?? KIND_STYLE.System;
        return (
          <div
            key={b.id}
            className={`pointer-events-auto animate-modal-enter rounded-xl border border-outline/80 border-l-[3px] ${style.border} bg-surface-container/95 shadow-2xl shadow-primary/25 backdrop-blur-md overflow-hidden`}
          >
            <div className="p-3.5 flex items-start gap-3">
              <span
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${style.badge}`}
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">
                  {style.icon}
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-title text-title-sm text-on-surface truncate">
                      {b.title}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${style.badge}`}
                    >
                      {b.kind}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-on-surface-variant shrink-0">
                    {b.time}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant line-clamp-2 mt-0.5">
                  {b.body}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setBanners((prev) => prev.filter((x) => x.id !== b.id))
                }
                aria-label="Dismiss notification"
                className="text-on-surface-variant hover:text-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
            <div className="h-0.5 w-full bg-outline-variant/40">
              <div className={`h-full ${style.bar} w-full opacity-80`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
