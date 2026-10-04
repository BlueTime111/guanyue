import { initDatabase } from './migrate';
import { openMemoryDatabase } from './memory-sqlite';

describe('数据库迁移', () => {
  it('建立作品、记录和本机设置表，并打开外键', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);

    const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[];
    const names = tables.map((row) => row.name);
    expect(names).toEqual(expect.arrayContaining(['works', 'entries', 'app_meta', 'schema_migrations']));
    expect(names).not.toContain('media');
    expect(names).not.toContain('library_item');
    expect(names).not.toContain('progress_log');

    const indexes = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[];
    const indexNames = indexes.map((row) => row.name);
    expect(indexNames).toContain('idx_entries_work');
    expect(indexNames).toContain('idx_entries_timeline');

    const foreignKeys = sqlite.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
    expect(foreignKeys.foreign_keys).toBe(1);
    sqlite.close();
  });

  it('重复打开不会再插一条迁移记录', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await initDatabase(db);
    const row = sqlite.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get() as { count: number };
    expect(row.count).toBe(1);
    sqlite.close();
  });
});
