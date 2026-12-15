import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type {
  DatabaseAdapter,
  DatabaseHealth,
  DatabaseIntegrityResult,
  ExecuteResult,
  SqlOperation,
  SqlValue,
} from '../adapter';

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export class SqliteAdapter implements DatabaseAdapter {
  public readonly dialect = 'sqlite' as const;
  private readonly filePath: string;
  private readonly workerScriptPath: string;
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();

  constructor(
    filePath: string,
    workerScriptPath = path.join(__dirname, 'sqlite-worker.js')
  ) {
    this.filePath = filePath;
    this.workerScriptPath = workerScriptPath;
  }

  public async initialize(): Promise<void> {
    if (!this.worker) {
      this.worker = new Worker(this.workerScriptPath, {
        workerData: { filePath: this.filePath },
      });

      this.worker.on('message', (msg: WorkerResponse) => {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.ok) {
          entry.resolve(msg.result);
        } else {
          entry.reject(new Error(msg.error ?? 'SQLite worker error'));
        }
      });

      this.worker.on('error', (err) => {
        this.rejectAll(err instanceof Error ? err : new Error(String(err)));
      });

      this.worker.on('exit', (code) => {
        if (code !== 0) {
          this.rejectAll(new Error(`SQLite worker exited with code ${code}`));
        }
        this.worker = null;
      });
    }

    await this.send({ type: 'init' });
  }

  public async close(): Promise<void> {
    if (!this.worker) return;
    const activeWorker = this.worker;
    try {
      await this.send({ type: 'close' });
    } finally {
      this.worker = null;
      await activeWorker.terminate();
    }
  }

  public query<T extends Record<string, unknown>>(
    sql: string,
    params?: readonly SqlValue[]
  ): Promise<T[]> {
    return this.send({ type: 'query', sql, params }) as Promise<T[]>;
  }

  public queryOne<T extends Record<string, unknown>>(
    sql: string,
    params?: readonly SqlValue[]
  ): Promise<T | null> {
    return this.send({ type: 'queryOne', sql, params }) as Promise<T | null>;
  }

  public execute(sql: string, params?: readonly SqlValue[]): Promise<ExecuteResult> {
    return this.send({ type: 'execute', sql, params }) as Promise<ExecuteResult>;
  }

  public async exec(sql: string): Promise<void> {
    await this.send({ type: 'exec', sql });
  }

  public runInTransaction(
    operations: readonly SqlOperation[]
  ): Promise<ExecuteResult[]> {
    return this.send({ type: 'transaction', operations }) as Promise<ExecuteResult[]>;
  }

  public healthCheck(): Promise<DatabaseHealth> {
    return this.send({ type: 'healthCheck' }) as Promise<DatabaseHealth>;
  }

  public integrityCheck(): Promise<DatabaseIntegrityResult> {
    return this.send({ type: 'integrityCheck' }) as Promise<DatabaseIntegrityResult>;
  }

  public async checkpointAndBackup(destFilePath: string): Promise<void> {
    await this.send({ type: 'checkpointAndBackup', destFilePath });
  }

  private send(payload: Record<string, unknown>): Promise<unknown> {
    if (!this.worker) {
      return Promise.reject(new Error('SQLite worker is not running.'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker?.postMessage({ ...payload, id });
    });
  }

  private rejectAll(err: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(err);
    }
    this.pending.clear();
  }
}
