jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: { document: {} } }));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { insertEntry, insertWork, replaceLibrary } from '@/db/repository';
import { backfillImageSizes } from '@/images/backfill';
import { JPEG_HEADER_BYTES, clipJpegHeader } from '@/images/files';
import { jpegPixelSize, minimalJpeg } from '@/images/pixels';

const work = {
  id: 'w1',
  title: '哆啦',
  type: 'MANGA' as const,
  createdAt: 1,
  updatedAt: 1,
};

describe('旧插图补宽高', () => {
  it('IMG-A03 从文件头补上宽高，读不到则保持空', async () => {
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
      { path: 'images/e1/missing.jpg', width: null, height: null },
    ]);
    sqlite.close();
  });

  it('IMG-A03 查出后换了图，旧测量不覆盖新行的宽高', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '',
      recordedAt: 2,
      updatedAt: 2,
      images: ['images/e1/old.jpg'],
    });
    await backfillImageSizes(db, async (path) => {
      expect(path).toBe('images/e1/old.jpg');
      await db.runAsync('UPDATE entry_images SET path = ?, width = ?, height = ? WHERE entry_id = ? AND position = ?', [
        'images/e1/new.jpg',
        640,
        480,
        'e1',
        0,
      ]);
      return minimalJpeg(100, 200);
    });
    const rows = sqlite.prepare('SELECT path, width, height FROM entry_images').all();
    expect(rows).toEqual([{ path: 'images/e1/new.jpg', width: 640, height: 480 }]);
    sqlite.close();
  });

  it('IMG-A03 恢复同 id 备份后，迟到的补写不覆盖已有宽高', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '旧',
      recordedAt: 2,
      updatedAt: 2,
      images: ['images/e1/old.jpg'],
    });
    await backfillImageSizes(db, async () => {
      await replaceLibrary(
        db,
        [work],
        [
          {
            id: 'e1',
            workId: 'w1',
            note: '恢复',
            recordedAt: 2,
            updatedAt: 8,
            images: ['images/e1/old.jpg'],
            imageSizes: [{ width: 800, height: 600 }],
          },
        ],
      );
      return minimalJpeg(10, 20);
    });
    const rows = sqlite.prepare('SELECT entry_id, path, width, height FROM entry_images').all();
    expect(rows).toEqual([{ entry_id: 'e1', path: 'images/e1/old.jpg', width: 800, height: 600 }]);
    sqlite.close();
  });

  it('只读文件头，并且补宽高发生在正在打开之后', () => {
    const jpeg = minimalJpeg(640, 480);
    const padded = new Uint8Array(JPEG_HEADER_BYTES + 100);
    padded.set(jpeg, 0);
    const head = clipJpegHeader(padded);
    expect(head.byteLength).toBe(JPEG_HEADER_BYTES);
    expect(jpegPixelSize(head)).toEqual({ width: 640, height: 480 });
    const backfill = readFileSync(join(process.cwd(), 'src/images/backfill.ts'), 'utf8');
    const files = readFileSync(join(process.cwd(), 'src/images/files.ts'), 'utf8');
    const layout = readFileSync(join(process.cwd(), 'src/app/_layout.tsx'), 'utf8');
    expect(backfill).toContain('readImageHeader');
    expect(files).toContain('readBytes(JPEG_HEADER_BYTES)');
    const open = layout.slice(layout.indexOf('async function openDatabase'), layout.indexOf('function ImageSizeBackfill'));
    expect(open).not.toContain('backfillImageSizes');
    expect(layout).toContain('await backfillImageSizes(db)');
  });
});
