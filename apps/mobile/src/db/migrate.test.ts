import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { initDatabase } from './migrate';
import { openMemoryDatabase } from './memory-sqlite';

describe('数据库迁移', () => {
  it('建立作品、记录和本机设置表，并打开外键', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);

    const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[];
    const names = tables.map((row) => row.name);
    expect(names).toEqual(expect.arrayContaining(['works', 'entries', 'app_meta', 'schema_migrations', 'categories']));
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
    expect(row.count).toBe(5);
    sqlite.close();
  });

  it('A47：vc5 的库升上来后作品、记录和设置都还在，插图表是空的', async () => {
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(`
      CREATE TABLE works (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE entries (
        id TEXT PRIMARY KEY NOT NULL,
        work_id TEXT NOT NULL,
        note TEXT NOT NULL,
        recorded_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '葬送的芙莉莲', 'MANGA', 10, 10);
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES ('e1', 'w1', '旧记录', 20, 20);
      INSERT INTO app_meta (key, value, updated_at) VALUES ('theme', 'dark', 30);
    `);
    await initDatabase(db);
    const work = sqlite.prepare('SELECT title FROM works WHERE id = ?').get('w1') as { title: string };
    const entry = sqlite.prepare('SELECT note FROM entries WHERE id = ?').get('e1') as { note: string };
    const theme = sqlite.prepare('SELECT value FROM app_meta WHERE key = ?').get('theme') as { value: string };
    const images = sqlite.prepare('SELECT COUNT(*) AS count FROM entry_images').get() as { count: number };
    const version = sqlite.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get() as { count: number };
    expect(work.title).toBe('葬送的芙莉莲');
    expect(entry.note).toBe('旧记录');
    expect(theme.value).toBe('dark');
    expect(images.count).toBe(0);
    expect(version.count).toBe(5);
    sqlite.close();
  });

  it('IMG-A03 升级后 entry_images 有可空的宽高列', async () => {
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(`
      CREATE TABLE works (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE entries (
        id TEXT PRIMARY KEY NOT NULL,
        work_id TEXT NOT NULL,
        note TEXT NOT NULL,
        recorded_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE entry_images (
        entry_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        path TEXT NOT NULL,
        PRIMARY KEY (entry_id, position)
      );
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1), (2, 2);
      INSERT INTO entry_images (entry_id, position, path) VALUES ('e1', 0, 'images/e1/0.jpg');
    `);
    await initDatabase(db);
    const columns = sqlite.prepare('PRAGMA table_info(entry_images)').all() as { name: string; notnull: number }[];
    const width = columns.find((column) => column.name === 'width');
    const height = columns.find((column) => column.name === 'height');
    expect(width?.notnull).toBe(0);
    expect(height?.notnull).toBe(0);
    const row = sqlite.prepare('SELECT width, height FROM entry_images').get() as { width: number | null; height: number | null };
    expect(row).toEqual({ width: null, height: null });
    sqlite.close();
  });

  it('没有单独的降级路径', () => {
    const source = readFileSync(join(process.cwd(), 'src/db/migrate.ts'), 'utf8');
    expect(source).not.toMatch(/downgrade/i);
    expect(source.indexOf('INSERT INTO works__game')).toBeLessThan(source.indexOf('DROP TABLE works'));
  });

  it('真实 v1 建表（记录级联删除）升级后作品、记录和图片都还在，外键检查为空', async () => {
    const source = readFileSync(join(process.cwd(), 'src/db/migrate.ts'), 'utf8');
    const sqlOf = (version: number) => {
      const at = source.indexOf(`version: ${version}`);
      const start = source.indexOf('sql: `', at) + 'sql: `'.length;
      return source.slice(start, source.indexOf('`,', start));
    };
    const v1 = sqlOf(1);
    expect(v1).toContain('REFERENCES works(id) ON DELETE CASCADE');
    const v2 = sqlOf(2);
    expect(v2).toContain('REFERENCES entries(id) ON DELETE CASCADE');
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(v1);
    sqlite.exec(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1);
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '葬送的芙莉莲', 'MANGA', 10, 10);
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES ('e1', 'w1', '旧记录', 20, 20);
    `);
    sqlite.exec(v2);
    sqlite.exec(sqlOf(3));
    sqlite.exec(`
      INSERT INTO schema_migrations (version, applied_at) VALUES (2, 2), (3, 3);
      INSERT INTO entry_images (entry_id, position, path, width, height) VALUES ('e1', 0, 'images/e1/0.jpg', 32, 16);
    `);
    const count = (table: string) => (sqlite.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
    const before = { works: count('works'), entries: count('entries'), images: count('entry_images') };
    await initDatabase(db);
    expect({ works: count('works'), entries: count('entries'), images: count('entry_images') }).toEqual(before);
    expect(before).toEqual({ works: 1, entries: 1, images: 1 });
    const work = sqlite.prepare('SELECT title, type FROM works WHERE id = ?').get('w1') as { title: string; type: string };
    expect(work).toEqual({ title: '葬送的芙莉莲', type: 'MANGA' });
    sqlite.exec('PRAGMA foreign_keys = ON');
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    sqlite.close();
  });

  it('旧库升级后能写入游戏，原有作品还在，别的类型仍然拒绝', async () => {
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(`
      CREATE TABLE works (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('MANGA', 'MOVIE', 'SERIES')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE entries (
        id TEXT PRIMARY KEY NOT NULL,
        work_id TEXT NOT NULL,
        note TEXT NOT NULL,
        recorded_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE app_meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE entry_images (
        entry_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        path TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        PRIMARY KEY (entry_id, position)
      );
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1), (2, 2), (3, 3);
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '葬送的芙莉莲', 'MANGA', 10, 10);
    `);
    await initDatabase(db);
    sqlite.prepare("INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('g1', '原神', 'GAME', 11, 11)").run();
    const rows = sqlite.prepare('SELECT id, type FROM works ORDER BY id').all() as { id: string; type: string }[];
    expect(rows).toEqual([{ id: 'g1', type: 'GAME' }, { id: 'w1', type: 'MANGA' }]);
    expect(() => {
      sqlite.prepare("INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('x', '别的', 'show', 12, 12)").run();
    }).toThrow();
    const versions = sqlite.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
    expect(versions.map((row) => row.version)).toEqual([1, 2, 3, 4, 5]);
    sqlite.close();
  });

  it('v4 库升到 v5 后作品、图片、落款和记录都还在，外键检查为空，删作品仍级联', async () => {
    const source = readFileSync(join(process.cwd(), 'src/db/migrate.ts'), 'utf8');
    const rebuild = source.slice(source.indexOf('async function rebuildWorksForCategories'), source.indexOf('async function rebuildWorksForGame'));
    expect(rebuild).toContain('PRAGMA foreign_key_check');
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(`
      CREATE TABLE works (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('MANGA', 'MOVIE', 'SERIES', 'GAME')),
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
      CREATE TABLE entry_images (
        entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
        position INTEGER NOT NULL CHECK (position >= 0 AND position < 3),
        path TEXT NOT NULL,
        width INTEGER,
        height INTEGER,
        PRIMARY KEY (entry_id, position)
      );
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1), (2, 2), (3, 3), (4, 4);
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES
        ('g1', '原神', 'GAME', 11, 11),
        ('w1', '葬送的芙莉莲', 'MANGA', 10, 10);
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES
        ('eg', 'g1', '通关', 21, 21),
        ('e1', 'w1', '旧记录', 20, 20);
      INSERT INTO entry_images (entry_id, position, path, width, height) VALUES
        ('eg', 0, 'images/eg/0.jpg', 40, 20),
        ('eg', 1, 'images/eg/1.jpg', 30, 30);
      INSERT INTO app_meta (key, value, updated_at) VALUES ('shareSlogan', '拾忆', 30);
    `);
    const count = (table: string) => (sqlite.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
    const before = { works: count('works'), entries: count('entries'), images: count('entry_images') };
    await initDatabase(db);
    expect({ works: count('works'), entries: count('entries'), images: count('entry_images') }).toEqual(before);
    expect(before).toEqual({ works: 2, entries: 2, images: 2 });
    const game = sqlite.prepare('SELECT title, type FROM works WHERE id = ?').get('g1') as { title: string; type: string };
    expect(game).toEqual({ title: '原神', type: 'GAME' });
    const slogan = sqlite.prepare("SELECT value FROM app_meta WHERE key = 'shareSlogan'").get() as { value: string };
    expect(slogan.value).toBe('拾忆');
    sqlite.exec('PRAGMA foreign_keys = ON');
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    sqlite.prepare("DELETE FROM works WHERE id = 'g1'").run();
    expect(sqlite.prepare("SELECT id FROM entries WHERE work_id = 'g1'").all()).toEqual([]);
    expect(sqlite.prepare("SELECT path FROM entry_images").all()).toEqual([]);
    expect(sqlite.prepare("SELECT note FROM entries WHERE id = 'e1'").get()).toEqual({ note: '旧记录' });
    sqlite.close();
  });

  it('v5 外键检查失败时整笔回滚，不记升级完成', async () => {
    const source = readFileSync(join(process.cwd(), 'src/db/migrate.ts'), 'utf8');
    const rebuild = source.slice(source.indexOf('async function rebuildWorksForCategories'), source.indexOf('async function rebuildWorksForGame'));
    const transaction = rebuild.slice(rebuild.indexOf('withTransactionAsync'), rebuild.indexOf('catch (error)'));
    expect(transaction).toContain('PRAGMA foreign_key_check(works)');
    expect(transaction).toContain('PRAGMA foreign_key_check(entries)');
    expect(transaction).not.toMatch(/PRAGMA foreign_key_check(?!\()/);
    expect(transaction.indexOf('PRAGMA foreign_key_check(works)')).toBeLessThan(transaction.indexOf('schema_migrations'));
    const { sqlite, db } = openMemoryDatabase();
    sqlite.exec(`
      CREATE TABLE works (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1), (2, 2), (3, 3), (4, 4);
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '不属于', 'SHOW', 10, 10);
    `);
    await expect(initDatabase(db)).rejects.toThrow('数据升级失败，请勿卸载 App，并联系开发者');
    const versions = sqlite.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[];
    expect(versions.map((row) => row.version)).toEqual([1, 2, 3, 4]);
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'categories'").get()).toBeUndefined();
    expect(sqlite.prepare('SELECT title, type FROM works WHERE id = ?').get('w1')).toEqual({ title: '不属于', type: 'SHOW' });
    sqlite.close();
  });

  it('别的表有孤儿行时仍能升到 v5，记录对不上作品则回滚', async () => {
    const orphan = (sqlite: { exec: (sql: string) => void }) => {
      sqlite.exec(`
        CREATE TABLE works (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          type TEXT NOT NULL,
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
        CREATE TABLE entry_images (
          entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          path TEXT NOT NULL,
          PRIMARY KEY (entry_id, position)
        );
        CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
        INSERT INTO schema_migrations (version, applied_at) VALUES (1, 1), (2, 2), (3, 3), (4, 4);
        INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '葬送的芙莉莲', 'MANGA', 10, 10);
      `);
    };
    const versionsOf = (sqlite: { prepare: (sql: string) => { all: () => { version: number }[] } }) =>
      sqlite.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((row) => row.version);

    const kept = openMemoryDatabase();
    orphan(kept.sqlite);
    kept.sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES ('e1', 'w1', '旧记录', 20, 20);
      INSERT INTO entry_images (entry_id, position, path) VALUES ('missing', 0, 'images/missing/0.jpg');
    `);
    await initDatabase(kept.db);
    expect(versionsOf(kept.sqlite)).toEqual([1, 2, 3, 4, 5]);
    kept.sqlite.exec('PRAGMA foreign_keys = ON');
    expect(kept.sqlite.prepare('PRAGMA foreign_key_check(works)').all()).toEqual([]);
    expect(kept.sqlite.prepare('PRAGMA foreign_key_check(entries)').all()).toEqual([]);
    expect(kept.sqlite.prepare('PRAGMA foreign_key_check(entry_images)').all().length).toBeGreaterThan(0);
    expect(kept.sqlite.prepare('SELECT path FROM entry_images').get()).toEqual({ path: 'images/missing/0.jpg' });
    expect(kept.sqlite.prepare('SELECT type FROM works WHERE id = ?').get('w1')).toEqual({ type: 'MANGA' });
    kept.sqlite.close();

    const blocked = openMemoryDatabase();
    orphan(blocked.sqlite);
    blocked.sqlite.exec(`
      PRAGMA foreign_keys = OFF;
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES ('e1', 'gone', '对不上', 20, 20);
    `);
    await expect(initDatabase(blocked.db)).rejects.toThrow('数据升级失败，请勿卸载 App，并联系开发者');
    expect(versionsOf(blocked.sqlite)).toEqual([1, 2, 3, 4]);
    expect(blocked.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'categories'").get()).toBeUndefined();
    expect(blocked.sqlite.prepare('SELECT work_id FROM entries WHERE id = ?').get('e1')).toEqual({ work_id: 'gone' });
    blocked.sqlite.close();
  });
});
