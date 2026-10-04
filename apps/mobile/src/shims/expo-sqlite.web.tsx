import { createContext, use, useContext, type ReactNode } from 'react';

type SqlParam = string | number | null | Uint8Array;
type Row = Record<string, string | number | null>;

type Statement = {
  bind(values: SqlParam[]): void;
  step(): boolean;
  getAsObject(): Row;
  free(): void;
};

type SqlDatabase = {
  exec(sql: string): void;
  run(sql: string, params?: SqlParam[]): void;
  prepare(sql: string): Statement;
};

export type SQLiteDatabase = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<{ changes: number; lastInsertRowid: number }>;
  getFirstAsync<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

const DatabaseContext = createContext<SQLiteDatabase | null>(null);

function query(db: SqlDatabase, sql: string, params: SqlParam[] = []): Row[] {
  const statement = db.prepare(sql);
  try {
    if (params.length > 0) statement.bind(params);
    const rows: Row[] = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function wrap(raw: SqlDatabase): SQLiteDatabase {
  return {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params = []) {
      raw.run(sql, params);
      const changes = query(raw, 'SELECT changes() AS changes')[0]?.changes ?? 0;
      const lastInsertRowid = query(raw, 'SELECT last_insert_rowid() AS id')[0]?.id ?? 0;
      return { changes: Number(changes), lastInsertRowid: Number(lastInsertRowid) };
    },
    async getFirstAsync<T>(sql: string, params: SqlParam[] = []) {
      return (query(raw, sql, params)[0] as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, params: SqlParam[] = []) {
      return query(raw, sql, params) as T[];
    },
    async withTransactionAsync(task) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

async function loadEngine(): Promise<(config: { locateFile: (file: string) => string }) => Promise<{ Database: new () => SqlDatabase }>> {
  const scope = globalThis as {
    initSqlJs?: (config: { locateFile: (file: string) => string }) => Promise<{ Database: new () => SqlDatabase }>;
  };
  if (!scope.initSqlJs) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/sql-wasm.js';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('sql.js 没有加载'));
      document.head.appendChild(script);
    });
  }
  if (!scope.initSqlJs) throw new Error('sql.js 没有暴露 initSqlJs');
  return scope.initSqlJs;
}

const opening = new Map<string, Promise<SQLiteDatabase>>();

function openDatabase(name: string, onInit?: (db: SQLiteDatabase) => Promise<void>): Promise<SQLiteDatabase> {
  const cached = opening.get(name);
  if (cached) return cached;
  const pending = (async () => {
    const initSqlJs = await loadEngine();
    const engine = await initSqlJs({ locateFile: () => '/sql-wasm.wasm' });
    const db = wrap(new engine.Database());
    if (onInit) await onInit(db);
    return db;
  })();
  opening.set(name, pending);
  return pending;
}

export function SQLiteProvider({
  children,
  databaseName,
  onInit,
  useSuspense,
}: {
  children: ReactNode;
  databaseName: string;
  onInit?: (db: SQLiteDatabase) => Promise<void>;
  useSuspense?: boolean;
}) {
  if (useSuspense) {
    const db = use(openDatabase(databaseName, onInit));
    return <DatabaseContext.Provider value={db}>{children}</DatabaseContext.Provider>;
  }
  return <DatabaseContext.Provider value={null}>{children}</DatabaseContext.Provider>;
}

export function useSQLiteContext(): SQLiteDatabase {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error('useSQLiteContext 需要放在 SQLiteProvider 里');
  return db;
}
