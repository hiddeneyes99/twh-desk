import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_STYLE_PRESETS,
  createDatabaseAdapter,
  MigrationRunner,
  VALID_WIDGET_TYPES,
  WIDGET_DEFAULTS,
  WidgetRepository,
  type DatabaseAdapter,
} from '../../src/main/db';
import type { WidgetType, WidgetZMode } from '../../src/shared/widgets';

const WORKER_SCRIPT = path.resolve(
  __dirname,
  '../../dist-electron/main/db/sqlite/sqlite-worker.js'
);

const EXPECTED_WIDGET_TYPES: readonly WidgetType[] = [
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

describe('WidgetRepository (Local Widgets, Clamping & Presets)', () => {
  let tempDir: string;
  let adapter: DatabaseAdapter | null = null;
  let repo: WidgetRepository;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'twh-desk-widgets-test-'));
    const dbPath = path.join(tempDir, 'Database', 'twh-desk.db');
    adapter = createDatabaseAdapter(
      { dialect: 'sqlite', filePath: dbPath },
      { sqliteWorkerPath: WORKER_SCRIPT }
    );
    await adapter.initialize();
    await new MigrationRunner(adapter).run();
    repo = new WidgetRepository(adapter);
  });

  afterEach(async () => {
    if (adapter) {
      await adapter.close();
      adapter = null;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('supports exactly the 12 local widget types and bans YouTube or unknown widget types', async () => {
    expect(VALID_WIDGET_TYPES).toHaveLength(12);
    expect([...VALID_WIDGET_TYPES].sort()).toEqual([...EXPECTED_WIDGET_TYPES].sort());
    expect(
      VALID_WIDGET_TYPES.some((t) => t.toLowerCase().includes('youtube'))
    ).toBe(false);
    expect(Object.keys(WIDGET_DEFAULTS).sort()).toEqual(
      [...EXPECTED_WIDGET_TYPES].sort()
    );

    await expect(repo.spawnWidget('youtube' as WidgetType)).rejects.toThrow(
      /unsupported widget type/i
    );
    await expect(repo.spawnWidget('youtube_player' as WidgetType)).rejects.toThrow(
      /unsupported widget type/i
    );
  });

  it.each(EXPECTED_WIDGET_TYPES)(
    'spawns and updates local widget type %s with default metadata',
    async (widgetType) => {
      const spawned = await repo.spawnWidget(widgetType);
      expect(spawned.widgetType).toBe(widgetType);
      expect(spawned.title).toBe(WIDGET_DEFAULTS[widgetType].title);
      expect(spawned.width).toBe(WIDGET_DEFAULTS[widgetType].width);
      expect(spawned.height).toBe(WIDGET_DEFAULTS[widgetType].height);
      expect(spawned.isVisible).toBe(true);
      expect(spawned.zMode).toBe('always_on_top');

      const updated = await repo.updateWidget(spawned.id, {
        isLocked: true,
        isVisible: false,
      });
      expect(updated.isLocked).toBe(true);
      expect(updated.isVisible).toBe(false);

      expect(await repo.deleteWidget(spawned.id)).toBe(true);
      expect(await repo.getInstance(spawned.id)).toBeNull();
    }
  );

  it.each<WidgetZMode>(['always_on_top', 'desktop', 'normal'])(
    'validates and persists zMode "%s" while rejecting invalid z-modes',
    async (zMode) => {
      const widget = await repo.spawnWidget('digital_clock', { zMode });
      expect(widget.zMode).toBe(zMode);

      const updated = await repo.updateWidget(widget.id, { zMode });
      expect(updated.zMode).toBe(zMode);

      await expect(
        repo.spawnWidget('digital_clock', { zMode: 'workerw_bottom' as WidgetZMode })
      ).rejects.toThrow(/invalid widget z-mode/i);
      await expect(
        repo.updateWidget(widget.id, { zMode: 'invalid' as WidgetZMode })
      ).rejects.toThrow(/invalid widget z-mode/i);
    }
  );

  it('clamps widget bounds and opacity on spawn and update', async () => {
    const meta = WIDGET_DEFAULTS.focus_timer;

    const spawned = await repo.spawnWidget('focus_timer', {
      x: 100.6,
      y: -40.4,
      width: 50,
      height: 5000,
      opacity: 0.05,
    });
    expect(spawned.x).toBe(101);
    expect(spawned.y).toBe(-40);
    expect(spawned.width).toBe(meta.minWidth);
    expect(spawned.height).toBe(1000);
    expect(spawned.opacity).toBe(0.2);

    const updated = await repo.updateWidget(spawned.id, {
      width: 3000,
      height: 10,
      opacity: 1.8,
    });
    expect(updated.width).toBe(1400);
    expect(updated.height).toBe(meta.minHeight);
    expect(updated.opacity).toBe(1);

    await expect(
      repo.updateWidget(spawned.id, { opacity: Number.NaN })
    ).rejects.toThrow(/finite/i);
    await expect(
      repo.updateWidget(spawned.id, { width: Number.POSITIVE_INFINITY })
    ).rejects.toThrow(/finite/i);
  });

  it('manages built-in and custom style presets and applies styles to active instances', async () => {
    const builtins = await repo.listStylePresets();
    expect(builtins.length).toBe(BUILTIN_STYLE_PRESETS.length);
    expect(builtins.every((s) => s.isBuiltin)).toBe(true);

    await expect(
      repo.saveStylePreset({
        id: builtins[0].id,
        name: 'Tamper Builtin',
        config: builtins[0].config,
      })
    ).rejects.toThrow(/cannot be overwritten/i);

    const custom = await repo.saveStylePreset({
      name: 'Midnight Cyan',
      config: {
        surfaceColor: '#0A1020',
        accentColor: '#36C5F0',
        textColor: '#F1F3FA',
        borderRadius: 64,
        blurEnabled: true,
        borderOpacity: 2,
      },
    });
    expect(custom.isBuiltin).toBe(false);
    expect(custom.config.borderRadius).toBe(32);
    expect(custom.config.borderOpacity).toBe(1);

    const updatedCustom = await repo.saveStylePreset({
      id: custom.id,
      name: 'Midnight Cyan v2',
      config: { ...custom.config, borderRadius: 14, borderOpacity: 0.4 },
    });
    expect(updatedCustom.name).toBe('Midnight Cyan v2');
    expect(updatedCustom.config.borderRadius).toBe(14);

    const w1 = await repo.spawnWidget('digital_clock');
    const w2 = await repo.spawnWidget('system_monitor');
    await repo.applyStylePresetToAll(custom.id);

    expect((await repo.getInstance(w1.id))?.stylePresetId).toBe(custom.id);
    expect((await repo.getInstance(w2.id))?.stylePresetId).toBe(custom.id);
  });

  it('manages built-in and custom layout presets with snapshot, apply, and delete fallback', async () => {
    const layouts = await repo.listLayoutPresets();
    expect(layouts.map((l) => l.id)).toEqual([
      'layout-default',
      'layout-deep-work',
      'layout-system-command',
      'layout-minimal-clock',
    ]);
    expect((await repo.getActiveLayoutPreset()).id).toBe('layout-default');

    const deepWorkInstances = await repo.applyLayoutPreset('layout-deep-work');
    expect(deepWorkInstances.map((i) => i.widgetType).sort()).toEqual([
      'digital_clock',
      'focus_timer',
      'quick_notes',
      'todays_tasks',
    ]);
    expect((await repo.getActiveLayoutPreset()).id).toBe('layout-deep-work');

    const saved = await repo.saveLayoutPreset('My Desk Layout');
    expect(saved.isBuiltin).toBe(false);
    expect(saved.isActive).toBe(true);
    expect(await repo.listInstances(saved.id)).toHaveLength(4);

    await expect(repo.deleteLayoutPreset('layout-default')).rejects.toThrow(
      /cannot be deleted/i
    );
    expect(await repo.deleteLayoutPreset(saved.id)).toBe(true);
    expect((await repo.getActiveLayoutPreset()).id).toBe('layout-default');
  });
});
