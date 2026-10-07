jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: { document: {} } }));

import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { backfillImageSizes } from '@/images/backfill';
import { minimalJpeg } from '@/images/pixels';

describe('旧插图补宽高', () => {
  it('IMG-A03 从文件头补上转正前就写在文件里的宽高，读不到则 16×9', async () => {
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
      INSERT INTO works (id, title, type, created_at, updated_at) VALUES ('w1', '哆啦', 'MANGA', 1, 1);
      INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES ('e1', 'w1', '', 2, 2);
      INSERT INTO entry_images (entry_id, position, path) VALUES
        ('e1', 0, 'images/e1/known.jpg'),
        ('e1', 1, 'images/e1/missing.jpg');
    `);
    await initDatabase(db);
    await backfillImageSizes(db, async (path) => (path.endsWith('known.jpg') ? minimalJpeg(900, 1600) : null));
    const rows = sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all() as { path: string; width: number; height: number }[];
    expect(rows).toEqual([
      { path: 'images/e1/known.jpg', width: 900, height: 1600 },
      { path: 'images/e1/missing.jpg', width: 16, height: 9 },
    ]);
    sqlite.close();
  });
});
