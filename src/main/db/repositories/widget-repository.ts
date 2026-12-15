import crypto from 'node:crypto';
import type { SqlOperation } from '../adapter';
import { BaseRepository } from './base-repository';
import type {
  SaveWidgetStylePresetInput,
  UpdateWidgetInput,
  WidgetInstanceRecord,
  WidgetLayoutPreset,
  WidgetStyleConfig,
  WidgetStylePreset,
  WidgetType,
  WidgetZMode,
} from '../../../shared/widgets';

const SEED_KEY = 'seed.widgets.v1';

export const VALID_WIDGET_TYPES: readonly WidgetType[] = [
  'analog_clock_3d',
  'digital_clock',
  'flip_clock',
  'mini_calendar',
  'todays_tasks',
  'upcoming_events',
  'focus_timer',
  'quick_notes',
  'project_progress',
  'daily_productivity',
  'system_monitor',
  'network_monitor',
];

const VALID_Z_MODES: readonly WidgetZMode[] = [
  'always_on_top',
  'desktop',
  'normal',
];

export interface WidgetDefaultMeta {
  title: string;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  defaultSettings: Record<string, unknown>;
}

export const WIDGET_DEFAULTS: Record<WidgetType, WidgetDefaultMeta> = {
  analog_clock_3d: {
    title: '3D Analog Clock',
    width: 240,
    height: 270,
    minWidth: 180,
    minHeight: 200,
    defaultSettings: { showSeconds: true, showDate: true },
  },
  digital_clock: {
    title: 'Digital Clock',
    width: 280,
    height: 150,
    minWidth: 200,
    minHeight: 110,
    defaultSettings: { timeFormat: '12h', showSeconds: true },
  },
  flip_clock: {
    title: 'Flip Clock',
    width: 310,
    height: 165,
    minWidth: 230,
    minHeight: 130,
    defaultSettings: { timeFormat: '12h', showSeconds: true },
  },
  mini_calendar: {
    title: 'Mini Calendar',
    width: 290,
    height: 310,
    minWidth: 240,
    minHeight: 250,
    defaultSettings: { weekStartsOn: 'monday' },
  },
  todays_tasks: {
    title: "Today's Tasks",
    width: 330,
    height: 350,
    minWidth: 250,
    minHeight: 220,
    defaultSettings: { maxItems: 6 },
  },
  upcoming_events: {
    title: 'Upcoming Events',
    width: 320,
    height: 300,
    minWidth: 240,
    minHeight: 200,
    defaultSettings: { daysAhead: 7 },
  },
  focus_timer: {
    title: 'Focus Timer',
    width: 270,
    height: 290,
    minWidth: 220,
    minHeight: 230,
    defaultSettings: { defaultMinutes: 25 },
  },
  quick_notes: {
    title: 'Quick Notes',
    width: 320,
    height: 290,
    minWidth: 240,
    minHeight: 200,
    defaultSettings: { noteId: null },
  },
  project_progress: {
    title: 'Project Progress',
    width: 320,
    height: 250,
    minWidth: 240,
    minHeight: 180,
    defaultSettings: { projectId: null },
  },
  daily_productivity: {
    title: 'Daily Productivity',
    width: 290,
    height: 250,
    minWidth: 230,
    minHeight: 200,
    defaultSettings: { dailyGoalTasks: 3 },
  },
  system_monitor: {
    title: 'System Monitor',
    width: 300,
    height: 230,
    minWidth: 230,
    minHeight: 175,
    defaultSettings: {},
  },
  network_monitor: {
    title: 'Network Monitor',
    width: 300,
    height: 220,
    minWidth: 230,
    minHeight: 170,
    defaultSettings: {},
  },
};

export const BUILTIN_STYLE_PRESETS: readonly {
  id: string;
  name: string;
  config: WidgetStyleConfig;
}[] = [
  {
    id: 'style-nocturnal-glass',
    name: 'Nocturnal Glass',
    config: {
      surfaceColor: '#111A2E',
      accentColor: '#7545F5',
      textColor: '#F1F3FA',
      borderRadius: 16,
      blurEnabled: true,
      borderOpacity: 0.45,
    },
  },
  {
    id: 'style-solid-navy',
    name: 'Solid Navy',
    config: {
      surfaceColor: '#0C1224',
      accentColor: '#36C5F0',
      textColor: '#F1F3FA',
      borderRadius: 12,
      blurEnabled: false,
      borderOpacity: 0.65,
    },
  },
  {
    id: 'style-minimal-transparent',
    name: 'Minimal Transparent',
    config: {
      surfaceColor: '#080D1B',
      accentColor: '#A78BFA',
      textColor: '#F1F3FA',
      borderRadius: 16,
      blurEnabled: true,
      borderOpacity: 0.2,
    },
  },
  {
    id: 'style-cyber-purple',
    name: 'Cyber Purple',
    config: {
      surfaceColor: '#24174D',
      accentColor: '#A78BFA',
      textColor: '#F1F3FA',
      borderRadius: 18,
      blurEnabled: true,
      borderOpacity: 0.6,
    },
  },
];

interface BuiltinLayoutSeed {
  id: string;
  name: string;
  isActive: boolean;
  widgets: {
    widgetType: WidgetType;
    x: number;
    y: number;
    stylePresetId: string;
    zMode?: WidgetZMode;
  }[];
}

const BUILTIN_LAYOUT_PRESETS: readonly BuiltinLayoutSeed[] = [
  {
    id: 'layout-default',
    name: 'Default Workspace',
    isActive: true,
    widgets: [],
  },
  {
    id: 'layout-deep-work',
    name: 'Deep Work',
    isActive: false,
    widgets: [
      { widgetType: 'digital_clock', x: 60, y: 60, stylePresetId: 'style-nocturnal-glass' },
      { widgetType: 'focus_timer', x: 60, y: 230, stylePresetId: 'style-cyber-purple' },
      { widgetType: 'todays_tasks', x: 360, y: 60, stylePresetId: 'style-nocturnal-glass' },
      { widgetType: 'quick_notes', x: 710, y: 60, stylePresetId: 'style-nocturnal-glass' },
    ],
  },
  {
    id: 'layout-system-command',
    name: 'System Command',
    isActive: false,
    widgets: [
      { widgetType: 'analog_clock_3d', x: 60, y: 60, stylePresetId: 'style-solid-navy' },
      { widgetType: 'system_monitor', x: 320, y: 60, stylePresetId: 'style-solid-navy' },
      { widgetType: 'network_monitor', x: 320, y: 310, stylePresetId: 'style-solid-navy' },
      { widgetType: 'daily_productivity', x: 640, y: 60, stylePresetId: 'style-nocturnal-glass' },
    ],
  },
  {
    id: 'layout-minimal-clock',
    name: 'Minimal Clock',
    isActive: false,
    widgets: [
      { widgetType: 'analog_clock_3d', x: 80, y: 80, stylePresetId: 'style-minimal-transparent' },
      { widgetType: 'mini_calendar', x: 340, y: 80, stylePresetId: 'style-minimal-transparent' },
    ],
  },
];

interface RawWidgetInstanceRow extends Record<string, unknown> {
  id: string;
  preset_id: string;
  widget_type: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  z_mode: string;
  is_locked: number;
  is_visible: number;
  style_preset_id: string | null;
  settings_json: string;
  created_at: string;
  updated_at: string;
}

interface RawStylePresetRow extends Record<string, unknown> {
  id: string;
  name: string;
  config_json: string;
  is_builtin: number;
  created_at: string;
}

interface RawLayoutPresetRow extends Record<string, unknown> {
  id: string;
  name: string;
  is_active: number;
  is_builtin: number;
  created_at: string;
  updated_at: string;
}

function assertValidWidgetType(widgetType: string): asserts widgetType is WidgetType {
  if (!(VALID_WIDGET_TYPES as readonly string[]).includes(widgetType)) {
    throw new Error(`Unsupported widget type: ${widgetType}`);
  }
}

function assertValidZMode(zMode: string): asserts zMode is WidgetZMode {
  if (!(VALID_Z_MODES as readonly string[]).includes(zMode)) {
    throw new Error(`Invalid widget z-mode: ${zMode}`);
  }
}

function clampOpacity(opacity: number): number {
  if (!Number.isFinite(opacity)) {
    throw new Error('Opacity must be a finite number.');
  }
  return Math.min(1, Math.max(0.2, Math.round(opacity * 100) / 100));
}

function clampDimension(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    throw new Error('Dimension must be a finite number.');
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function mapWidgetInstance(row: RawWidgetInstanceRow): WidgetInstanceRecord {
  return {
    id: row.id,
    presetId: row.preset_id,
    widgetType: row.widget_type as WidgetType,
    title: row.title,
    x: Math.round(Number(row.x)),
    y: Math.round(Number(row.y)),
    width: Math.round(Number(row.width)),
    height: Math.round(Number(row.height)),
    opacity: Number(row.opacity),
    zMode: row.z_mode as WidgetZMode,
    isLocked: Number(row.is_locked) === 1,
    isVisible: Number(row.is_visible) === 1,
    stylePresetId: row.style_preset_id,
    settingsJson: row.settings_json || '{}',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapStylePreset(row: RawStylePresetRow): WidgetStylePreset {
  const fallback = BUILTIN_STYLE_PRESETS[0].config;
  let parsed: Partial<WidgetStyleConfig> = {};
  try {
    parsed = JSON.parse(row.config_json) as Partial<WidgetStyleConfig>;
  } catch {
    parsed = {};
  }
  return {
    id: row.id,
    name: row.name,
    config: {
      surfaceColor: parsed.surfaceColor ?? fallback.surfaceColor,
      accentColor: parsed.accentColor ?? fallback.accentColor,
      textColor: parsed.textColor ?? fallback.textColor,
      borderRadius: Number.isFinite(parsed.borderRadius)
        ? Number(parsed.borderRadius)
        : fallback.borderRadius,
      blurEnabled:
        typeof parsed.blurEnabled === 'boolean'
          ? parsed.blurEnabled
          : fallback.blurEnabled,
      borderOpacity: Number.isFinite(parsed.borderOpacity)
        ? Number(parsed.borderOpacity)
        : fallback.borderOpacity,
    },
    isBuiltin: Number(row.is_builtin) === 1,
    createdAt: row.created_at,
  };
}

function mapLayoutPreset(row: RawLayoutPresetRow): WidgetLayoutPreset {
  return {
    id: row.id,
    name: row.name,
    isActive: Number(row.is_active) === 1,
    isBuiltin: Number(row.is_builtin) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class WidgetRepository extends BaseRepository {
  private initPromise: Promise<void> | null = null;

  public async ensureBuiltinPresets(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.runEnsureBuiltinPresets().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async runEnsureBuiltinPresets(): Promise<void> {
    const now = new Date().toISOString();
    const ops: SqlOperation[] = [];

    for (const style of BUILTIN_STYLE_PRESETS) {
      ops.push({
        sql: `
          INSERT OR IGNORE INTO widget_style_presets (
            id, name, config_json, is_builtin, created_at
          ) VALUES (?, ?, ?, 1, ?);
        `,
        params: [style.id, style.name, JSON.stringify(style.config), now],
      });
    }

    const existingActive = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM widget_layout_presets WHERE is_active = 1 LIMIT 1;'
    );

    for (const layout of BUILTIN_LAYOUT_PRESETS) {
      const shouldBeActive = !existingActive && layout.isActive ? 1 : 0;
      ops.push({
        sql: `
          INSERT OR IGNORE INTO widget_layout_presets (
            id, name, is_active, is_builtin, created_at, updated_at
          ) VALUES (?, ?, ?, 1, ?, ?);
        `,
        params: [layout.id, layout.name, shouldBeActive, now, now],
      });
    }

    const seededFlag = await this.db.queryOne<{ value: string }>(
      'SELECT value FROM app_metadata WHERE key = ?;',
      [SEED_KEY]
    );

    if (!seededFlag) {
      for (const layout of BUILTIN_LAYOUT_PRESETS) {
        for (const w of layout.widgets) {
          const meta = WIDGET_DEFAULTS[w.widgetType];
          ops.push({
            sql: `
              INSERT INTO widget_instances (
                id, preset_id, widget_type, title, x, y, width, height,
                opacity, z_mode, is_locked, is_visible, style_preset_id,
                settings_json, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?);
            `,
            params: [
              crypto.randomUUID(),
              layout.id,
              w.widgetType,
              meta.title,
              w.x,
              w.y,
              meta.width,
              meta.height,
              0.94,
              w.zMode ?? 'always_on_top',
              w.stylePresetId,
              JSON.stringify(meta.defaultSettings),
              now,
              now,
            ],
          });
        }
      }

      ops.push({
        sql: `
          INSERT INTO app_metadata (key, value, updated_at)
          VALUES (?, 'seeded', ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at;
        `,
        params: [SEED_KEY, now],
      });
    }

    if (ops.length > 0) {
      await this.db.runInTransaction(ops);
    }

    const activeCheck = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM widget_layout_presets WHERE is_active = 1 LIMIT 1;'
    );
    if (!activeCheck) {
      await this.db.execute(
        'UPDATE widget_layout_presets SET is_active = 1, updated_at = ? WHERE id = ?;',
        [new Date().toISOString(), 'layout-default']
      );
    }
  }

  public async getActiveLayoutPreset(): Promise<WidgetLayoutPreset> {
    await this.ensureBuiltinPresets();
    const row = await this.db.queryOne<RawLayoutPresetRow>(
      'SELECT * FROM widget_layout_presets WHERE is_active = 1 LIMIT 1;'
    );
    if (!row) {
      const first = await this.db.queryOne<RawLayoutPresetRow>(
        'SELECT * FROM widget_layout_presets ORDER BY created_at ASC LIMIT 1;'
      );
      if (!first) {
        throw new Error('No widget layout presets available.');
      }
      await this.db.execute(
        'UPDATE widget_layout_presets SET is_active = 1 WHERE id = ?;',
        [first.id]
      );
      return mapLayoutPreset({ ...first, is_active: 1 });
    }
    return mapLayoutPreset(row);
  }

  public async listInstances(presetId?: string): Promise<WidgetInstanceRecord[]> {
    await this.ensureBuiltinPresets();
    const targetPresetId = presetId ?? (await this.getActiveLayoutPreset()).id;
    const rows = await this.db.query<RawWidgetInstanceRow>(
      `
        SELECT * FROM widget_instances
        WHERE preset_id = ?
        ORDER BY created_at ASC;
      `,
      [targetPresetId]
    );
    return rows.map(mapWidgetInstance);
  }

  public async getInstance(id: string): Promise<WidgetInstanceRecord | null> {
    await this.ensureBuiltinPresets();
    const row = await this.db.queryOne<RawWidgetInstanceRow>(
      'SELECT * FROM widget_instances WHERE id = ?;',
      [id]
    );
    return row ? mapWidgetInstance(row) : null;
  }

  public async spawnWidget(
    widgetType: WidgetType,
    overrides?: Partial<UpdateWidgetInput>
  ): Promise<WidgetInstanceRecord> {
    assertValidWidgetType(widgetType);
    await this.ensureBuiltinPresets();

    const activePreset = await this.getActiveLayoutPreset();
    const existing = await this.listInstances(activePreset.id);
    const meta = WIDGET_DEFAULTS[widgetType];

    const cascadeIndex = existing.length % 8;
    const defaultX = 80 + cascadeIndex * 32;
    const defaultY = 80 + cascadeIndex * 28;

    const x =
      overrides?.x !== undefined ? Math.round(overrides.x) : defaultX;
    const y =
      overrides?.y !== undefined ? Math.round(overrides.y) : defaultY;
    const width =
      overrides?.width !== undefined
        ? clampDimension(overrides.width, meta.minWidth, 1200)
        : meta.width;
    const height =
      overrides?.height !== undefined
        ? clampDimension(overrides.height, meta.minHeight, 1000)
        : meta.height;
    const opacity =
      overrides?.opacity !== undefined ? clampOpacity(overrides.opacity) : 0.94;
    const zMode = overrides?.zMode ?? 'always_on_top';
    assertValidZMode(zMode);

    const title = (overrides?.title ?? meta.title).trim() || meta.title;
    const stylePresetId =
      overrides?.stylePresetId !== undefined
        ? overrides.stylePresetId
        : 'style-nocturnal-glass';
    const settingsJson =
      overrides?.settingsJson ?? JSON.stringify(meta.defaultSettings);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.db.execute(
      `
        INSERT INTO widget_instances (
          id, preset_id, widget_type, title, x, y, width, height,
          opacity, z_mode, is_locked, is_visible, style_preset_id,
          settings_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `,
      [
        id,
        activePreset.id,
        widgetType,
        title,
        x,
        y,
        width,
        height,
        opacity,
        zMode,
        overrides?.isLocked ? 1 : 0,
        overrides?.isVisible === false ? 0 : 1,
        stylePresetId,
        settingsJson,
        now,
        now,
      ]
    );

    const created = await this.getInstance(id);
    if (!created) {
      throw new Error('Failed to load newly spawned widget.');
    }
    return created;
  }

  public async updateWidget(
    id: string,
    patch: UpdateWidgetInput
  ): Promise<WidgetInstanceRecord> {
    await this.ensureBuiltinPresets();
    const existing = await this.getInstance(id);
    if (!existing) {
      throw new Error(`Widget not found: ${id}`);
    }

    const meta = WIDGET_DEFAULTS[existing.widgetType];
    const nextTitle =
      patch.title !== undefined
        ? patch.title.trim() || existing.title
        : existing.title;
    const nextX = patch.x !== undefined ? Math.round(patch.x) : existing.x;
    const nextY = patch.y !== undefined ? Math.round(patch.y) : existing.y;
    const nextWidth =
      patch.width !== undefined
        ? clampDimension(patch.width, meta.minWidth, 1400)
        : existing.width;
    const nextHeight =
      patch.height !== undefined
        ? clampDimension(patch.height, meta.minHeight, 1200)
        : existing.height;
    const nextOpacity =
      patch.opacity !== undefined
        ? clampOpacity(patch.opacity)
        : existing.opacity;
    const nextZMode = patch.zMode ?? existing.zMode;
    assertValidZMode(nextZMode);

    const nextIsLocked =
      patch.isLocked !== undefined ? patch.isLocked : existing.isLocked;
    const nextIsVisible =
      patch.isVisible !== undefined ? patch.isVisible : existing.isVisible;
    const nextStylePresetId =
      patch.stylePresetId !== undefined
        ? patch.stylePresetId
        : existing.stylePresetId;
    const nextSettingsJson =
      patch.settingsJson !== undefined
        ? patch.settingsJson
        : existing.settingsJson;

    if (nextStylePresetId) {
      const styleRow = await this.db.queryOne<{ id: string }>(
        'SELECT id FROM widget_style_presets WHERE id = ?;',
        [nextStylePresetId]
      );
      if (!styleRow) {
        throw new Error(`Style preset not found: ${nextStylePresetId}`);
      }
    }

    const now = new Date().toISOString();
    await this.db.execute(
      `
        UPDATE widget_instances
        SET title = ?,
            x = ?,
            y = ?,
            width = ?,
            height = ?,
            opacity = ?,
            z_mode = ?,
            is_locked = ?,
            is_visible = ?,
            style_preset_id = ?,
            settings_json = ?,
            updated_at = ?
        WHERE id = ?;
      `,
      [
        nextTitle,
        nextX,
        nextY,
        nextWidth,
        nextHeight,
        nextOpacity,
        nextZMode,
        nextIsLocked ? 1 : 0,
        nextIsVisible ? 1 : 0,
        nextStylePresetId,
        nextSettingsJson,
        now,
        id,
      ]
    );

    const updated = await this.getInstance(id);
    if (!updated) {
      throw new Error(`Failed to load updated widget: ${id}`);
    }
    return updated;
  }

  public async deleteWidget(id: string): Promise<boolean> {
    await this.ensureBuiltinPresets();
    const res = await this.db.execute(
      'DELETE FROM widget_instances WHERE id = ?;',
      [id]
    );
    return res.changes > 0;
  }

  public async listStylePresets(): Promise<WidgetStylePreset[]> {
    await this.ensureBuiltinPresets();
    const rows = await this.db.query<RawStylePresetRow>(
      'SELECT * FROM widget_style_presets ORDER BY is_builtin DESC, created_at ASC;'
    );
    return rows.map(mapStylePreset);
  }

  public async saveStylePreset(
    input: SaveWidgetStylePresetInput
  ): Promise<WidgetStylePreset> {
    await this.ensureBuiltinPresets();
    const name = input.name.trim();
    if (!name) {
      throw new Error('Style preset name is required.');
    }

    const normalizedConfig: WidgetStyleConfig = {
      surfaceColor: input.config.surfaceColor.trim() || '#111A2E',
      accentColor: input.config.accentColor.trim() || '#7545F5',
      textColor: input.config.textColor.trim() || '#F1F3FA',
      borderRadius: clampDimension(input.config.borderRadius, 0, 32),
      blurEnabled: Boolean(input.config.blurEnabled),
      borderOpacity: Math.min(1, Math.max(0, Number(input.config.borderOpacity) || 0)),
    };

    const configJson = JSON.stringify(normalizedConfig);
    const now = new Date().toISOString();

    if (input.id) {
      const existing = await this.db.queryOne<RawStylePresetRow>(
        'SELECT * FROM widget_style_presets WHERE id = ?;',
        [input.id]
      );
      if (existing) {
        if (Number(existing.is_builtin) === 1) {
          throw new Error('Built-in style presets cannot be overwritten.');
        }
        await this.db.execute(
          'UPDATE widget_style_presets SET name = ?, config_json = ? WHERE id = ?;',
          [name, configJson, input.id]
        );
        const updated = await this.db.queryOne<RawStylePresetRow>(
          'SELECT * FROM widget_style_presets WHERE id = ?;',
          [input.id]
        );
        if (!updated) throw new Error('Failed to load updated style preset.');
        return mapStylePreset(updated);
      }
    }

    const id = input.id ?? crypto.randomUUID();
    await this.db.execute(
      `
        INSERT INTO widget_style_presets (
          id, name, config_json, is_builtin, created_at
        ) VALUES (?, ?, ?, 0, ?);
      `,
      [id, name, configJson, now]
    );
    const created = await this.db.queryOne<RawStylePresetRow>(
      'SELECT * FROM widget_style_presets WHERE id = ?;',
      [id]
    );
    if (!created) throw new Error('Failed to load created style preset.');
    return mapStylePreset(created);
  }

  public async applyStylePresetToAll(stylePresetId: string): Promise<void> {
    await this.ensureBuiltinPresets();
    const style = await this.db.queryOne<{ id: string }>(
      'SELECT id FROM widget_style_presets WHERE id = ?;',
      [stylePresetId]
    );
    if (!style) {
      throw new Error(`Style preset not found: ${stylePresetId}`);
    }

    const activePreset = await this.getActiveLayoutPreset();
    const now = new Date().toISOString();
    await this.db.runInTransaction([
      {
        sql: `
          UPDATE widget_instances
          SET style_preset_id = ?, updated_at = ?
          WHERE preset_id = ?;
        `,
        params: [stylePresetId, now, activePreset.id],
      },
    ]);
  }

  public async listLayoutPresets(): Promise<WidgetLayoutPreset[]> {
    await this.ensureBuiltinPresets();
    const rows = await this.db.query<RawLayoutPresetRow>(
      'SELECT * FROM widget_layout_presets ORDER BY is_builtin DESC, created_at ASC;'
    );
    return rows.map(mapLayoutPreset);
  }

  public async saveLayoutPreset(name: string): Promise<WidgetLayoutPreset> {
    await this.ensureBuiltinPresets();
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Layout preset name is required.');
    }

    const activePreset = await this.getActiveLayoutPreset();
    const activeInstances = await this.listInstances(activePreset.id);
    const newPresetId = crypto.randomUUID();
    const now = new Date().toISOString();

    const ops: SqlOperation[] = [
      {
        sql: 'UPDATE widget_layout_presets SET is_active = 0, updated_at = ?;',
        params: [now],
      },
      {
        sql: `
          INSERT INTO widget_layout_presets (
            id, name, is_active, is_builtin, created_at, updated_at
          ) VALUES (?, ?, 1, 0, ?, ?);
        `,
        params: [newPresetId, trimmed, now, now],
      },
    ];

    for (const inst of activeInstances) {
      ops.push({
        sql: `
          INSERT INTO widget_instances (
            id, preset_id, widget_type, title, x, y, width, height,
            opacity, z_mode, is_locked, is_visible, style_preset_id,
            settings_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `,
        params: [
          crypto.randomUUID(),
          newPresetId,
          inst.widgetType,
          inst.title,
          inst.x,
          inst.y,
          inst.width,
          inst.height,
          inst.opacity,
          inst.zMode,
          inst.isLocked ? 1 : 0,
          inst.isVisible ? 1 : 0,
          inst.stylePresetId,
          inst.settingsJson,
          now,
          now,
        ],
      });
    }

    await this.db.runInTransaction(ops);

    const created = await this.db.queryOne<RawLayoutPresetRow>(
      'SELECT * FROM widget_layout_presets WHERE id = ?;',
      [newPresetId]
    );
    if (!created) {
      throw new Error('Failed to load created layout preset.');
    }
    return mapLayoutPreset(created);
  }

  public async applyLayoutPreset(
    presetId: string
  ): Promise<WidgetInstanceRecord[]> {
    await this.ensureBuiltinPresets();
    const target = await this.db.queryOne<RawLayoutPresetRow>(
      'SELECT * FROM widget_layout_presets WHERE id = ?;',
      [presetId]
    );
    if (!target) {
      throw new Error(`Layout preset not found: ${presetId}`);
    }

    const now = new Date().toISOString();
    await this.db.runInTransaction([
      {
        sql: 'UPDATE widget_layout_presets SET is_active = 0, updated_at = ?;',
        params: [now],
      },
      {
        sql: 'UPDATE widget_layout_presets SET is_active = 1, updated_at = ? WHERE id = ?;',
        params: [now, presetId],
      },
    ]);

    return this.listInstances(presetId);
  }

  public async deleteLayoutPreset(presetId: string): Promise<boolean> {
    await this.ensureBuiltinPresets();
    const target = await this.db.queryOne<RawLayoutPresetRow>(
      'SELECT * FROM widget_layout_presets WHERE id = ?;',
      [presetId]
    );
    if (!target) {
      return false;
    }
    if (Number(target.is_builtin) === 1) {
      throw new Error('Built-in layout presets cannot be deleted.');
    }

    const wasActive = Number(target.is_active) === 1;
    const now = new Date().toISOString();
    const ops: SqlOperation[] = [
      {
        sql: 'DELETE FROM widget_layout_presets WHERE id = ?;',
        params: [presetId],
      },
    ];
    if (wasActive) {
      ops.push({
        sql: 'UPDATE widget_layout_presets SET is_active = 1, updated_at = ? WHERE id = ?;',
        params: [now, 'layout-default'],
      });
    }

    await this.db.runInTransaction(ops);
    return true;
  }
}
