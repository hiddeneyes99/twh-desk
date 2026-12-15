export type SqlValue = null | number | bigint | string | Uint8Array;

export type DatabaseDialect = 'sqlite' | 'postgres' | 'mysql';

export interface SqliteConnectionConfig {
  dialect: 'sqlite';
  filePath: string;
}

export interface ExternalSqlConnectionConfig {
  dialect: 'postgres' | 'mysql';
  host: string;
  port: number;
  database: string;
  username: string;
  ssl?: boolean;
}

export type DatabaseConnectionConfig =
  | SqliteConnectionConfig
  | ExternalSqlConnectionConfig;

export interface ExecuteResult {
  changes: number;
  lastInsertRowid: number;
}

export interface SqlOperation {
  sql: string;
  params?: readonly SqlValue[];
}

export interface DatabaseHealth {
  ok: boolean;
  dialect: DatabaseDialect;
  filePath?: string;
  journalMode: string;
  foreignKeys: boolean;
  integrityOk: boolean;
  schemaVersion: number;
}

export interface DatabaseIntegrityResult {
  ok: boolean;
  messages: string[];
}

export interface DatabaseAdapter {
  readonly dialect: DatabaseDialect;
  initialize(): Promise<void>;
  close(): Promise<void>;
  query<T extends Record<string, unknown>>(
    sql: string,
    params?: readonly SqlValue[]
  ): Promise<T[]>;
  queryOne<T extends Record<string, unknown>>(
    sql: string,
    params?: readonly SqlValue[]
  ): Promise<T | null>;
  execute(sql: string, params?: readonly SqlValue[]): Promise<ExecuteResult>;
  exec(sql: string): Promise<void>;
  runInTransaction(operations: readonly SqlOperation[]): Promise<ExecuteResult[]>;
  healthCheck(): Promise<DatabaseHealth>;
  integrityCheck(): Promise<DatabaseIntegrityResult>;
  checkpointAndBackup(destFilePath: string): Promise<void>;
}
