import type { Migration } from './types';

export const migration007SettingsAndWidgets: Migration = {
  version: 7,
  name: '007_settings_and_widgets',
  statements: [
    {
      sql: `
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS widget_layout_presets (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          is_active INTEGER NOT NULL DEFAULT 0,
          is_builtin INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS widget_style_presets (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          config_json TEXT NOT NULL,
          is_builtin INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
      `,
    },
    {
      sql: `
        CREATE TABLE IF NOT EXISTS widget_instances (
          id TEXT PRIMARY KEY,
          preset_id TEXT NOT NULL REFERENCES widget_layout_presets(id) ON DELETE CASCADE,
          widget_type TEXT NOT NULL,
          title TEXT NOT NULL,
          x INTEGER NOT NULL,
          y INTEGER NOT NULL,
          width INTEGER NOT NULL,
          height INTEGER NOT NULL,
          opacity REAL NOT NULL DEFAULT 0.94,
          z_mode TEXT NOT NULL DEFAULT 'always_on_top',
          is_locked INTEGER NOT NULL DEFAULT 0,
          is_visible INTEGER NOT NULL DEFAULT 1,
          style_preset_id TEXT NULL,
          settings_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `,
    },
  ],
};
