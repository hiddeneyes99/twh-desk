import { randomUUID } from 'node:crypto';
import { BaseRepository } from './base-repository';
import {
  clampRepeatIntervalMinutes,
  computeInitialNextFireAt,
  computeNextFireAfterTrigger,
  type CreateReminderInput,
  type ReminderFrequency,
  type ReminderRecord,
  type ReminderStopRule,
  type ReminderTargetType,
  type UpdateReminderInput,
} from '../../../shared/reminders';

interface ReminderRow extends Record<string, unknown> {
  id: string;
  target_type: string;
  target_id: string;
  parent_id: string | null;
  title: string;
  note: string;
  frequency: string;
  remind_date: string;
  remind_time: string;
  repeat_interval_minutes: number;
  stop_rule: string;
  max_count: number | null;
  fire_count: number;
  last_fired_at: string | null;
  next_fire_at: string | null;
  is_enabled: number;
  is_completed: number;
  created_at: string;
  updated_at: string;
}

function normalizeTargetType(raw: string): ReminderTargetType {
  if (raw === 'subtask' || raw === 'project' || raw === 'note') return raw;
  return 'task';
}

function normalizeFrequency(raw?: string): ReminderFrequency {
  if (raw === 'daily' || raw === 'interval') return raw;
  return 'once';
}

function normalizeStopRule(raw?: string): ReminderStopRule {
  if (raw === 'count' || raw === 'until_completed' || raw === 'forever') {
    return raw;
  }
  return 'once';
}

function mapRow(row: ReminderRow): ReminderRecord {
  return {
    id: row.id,
    targetType: normalizeTargetType(row.target_type),
    targetId: row.target_id,
    parentId: row.parent_id,
    title: row.title,
    note: row.note ?? '',
    frequency: normalizeFrequency(row.frequency),
    remindDate: row.remind_date,
    remindTime: row.remind_time,
    repeatIntervalMinutes: Number(row.repeat_interval_minutes) || 30,
    stopRule: normalizeStopRule(row.stop_rule),
    maxCount: row.max_count !== null && row.max_count !== undefined ? Number(row.max_count) : null,
    fireCount: Number(row.fire_count) || 0,
    lastFiredAt: row.last_fired_at,
    nextFireAt: row.next_fire_at,
    isEnabled: Boolean(row.is_enabled),
    isCompleted: Boolean(row.is_completed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ReminderRepository extends BaseRepository {
  async list(): Promise<ReminderRecord[]> {
    const rows = await this.db.query<ReminderRow>(
      `SELECT * FROM notification_reminders
       ORDER BY is_completed ASC, is_enabled DESC, COALESCE(next_fire_at, remind_date || 'T' || remind_time) ASC, created_at DESC`
    );
    return rows.map(mapRow);
  }

  async listByTarget(
    targetType: ReminderTargetType,
    targetId: string
  ): Promise<ReminderRecord[]> {
    const rows = await this.db.query<ReminderRow>(
      `SELECT * FROM notification_reminders
       WHERE target_type = ? AND target_id = ?
       ORDER BY is_completed ASC, created_at DESC`,
      [targetType, targetId]
    );
    return rows.map(mapRow);
  }

  async create(input: CreateReminderInput): Promise<ReminderRecord> {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Reminder title is required.');
    }
    const remindDate = input.remindDate.trim();
    const remindTime = input.remindTime.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(remindDate)) {
      throw new Error('Reminder date must be YYYY-MM-DD.');
    }
    if (!/^\d{2}:\d{2}$/.test(remindTime)) {
      throw new Error('Reminder time must be HH:MM.');
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    const frequency = normalizeFrequency(input.frequency);
    const stopRule = normalizeStopRule(input.stopRule);
    const repeatIntervalMinutes = clampRepeatIntervalMinutes(
      input.repeatIntervalMinutes
    );
    const maxCount =
      stopRule === 'once'
        ? 1
        : stopRule === 'count'
        ? Math.max(1, Math.round(Number(input.maxCount ?? 3)))
        : null;
    const isEnabled = input.isEnabled ?? true;
    const nextFireAt = computeInitialNextFireAt({
      frequency,
      remindDate,
      remindTime,
      isEnabled,
      isCompleted: false,
    });

    await this.db.execute(
      `INSERT INTO notification_reminders (
        id, target_type, target_id, parent_id, title, note,
        frequency, remind_date, remind_time, repeat_interval_minutes,
        stop_rule, max_count, fire_count, last_fired_at, next_fire_at,
        is_enabled, is_completed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, 0, ?, ?)`,
      [
        id,
        normalizeTargetType(input.targetType),
        input.targetId,
        input.parentId ?? null,
        title,
        input.note?.trim() ?? '',
        frequency,
        remindDate,
        remindTime,
        repeatIntervalMinutes,
        stopRule,
        maxCount,
        nextFireAt,
        isEnabled ? 1 : 0,
        now,
        now,
      ]
    );

    const row = await this.db.queryOne<ReminderRow>(
      `SELECT * FROM notification_reminders WHERE id = ?`,
      [id]
    );
    if (!row) throw new Error('Failed to create reminder.');
    return mapRow(row);
  }

  async update(id: string, input: UpdateReminderInput): Promise<ReminderRecord> {
    const existingRow = await this.db.queryOne<ReminderRow>(
      `SELECT * FROM notification_reminders WHERE id = ?`,
      [id]
    );
    if (!existingRow) throw new Error(`Reminder not found: ${id}`);
    const existing = mapRow(existingRow);

    const title =
      input.title !== undefined ? input.title.trim() : existing.title;
    if (!title) throw new Error('Reminder title cannot be empty.');

    const frequency =
      input.frequency !== undefined
        ? normalizeFrequency(input.frequency)
        : existing.frequency;
    const remindDate =
      input.remindDate !== undefined ? input.remindDate.trim() : existing.remindDate;
    const remindTime =
      input.remindTime !== undefined ? input.remindTime.trim() : existing.remindTime;
    const stopRule =
      input.stopRule !== undefined
        ? normalizeStopRule(input.stopRule)
        : existing.stopRule;
    const repeatIntervalMinutes =
      input.repeatIntervalMinutes !== undefined
        ? clampRepeatIntervalMinutes(input.repeatIntervalMinutes)
        : existing.repeatIntervalMinutes;
    const maxCount =
      stopRule === 'once'
        ? 1
        : stopRule === 'count'
        ? Math.max(
            1,
            Math.round(Number(input.maxCount ?? existing.maxCount ?? 3))
          )
        : null;
    const isEnabled = input.isEnabled ?? existing.isEnabled;
    const isCompleted = input.isCompleted ?? existing.isCompleted;
    const fireCount = input.resetCounter ? 0 : existing.fireCount;
    const lastFiredAt = input.resetCounter ? null : existing.lastFiredAt;

    const scheduleChanged =
      input.frequency !== undefined ||
      input.remindDate !== undefined ||
      input.remindTime !== undefined ||
      input.stopRule !== undefined ||
      input.isEnabled !== undefined ||
      input.isCompleted !== undefined ||
      input.resetCounter === true;

    const nextFireAt = !isEnabled || isCompleted
      ? null
      : scheduleChanged || !existing.nextFireAt
      ? computeInitialNextFireAt({
          frequency,
          remindDate,
          remindTime,
          isEnabled,
          isCompleted,
        })
      : existing.nextFireAt;

    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE notification_reminders SET
        title = ?,
        note = ?,
        frequency = ?,
        remind_date = ?,
        remind_time = ?,
        repeat_interval_minutes = ?,
        stop_rule = ?,
        max_count = ?,
        fire_count = ?,
        last_fired_at = ?,
        next_fire_at = ?,
        is_enabled = ?,
        is_completed = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        title,
        input.note !== undefined ? input.note.trim() : existing.note,
        frequency,
        remindDate,
        remindTime,
        repeatIntervalMinutes,
        stopRule,
        maxCount,
        fireCount,
        lastFiredAt,
        nextFireAt,
        isEnabled ? 1 : 0,
        isCompleted ? 1 : 0,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<ReminderRow>(
      `SELECT * FROM notification_reminders WHERE id = ?`,
      [id]
    );
    if (!updated) throw new Error(`Reminder disappeared after update: ${id}`);
    return mapRow(updated);
  }

  async recordFired(id: string, firedAt: Date = new Date()): Promise<ReminderRecord> {
    const existingRow = await this.db.queryOne<ReminderRow>(
      `SELECT * FROM notification_reminders WHERE id = ?`,
      [id]
    );
    if (!existingRow) throw new Error(`Reminder not found: ${id}`);
    const existing = mapRow(existingRow);

    const next = computeNextFireAfterTrigger(existing, firedAt);
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE notification_reminders SET
        fire_count = ?,
        last_fired_at = ?,
        next_fire_at = ?,
        is_enabled = ?,
        is_completed = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        next.fireCount,
        next.lastFiredAt,
        next.nextFireAt,
        next.isEnabled ? 1 : 0,
        next.isCompleted ? 1 : 0,
        now,
        id,
      ]
    );

    const updated = await this.db.queryOne<ReminderRow>(
      `SELECT * FROM notification_reminders WHERE id = ?`,
      [id]
    );
    if (!updated) throw new Error(`Reminder missing after trigger: ${id}`);
    return mapRow(updated);
  }

  async delete(id: string): Promise<boolean> {
    const res = await this.db.execute(
      `DELETE FROM notification_reminders WHERE id = ?`,
      [id]
    );
    return res.changes > 0;
  }

  async deleteByTarget(
    targetType: ReminderTargetType,
    targetId: string
  ): Promise<void> {
    await this.db.execute(
      `DELETE FROM notification_reminders WHERE target_type = ? AND target_id = ?`,
      [targetType, targetId]
    );
    if (targetType === 'task') {
      await this.db.execute(
        `DELETE FROM notification_reminders WHERE target_type = 'subtask' AND parent_id = ?`,
        [targetId]
      );
    }
  }

  async syncTargetCompleted(
    targetType: ReminderTargetType,
    targetId: string,
    completed: boolean
  ): Promise<void> {
    const now = new Date().toISOString();
    if (completed) {
      await this.db.execute(
        `UPDATE notification_reminders
         SET is_completed = 1, is_enabled = 0, next_fire_at = NULL, updated_at = ?
         WHERE target_type = ? AND target_id = ? AND stop_rule = 'until_completed'`,
        [now, targetType, targetId]
      );
      if (targetType === 'task') {
        await this.db.execute(
          `UPDATE notification_reminders
           SET is_completed = 1, is_enabled = 0, next_fire_at = NULL, updated_at = ?
           WHERE target_type = 'subtask' AND parent_id = ? AND stop_rule = 'until_completed'`,
          [now, targetId]
        );
      }
      return;
    }

    // Reopening an item re-arms its 'until_completed' reminders cleanly
    const rows = await this.db.query<ReminderRow>(
      `SELECT * FROM notification_reminders
       WHERE target_type = ? AND target_id = ? AND stop_rule = 'until_completed'`,
      [targetType, targetId]
    );
    for (const row of rows) {
      const rec = mapRow(row);
      const nextFireAt = computeInitialNextFireAt({
        frequency: rec.frequency,
        remindDate: rec.remindDate,
        remindTime: rec.remindTime,
        isEnabled: true,
        isCompleted: false,
      });
      await this.db.execute(
        `UPDATE notification_reminders
         SET is_completed = 0, is_enabled = 1, next_fire_at = ?, updated_at = ?
         WHERE id = ?`,
        [nextFireAt, now, rec.id]
      );
    }
  }
}
