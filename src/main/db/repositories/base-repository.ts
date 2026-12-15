import type { DatabaseAdapter } from '../adapter';

export abstract class BaseRepository {
  protected readonly db: DatabaseAdapter;

  constructor(db: DatabaseAdapter) {
    this.db = db;
  }
}
