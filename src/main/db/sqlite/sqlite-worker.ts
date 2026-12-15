import fs from 'node:fs';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import type {
  DatabaseHealth,
  DatabaseIntegrityResult,
  ExecuteResult,
  SqlOperation,
  SqlValue,
} from '../adapter';

type WorkerRequest =
  | { id: number; type: 'init' }
  | { id: number; type: 'close' }
  | { id: number; type: 'query'; sql: string; params?: readonly SqlValue[] }
  | { id: number; type: 'queryOne'; sql: string; params?: readonly SqlValue[] }
  | { id: number; type: 'execute'; sql: string; params?: readonly SqlValue[] }
  | { id: number; type: 'exec'; sql: string }
  | { id: number; type: 'transaction'; operations: readonly SqlOperation[] }
  | { id: number; type: 'healthCheck' }
  | { id: number; type: 'integrityCheck' }
  | { id: number; type: 'checkpointAndBackup'; destFilePath: string };

interface WorkerSuccess {
  id: number;
  ok: true;
  result: unknown;
}

interface WorkerFailure {
  id: number;
  ok: false;
  error: string;
}

if (!parentPort) {
  throw new Error('sqlite-worker must be run inside a Worker thread.');
}

const { filePath } = workerData as { filePath: string };
let db: DatabaseSync | null = null;

function requireDb(): DatabaseSync {
  if (!db) {
    throw new Error('SQLite database has not been initialized.');
  }
  return db;
}

function initDatabase(): void {
  if (db) return;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  db = new DatabaseSync(filePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');
}

function getHealthCheck(): DatabaseHealth {
  const conn = requireDb();
  const journalRow = conn.prepare('PRAGMA journal_mode;').get() as
    | { journal_mode?: string }
    | undefined;
  const fkRow = conn.prepare('PRAGMA foreign_keys;').get() as
    | { foreign_keys?: number }
    | undefined;
  const integrityRow = conn.prepare('PRAGMA quick_check(1);').get() as
    | { quick_check?: string }
    | undefined;

  let schemaVersion = 0;
  const migrationsTable = conn
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='_migrations';")
    .get();
  if (migrationsTable) {
    const versionRow = conn
      .prepare('SELECT COALESCE(MAX(version), 0) AS version FROM _migrations;')
      .get() as { version?: number } | undefined;
    schemaVersion = Number(versionRow?.version ?? 0);
  }

  const journalMode = String(journalRow?.journal_mode ?? 'unknown').toLowerCase();
  const foreignKeys = Number(fkRow?.foreign_keys ?? 0) === 1;
  const integrityOk = String(integrityRow?.quick_check ?? '') === 'ok';

  return {
    ok: journalMode === 'wal' && foreignKeys && integrityOk,
    dialect: 'sqlite',
    filePath,
    journalMode,
    foreignKeys,
    integrityOk,
    schemaVersion,
  };
}

function runIntegrityCheck(): DatabaseIntegrityResult {
  const conn = requireDb();
  const rows = conn.prepare('PRAGMA integrity_check;').all() as {
    integrity_check?: string;
  }[];
  const messages = rows
    .map((r) => String(r.integrity_check ?? '').trim())
    .filter(Boolean);
  const ok = messages.length === 1 && messages[0].toLowerCase() === 'ok';
  return { ok, messages };
}

function runCheckpointAndBackup(destFilePath: string): void {
  const conn = requireDb();
  const resolvedDest = path.resolve(destFilePath);
  const destDir = path.dirname(resolvedDest);
  fs.mkdirSync(destDir, { recursive: true });

  conn.exec('PRAGMA wal_checkpoint(TRUNCATE);');

  const tempPath = path.join(
    destDir,
    `${path.basename(resolvedDest)}.${process.pid}.${Date.now()}.tmp`
  );
  if (fs.existsSync(tempPath)) {
    fs.unlinkSync(tempPath);
  }

  try {
    const escapedTemp = tempPath.replace(/'/g, "''");
    conn.exec(`VACUUM INTO '${escapedTemp}';`);
    if (fs.existsSync(resolvedDest)) {
      fs.unlinkSync(resolvedDest);
    }
    fs.renameSync(tempPath, resolvedDest);
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore cleanup error
      }
    }
    throw err;
  }
}

function runExecute(sql: string, params: readonly SqlValue[] = []): ExecuteResult {
  const res = requireDb().prepare(sql).run(...params);
  return {
    changes: Number(res.changes),
    lastInsertRowid: Number(res.lastInsertRowid),
  };
}

function handleMessage(msg: WorkerRequest): unknown {
  switch (msg.type) {
    case 'init':
      initDatabase();
      return true;
    case 'close':
      if (db) {
        db.close();
        db = null;
      }
      return true;
    case 'query':
      return requireDb().prepare(msg.sql).all(...(msg.params ?? []));
    case 'queryOne':
      return requireDb().prepare(msg.sql).get(...(msg.params ?? [])) ?? null;
    case 'execute':
      return runExecute(msg.sql, msg.params ?? []);
    case 'exec':
      requireDb().exec(msg.sql);
      return true;
    case 'transaction': {
      const conn = requireDb();
      conn.exec('BEGIN IMMEDIATE;');
      try {
        const results = msg.operations.map((op) => runExecute(op.sql, op.params ?? []));
        conn.exec('COMMIT;');
        return results;
      } catch (err) {
        conn.exec('ROLLBACK;');
        throw err;
      }
    }
    case 'healthCheck':
      return getHealthCheck();
    case 'integrityCheck':
      return runIntegrityCheck();
    case 'checkpointAndBackup':
      runCheckpointAndBackup(msg.destFilePath);
      return true;
  }
}

parentPort.on('message', (msg: WorkerRequest) => {
  try {
    const result = handleMessage(msg);
    const response: WorkerSuccess = { id: msg.id, ok: true, result };
    parentPort?.postMessage(response);
  } catch (err) {
    const response: WorkerFailure = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    parentPort?.postMessage(response);
  }
});
