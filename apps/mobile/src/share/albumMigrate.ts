import type { SQLiteDatabase } from 'expo-sqlite';

import { getMeta, setMeta } from '@/db/repository';
import { nowMs } from '@/lib/id';

/** 搬过一次就记在本机设置里。没搬成不记，下次启动再试，不提示。 */
export const ALBUM_MIGRATED_KEY = 'albumMigrated';

export type AlbumMigrateResult = 'skipped' | 'done' | 'retry';

export async function migrateAlbumFolder(
  db: SQLiteDatabase,
  relocate: () => Promise<void>,
  os: string,
): Promise<AlbumMigrateResult> {
  if (os !== 'android') return 'skipped';
  if ((await getMeta(db, ALBUM_MIGRATED_KEY)) === '1') return 'skipped';
  try {
    await relocate();
  } catch {
    return 'retry';
  }
  await setMeta(db, ALBUM_MIGRATED_KEY, '1', nowMs(), false);
  return 'done';
}

/** 启动时调用。测试不走这里，避免拉起原生模块。 */
export async function migrateAlbumOnLaunch(db: SQLiteDatabase): Promise<AlbumMigrateResult> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Platform } = require('react-native') as { Platform: { OS: string } };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { migrateOwnedAlbum } = require('./gallery') as { migrateOwnedAlbum: () => Promise<void> };
  return migrateAlbumFolder(db, migrateOwnedAlbum, Platform.OS);
}
