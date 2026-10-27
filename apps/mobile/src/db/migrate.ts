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
  {
    version: 4,
    sql: '',
  },
  {
    version: 5,
    sql: '',
  },
];

const WORKS_GAME_SQL = `
CREATE TABLE works__game (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('MANGA', 'MOVIE', 'SERIES', 'GAME')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO works__game (id, title, type, created_at, updated_at)
  SELECT id, title, type, created_at, updated_at FROM works;
DROP TABLE works;
ALTER TABLE works__game RENAME TO works;
`;

const CATEGORY_SQL = `
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  builtin INTEGER NOT NULL CHECK (builtin IN (0, 1)),
  hidden INTEGER NOT NULL CHECK (hidden IN (0, 1)),
  created_at INTEGER NOT NULL
);
INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at)
  SELECT 'MANGA', '漫画', 'manga', 'manga', 1, 0, 0
  WHERE NOT EXISTS (SELECT 1 FROM categories WHERE id = 'MANGA');
INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at)
  SELECT 'MOVIE', '电影', 'movie', 'film', 1, 0, 1
  WHERE NOT EXISTS (SELECT 1 FROM categories WHERE id = 'MOVIE');
INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at)
  SELECT 'SERIES', '剧集', 'series', 'tv', 1, 0, 2
  WHERE NOT EXISTS (SELECT 1 FROM categories WHERE id = 'SERIES');
INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at)
  SELECT 'GAME', '游戏', 'game', 'gamepad', 1, 0, 3
  WHERE NOT EXISTS (SELECT 1 FROM categories WHERE id = 'GAME');
`;

const WORKS_CATEGORY_SQL = `
CREATE TABLE works__category (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL REFERENCES categories(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
INSERT INTO works__category (id, title, type, created_at, updated_at)
  SELECT id, title, type, created_at, updated_at FROM works;
DROP TABLE works;
ALTER TABLE works__category RENAME TO works;
`;

/** 去掉作品类型的枚举 CHECK，改成引用 categories。外键开关不能放进事务。只查 works 和 entries，别的表里的旧孤儿行不挡住升级；这两张有问题就整笔回滚，不记 v5。 */
async function rebuildWorksForCategories(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  const appliedAt = nowMs();
  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync(CATEGORY_SQL);
      await db.execAsync(WORKS_CATEGORY_SQL);
      const brokenWorks = await db.getAllAsync('PRAGMA foreign_key_check(works)');
      const brokenEntries = await db.getAllAsync('PRAGMA foreign_key_check(entries)');
      if (brokenWorks.length > 0 || brokenEntries.length > 0) throw new Error(MIGRATION_FAILED);
      await db.runAsync('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [5, appliedAt]);
    });
  } catch (error) {
    const wrapped = new Error(MIGRATION_FAILED);
    (wrapped as Error & { cause?: unknown }).cause = error;
    throw wrapped;
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
}

/** SQLite 改不了已有 CHECK，而且 foreign_keys 不能在事务里开关。 */
async function rebuildWorksForGame(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  const appliedAt = nowMs();
  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync(WORKS_GAME_SQL);
      await db.runAsync('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [4, appliedAt]);
    });
  } catch (error) {
    const wrapped = new Error(MIGRATION_FAILED);
    (wrapped as Error & { cause?: unknown }).cause = error;
    throw wrapped;
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
}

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
    if (migration.version === 4) {
      await rebuildWorksForGame(db);
      continue;
    }
    if (migration.version === 5) {
      await rebuildWorksForCategories(db);
      continue;
    }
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
