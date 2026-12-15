import {
  DEFAULT_SETTINGS,
  type SettingsSectionKey,
  type SettingsState,
} from '../../../shared/settings';
import { BaseRepository } from './base-repository';

interface RawSettingsRow extends Record<string, unknown> {
  key: string;
  value_json: string;
  updated_at: string;
}

const SECTION_KEYS: readonly SettingsSectionKey[] = [
  'general',
  'appearance',
  'dashboard',
  'tasks',
  'projects',
  'notesFiles',
  'calendar',
  'notifications',
  'widgets',
  'dataStorage',
  'privacySecurity',
  'integrations',
  'aboutUpdates',
] as const;

function cloneDefaults(): SettingsState {
  return {
    general: { ...DEFAULT_SETTINGS.general },
    appearance: { ...DEFAULT_SETTINGS.appearance },
    dashboard: {
      ...DEFAULT_SETTINGS.dashboard,
      visibleCards: [...DEFAULT_SETTINGS.dashboard.visibleCards],
      cardOrder: [...DEFAULT_SETTINGS.dashboard.cardOrder],
    },
    tasks: { ...DEFAULT_SETTINGS.tasks },
    projects: { ...DEFAULT_SETTINGS.projects },
    notesFiles: { ...DEFAULT_SETTINGS.notesFiles },
    calendar: { ...DEFAULT_SETTINGS.calendar },
    notifications: { ...DEFAULT_SETTINGS.notifications },
    widgets: { ...DEFAULT_SETTINGS.widgets },
    dataStorage: { ...DEFAULT_SETTINGS.dataStorage },
    privacySecurity: { ...DEFAULT_SETTINGS.privacySecurity },
    integrations: { ...DEFAULT_SETTINGS.integrations },
    aboutUpdates: { ...DEFAULT_SETTINGS.aboutUpdates },
  };
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function mergeSection<K extends SettingsSectionKey>(
  section: K,
  raw: unknown
): SettingsState[K] {
  const defaults = cloneDefaults()[section];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const merged = {
    ...defaults,
    ...(raw as Record<string, unknown>),
  } as SettingsState[K];

  switch (section) {
    case 'dashboard': {
      const dash = merged as SettingsState['dashboard'];
      const dDef = DEFAULT_SETTINGS.dashboard;
      dash.visibleCards = Array.isArray(dash.visibleCards)
        ? dash.visibleCards.filter((item): item is string => typeof item === 'string')
        : [...dDef.visibleCards];
      dash.cardOrder = Array.isArray(dash.cardOrder)
        ? dash.cardOrder.filter((item): item is string => typeof item === 'string')
        : [...dDef.cardOrder];
      dash.focusDurationMinutes = Math.round(
        clampNumber(dash.focusDurationMinutes, dDef.focusDurationMinutes, 1, 180)
      );
      break;
    }
    case 'notesFiles': {
      const nf = merged as SettingsState['notesFiles'];
      nf.autosaveDebounceMs = Math.round(
        clampNumber(nf.autosaveDebounceMs, DEFAULT_SETTINGS.notesFiles.autosaveDebounceMs, 150, 10_000)
      );
      break;
    }
    case 'notifications': {
      const notif = merged as SettingsState['notifications'];
      notif.dueReminderLeadMinutes = Math.round(
        clampNumber(
          notif.dueReminderLeadMinutes,
          DEFAULT_SETTINGS.notifications.dueReminderLeadMinutes,
          0,
          1440
        )
      );
      break;
    }
    case 'widgets': {
      const w = merged as SettingsState['widgets'];
      w.defaultOpacity = Number(
        clampNumber(w.defaultOpacity, DEFAULT_SETTINGS.widgets.defaultOpacity, 0.2, 1).toFixed(2)
      );
      w.metricsPollingIntervalMs = Math.round(
        clampNumber(
          w.metricsPollingIntervalMs,
          DEFAULT_SETTINGS.widgets.metricsPollingIntervalMs,
          500,
          60_000
        )
      );
      break;
    }
    case 'dataStorage': {
      const ds = merged as SettingsState['dataStorage'];
      ds.autoBackupIntervalHours = Math.round(
        clampNumber(
          ds.autoBackupIntervalHours,
          DEFAULT_SETTINGS.dataStorage.autoBackupIntervalHours,
          1,
          720
        )
      );
      ds.maxBackupCount = Math.round(
        clampNumber(ds.maxBackupCount, DEFAULT_SETTINGS.dataStorage.maxBackupCount, 1, 100)
      );
      break;
    }
    case 'privacySecurity': {
      const ps = merged as SettingsState['privacySecurity'];
      // Local-only policy: telemetry is permanently disabled
      ps.telemetryEnabled = false;
      break;
    }
    default:
      break;
  }

  return merged;
}

export class SettingsRepository extends BaseRepository {
  public async getAll(): Promise<SettingsState> {
    const rows = await this.db.query<RawSettingsRow>(
      'SELECT key, value_json, updated_at FROM settings;'
    );
    const state = cloneDefaults();
    const rowMap = new Map<string, string>();
    for (const row of rows) {
      rowMap.set(row.key, row.value_json);
    }

    for (const section of SECTION_KEYS) {
      const rawJson = rowMap.get(section);
      if (!rawJson) continue;
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        state[section] = mergeSection(section, parsed) as never;
      } catch {
        // Corrupt JSON falls back cleanly to DEFAULT_SETTINGS
      }
    }

    return state;
  }

  public async getSection<K extends SettingsSectionKey>(
    section: K
  ): Promise<SettingsState[K]> {
    const row = await this.db.queryOne<RawSettingsRow>(
      'SELECT key, value_json, updated_at FROM settings WHERE key = ?;',
      [section]
    );
    if (!row) {
      return cloneDefaults()[section];
    }
    try {
      return mergeSection(section, JSON.parse(row.value_json) as unknown);
    } catch {
      return cloneDefaults()[section];
    }
  }

  public async updateSection<K extends SettingsSectionKey>(
    section: K,
    patch: Partial<SettingsState[K]>
  ): Promise<SettingsState> {
    const current = await this.getSection(section);
    const merged = mergeSection(section, {
      ...current,
      ...patch,
    });
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO settings (key, value_json, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value_json = excluded.value_json,
          updated_at = excluded.updated_at;
      `,
      [section, JSON.stringify(merged), now]
    );

    return this.getAll();
  }

  public async resetAll(): Promise<SettingsState> {
    const defaults = cloneDefaults();
    const now = new Date().toISOString();
    await this.db.runInTransaction(
      SECTION_KEYS.map((section) => ({
        sql: `
          INSERT INTO settings (key, value_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value_json = excluded.value_json,
            updated_at = excluded.updated_at;
        `,
        params: [section, JSON.stringify(defaults[section]), now],
      }))
    );
    return defaults;
  }
}
