import type { SQLiteDatabase } from 'expo-sqlite';

import { getMeta, setMeta } from '@/db/repository';
import { nowMs } from '@/lib/id';

/** 搬过一次就记在本机设置里。没搬成不记完成，下次启动再试，不提示。 */
export const ALBUM_MIGRATED_KEY = 'albumMigrated';

/** 没搬成的次数。达到上限后留在原处，不当成已经搬完。 */
export const ALBUM_MIGRATE_ATTEMPTS_KEY = 'albumMigrateAttempts';

export const ALBUM_MIGRATE_ATTEMPT_LIMIT = 3;

export type AlbumMigrateResult = 'skipped' | 'done' | 'retry';

function readAttempts(value: string | null): number {
  const parsed = Number(value ?? '0');
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.floor(parsed);
}

export async function migrateAlbumFolder(
  db: SQLiteDatabase,
  relocate: () => Promise<void>,
  os: string,
): Promise<AlbumMigrateResult> {
  if (os !== 'android') return 'skipped';
  if ((await getMeta(db, ALBUM_MIGRATED_KEY)) === '1') return 'skipped';
  const attempts = readAttempts(await getMeta(db, ALBUM_MIGRATE_ATTEMPTS_KEY));
  if (attempts >= ALBUM_MIGRATE_ATTEMPT_LIMIT) return 'skipped';
  try {
    await relocate();
  } catch {
    await setMeta(db, ALBUM_MIGRATE_ATTEMPTS_KEY, String(attempts + 1), nowMs(), false);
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
