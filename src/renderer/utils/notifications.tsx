import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReminderRecord } from '../../shared/reminders';
import type { NotificationHistoryItem } from '../../shared/settings';
import { useAppSettings } from '../contexts/SettingsContext';
import { DATA_CHANGED_EVENT } from './data-sync';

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

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(sound === 'Chime' ? 2400 : 1500, now);
    filter.Q.setValueAtTime(0.7, now);
    filter.connect(ctx.destination);

    const playTone = (
      freq: number,
      start: number,
      dur: number,
      vol: number,
      type: OscillatorType = 'sine'
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    if (sound === 'Subtle Pulse') {
      playTone(440, now, 0.34, 0.11, 'sine');
      playTone(880, now, 0.22, 0.035, 'sine');
      playTone(659.25, now + 0.06, 0.36, 0.075, 'sine');
      window.setTimeout(() => void ctx.close(), 550);
    } else {
      playTone(523.25, now, 0.72, 0.085, 'sine');
      playTone(659.25, now + 0.055, 0.75, 0.075, 'sine');
      playTone(783.99, now + 0.11, 0.8, 0.07, 'sine');
      playTone(1174.66, now + 0.165, 0.9, 0.045, 'sine');
      playTone(1177.5, now + 0.165, 0.9, 0.025, 'triangle');
      window.setTimeout(() => void ctx.close(), 1200);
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
  reminderId?: string;
}

const KIND_STYLE: Record<
  NotificationHistoryItem['kind'],
  {
    label: string;
    icon: string;
    accentHex: string;
    glow: string;
    badge: string;
  }
> = {
  Task: {
    label: 'Task Due',
    icon: 'task_alt',
    accentHex: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.2)',
    badge: 'bg-warning/15 text-warning border-warning/35',
  },
  Subtask: {
    label: 'Subtask',
    icon: 'checklist',
    accentHex: '#C084FC',
    glow: 'rgba(192, 132, 252, 0.22)',
    badge: 'bg-tertiary/15 text-tertiary border-tertiary/35',
  },
  Project: {
    label: 'Project',
    icon: 'folder_special',
    accentHex: '#60A5FA',
    glow: 'rgba(96, 165, 250, 0.2)',
    badge: 'bg-primary/20 text-secondary border-primary/35',
  },
  Note: {
    label: 'Note Alert',
    icon: 'description',
    accentHex: '#F472B6',
    glow: 'rgba(244, 114, 182, 0.2)',
    badge: 'bg-secondary/15 text-secondary border-secondary/35',
  },
  Event: {
    label: 'Calendar',
    icon: 'event',
    accentHex: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.2)',
    badge: 'bg-secondary/15 text-secondary border-secondary/35',
  },
  Milestone: {
    label: 'Milestone',
    icon: 'flag',
    accentHex: '#34D399',
    glow: 'rgba(52, 211, 153, 0.2)',
    badge: 'bg-success/15 text-success border-success/35',
  },
  System: {
    label: 'TWH Desk',
    icon: 'notifications_active',
    accentHex: '#A78BFA',
    glow: 'rgba(139, 92, 246, 0.22)',
    badge: 'bg-primary/20 text-tertiary border-primary/35',
  },
};

export function NotificationEngine() {
  const { settings, updateSettings } = useAppSettings();
  const firedKeysRef = useRef<Set<string>>(new Set());
  const inFlightReminderIdsRef = useRef<Set<string>>(new Set());
  const [banners, setBanners] = useState<BannerToast[]>([]);

  const emitNotification = useCallback(
    async (
      key: string,
      title: string,
      body: string,
      kind: NotificationHistoryItem['kind'],
      reminderId?: string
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
        { id: bannerId, title, body: safeBody, kind, time: timeStr, reminderId },
      ]);
      window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== bannerId));
      }, 7500);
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

      // Check custom Notification Timing reminders (Tasks, Subtasks, Projects, Notes)
      try {
        const reminders: ReminderRecord[] = await api.listReminders();
        const dueReminders = reminders.filter(
          (r) =>
            r.isEnabled &&
            !r.isCompleted &&
            r.nextFireAt !== null &&
            new Date(r.nextFireAt).getTime() <= now.getTime()
        );
        if (dueReminders.length > 0) {
          const [tasks, projects] = await Promise.all([
            api.listTasks().catch(() => []),
            api.listProjects().catch(() => []),
          ]);
          const taskMap = new Map(tasks.map((t) => [t.id, t]));
          const projectMap = new Map(projects.map((p) => [p.id, p]));

          for (const r of dueReminders) {
            if (inFlightReminderIdsRef.current.has(r.id)) continue;

            // Stop automatically if item is completed and rule is until_completed
            if (r.stopRule === 'until_completed') {
              let targetDone = false;
              if (r.targetType === 'task') {
                const t = taskMap.get(r.targetId);
                targetDone = !t || t.status === 'completed';
              } else if (r.targetType === 'subtask') {
                const parent = r.parentId ? taskMap.get(r.parentId) : undefined;
                const sub = parent?.subtasks.find((s) => s.id === r.targetId);
                targetDone = !sub || sub.isCompleted || parent?.status === 'completed';
              } else if (r.targetType === 'project') {
                const p = projectMap.get(r.targetId);
                targetDone = !p || p.status === 'completed' || p.status === 'archived';
              }
              if (targetDone) {
                await api.updateReminder(r.id, {
                  isCompleted: true,
                  isEnabled: false,
                });
                continue;
              }
            }

            inFlightReminderIdsRef.current.add(r.id);
            try {
              const updated = await api.recordReminderFired(r.id);
              const kindLabel =
                r.targetType === 'subtask'
                  ? 'Subtask'
                  : r.targetType === 'project'
                  ? 'Project'
                  : r.targetType === 'note'
                  ? 'Note'
                  : 'Task';
              const progressSuffix =
                r.stopRule === 'count' && r.maxCount
                  ? ` (${updated.fireCount}/${r.maxCount})`
                  : r.stopRule === 'until_completed'
                  ? ' · Until completed'
                  : r.frequency === 'daily'
                  ? ' · Daily'
                  : '';
              const titleText =
                r.targetType === 'subtask'
                  ? `Subtask Reminder${progressSuffix}`
                  : r.targetType === 'project'
                  ? `Project Reminder${progressSuffix}`
                  : r.targetType === 'note'
                  ? `Note Reminder${progressSuffix}`
                  : `Task Reminder${progressSuffix}`;
              const bodyText = r.note
                ? `${r.title} — ${r.note}`
                : r.title;
              await emitNotification(
                `rem-${r.id}-${updated.fireCount}-${Date.now()}`,
                titleText,
                bodyText,
                kindLabel,
                r.id
              );
            } finally {
              inFlightReminderIdsRef.current.delete(r.id);
            }
          }
        }
      } catch {
        // ignore transient IPC error
      }
    };

    const initTimer = window.setTimeout(() => void checkReminders(), 2000);
    const interval = window.setInterval(() => void checkReminders(), 15_000);
    const onDataChange = () => void checkReminders();
    window.addEventListener(DATA_CHANGED_EVENT, onDataChange);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      window.removeEventListener(DATA_CHANGED_EVENT, onDataChange);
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
            style={{
              backgroundImage: `radial-gradient(120% 90% at 0% 0%, ${style.glow}, transparent 58%)`,
              boxShadow:
                '0 20px 44px -12px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
            }}
            className="pointer-events-auto group animate-modal-enter rounded-2xl border border-outline/80 bg-surface-container/95 backdrop-blur-xl overflow-hidden"
          >
            <div className="p-3.5 flex items-start gap-3">
              <div
                className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${style.badge}`}
              >
                <span
                  className="material-symbols-outlined text-lg"
                  aria-hidden="true"
                >
                  {style.icon}
                </span>
                <span
                  className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: style.accentHex,
                    boxShadow: `0 0 8px ${style.accentHex}`,
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono text-[11px] uppercase tracking-wider font-semibold"
                    style={{ color: style.accentHex }}
                  >
                    {style.label}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[11px] text-on-surface-variant">
                      {b.time}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBanners((prev) => prev.filter((x) => x.id !== b.id))
                      }
                      aria-label="Dismiss notification"
                      className="opacity-60 hover:opacity-100 text-on-surface-variant hover:text-on-surface transition-opacity"
                    >
                      <span className="material-symbols-outlined text-sm">
                        close
                      </span>
                    </button>
                  </div>
                </div>
                <div className="font-title text-title-sm text-on-surface truncate mt-0.5">
                  {b.title}
                </div>
                <p className="font-body text-body-sm text-on-surface-variant line-clamp-2 mt-0.5">
                  {b.body}
                </p>
                {b.reminderId && (
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const rid = b.reminderId;
                        setBanners((prev) => prev.filter((x) => x.id !== b.id));
                        if (rid) {
                          void window.twhDesk?.updateReminder(rid, {
                            isCompleted: true,
                            isEnabled: false,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-success/35 bg-success/15 px-2 py-0.5 font-label text-[11px] text-success hover:bg-success/25 transition-colors"
                    >
                      <span className="material-symbols-outlined text-xs">
                        check_circle
                      </span>
                      <span>Mark Done</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="h-[2px] w-full bg-outline-variant/40">
              <div
                className="h-full w-full opacity-85"
                style={{
                  background: `linear-gradient(90deg, ${style.accentHex}, transparent)`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
