import { initDatabase } from '@/db/migrate';
import { getMeta } from '@/db/repository';
import { openMemoryDatabase } from '@/db/memory-sqlite';

import { ALBUM_MIGRATED_KEY, migrateAlbumFolder } from './albumMigrate';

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
    sqlite.close();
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
