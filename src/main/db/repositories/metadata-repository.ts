import { BaseRepository } from './base-repository';

export interface MetadataEntry {
  key: string;
  value: string;
  updated_at: string;
}

export class MetadataRepository extends BaseRepository {
  public async get(key: string): Promise<MetadataEntry | null> {
    const row = await this.db.queryOne<{
      key: string;
      value: string;
      updated_at: string;
    }>('SELECT key, value, updated_at FROM app_metadata WHERE key = ?;', [key]);
    return row;
  }

  public async set(key: string, value: string): Promise<MetadataEntry> {
    const updatedAt = new Date().toISOString();
    await this.db.execute(
      `
        INSERT INTO app_metadata (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at;
      `,
      [key, value, updatedAt]
    );
    return { key, value, updated_at: updatedAt };
  }

  public async list(): Promise<MetadataEntry[]> {
    return this.db.query<{
      key: string;
      value: string;
      updated_at: string;
    }>('SELECT key, value, updated_at FROM app_metadata ORDER BY key ASC;');
  }

  public async delete(key: string): Promise<boolean> {
    const result = await this.db.execute(
      'DELETE FROM app_metadata WHERE key = ?;',
      [key]
    );
    return result.changes > 0;
  }
}
