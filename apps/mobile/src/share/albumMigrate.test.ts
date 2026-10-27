import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { initDatabase } from '@/db/migrate';
import { getMeta } from '@/db/repository';
import { openMemoryDatabase } from '@/db/memory-sqlite';

import { ALBUM_MIGRATE_ATTEMPTS_KEY, ALBUM_MIGRATE_ATTEMPT_LIMIT, ALBUM_MIGRATED_KEY, migrateAlbumFolder } from './albumMigrate';

describe('相册目录搬迁', () => {
  it('第一次启动搬走自己的图，并记下来', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const relocate = jest.fn(async () => {});
    await expect(migrateAlbumFolder(db, relocate, 'android')).resolves.toBe('done');
    expect(relocate).toHaveBeenCalledTimes(1);
    expect(await getMeta(db, ALBUM_MIGRATED_KEY)).toBe('1');
    await migrateAlbumFolder(db, relocate, 'android');
    expect(relocate).toHaveBeenCalledTimes(1);
    sqlite.close();
  });

  it('搬不动就留在原处：这次不记完成，也不把错误抛到界面', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const relocate = jest.fn(async () => {
      throw new Error('SecurityException');
    });
    await expect(migrateAlbumFolder(db, relocate, 'android')).resolves.toBe('retry');
    expect(await getMeta(db, ALBUM_MIGRATED_KEY)).toBeNull();
    expect(await getMeta(db, ALBUM_MIGRATE_ATTEMPTS_KEY)).toBe('1');
    sqlite.close();
  });

  it('连着三次搬不动就停，不当成已经搬完', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const relocate = jest.fn(async () => {
      throw new Error('SecurityException');
    });
    for (let i = 1; i <= ALBUM_MIGRATE_ATTEMPT_LIMIT; i++) {
      await expect(migrateAlbumFolder(db, relocate, 'android')).resolves.toBe('retry');
      expect(await getMeta(db, ALBUM_MIGRATE_ATTEMPTS_KEY)).toBe(String(i));
    }
    expect(relocate).toHaveBeenCalledTimes(ALBUM_MIGRATE_ATTEMPT_LIMIT);
    expect(await getMeta(db, ALBUM_MIGRATED_KEY)).toBeNull();
    await expect(migrateAlbumFolder(db, relocate, 'android')).resolves.toBe('skipped');
    expect(relocate).toHaveBeenCalledTimes(ALBUM_MIGRATE_ATTEMPT_LIMIT);
    expect(await getMeta(db, ALBUM_MIGRATED_KEY)).toBeNull();
    sqlite.close();
  });

  it('首屏出来后再搬，openDatabase 不再等待，失败只记日志', () => {
    const layout = readFileSync(join(process.cwd(), 'src/app/_layout.tsx'), 'utf8');
    const open = layout.slice(layout.indexOf('async function openDatabase'), layout.indexOf('function AlbumMigrate'));
    expect(open).not.toContain('migrateAlbumOnLaunch');
    const task = layout.slice(layout.indexOf('function AlbumMigrate'), layout.indexOf('function ImageSizeBackfill'));
    expect(task).toContain("import('@/share/albumMigrate')");
    expect(task).toContain('console.warn');
    expect(task).not.toContain('await migrateAlbumOnLaunch');
    expect(layout).toContain('<AlbumMigrate />');
  });

  it('不是安卓就不碰相册', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const relocate = jest.fn(async () => {});
    await expect(migrateAlbumFolder(db, relocate, 'ios')).resolves.toBe('skipped');
    expect(relocate).not.toHaveBeenCalled();
    sqlite.close();
  });
});
