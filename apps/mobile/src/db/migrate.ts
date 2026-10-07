import type { SQLiteDatabase } from 'expo-sqlite';

import { nowMs } from '@/lib/id';

const MIGRATION_FAILED = '数据升级失败，请勿卸载 App，并联系开发者';

/**
 * 观阅从新库开始，不复制 WatchLog 的 media / library_item / progress_log。
 * 版本只增不删。迁移失败时抛出提示，不删除已有文件。
 */
const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
CREATE TABLE works (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('MANGA', 'MOVIE', 'SERIES')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE entries (
  id TEXT PRIMARY KEY NOT NULL,
  work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_entries_work ON entries(work_id, recorded_at, id);
CREATE INDEX idx_entries_timeline ON entries(recorded_at, id);
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`,
  },
  {
    version: 2,
    sql: `
CREATE TABLE entry_images (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0 AND position < 3),
  path TEXT NOT NULL,
  PRIMARY KEY (entry_id, position)
);
`,
  },
  {
    version: 3,
    sql: `
ALTER TABLE entry_images ADD COLUMN width INTEGER;
ALTER TABLE entry_images ADD COLUMN height INTEGER;
`,
  },
];

export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);

  const applied = await db.getAllAsync<{ version: number }>('SELECT version FROM schema_migrations');
  const appliedVersions = new Set(applied.map((row) => row.version));

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) continue;
    const appliedAt = nowMs();
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync(migration.sql);
        await db.runAsync('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [migration.version, appliedAt]);
      });
    } catch (error) {
      const wrapped = new Error(MIGRATION_FAILED);
      (wrapped as Error & { cause?: unknown }).cause = error;
      throw wrapped;
    }
  }
}
