import Database from 'better-sqlite3';

import { initDatabase } from '@/db/migrate';

type Params = unknown[];

/** 给迁移和仓库测试用的 expo-sqlite 薄封装。 */
export function openMemoryDatabase() {
  const sqlite = new Database(':memory:');
  const db = {
    async execAsync(sql: string) {
      sqlite.exec(sql);
    },
    async runAsync(sql: string, params: Params = []) {
      const info = sqlite.prepare(sql).run(...params);
      return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
    },
    async getFirstAsync<T>(sql: string, params: Params = []): Promise<T | null> {
      const row = sqlite.prepare(sql).get(...params);
      return (row as T | undefined) ?? null;
    },
    async getAllAsync<T>(sql: string, params: Params = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>) {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { sqlite, db: db as unknown as Parameters<typeof initDatabase>[0] };
}
