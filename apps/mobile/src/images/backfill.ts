import type { SQLiteDatabase } from 'expo-sqlite';

import { readImageHeader } from '@/images/files';
import { imagePixelSize } from '@/images/pixels';

/** 旧行没有宽高时，从 JPEG 文件头补。读不到就保持 NULL，界面另行按 16:9 显示。 */
export async function backfillImageSizes(
  db: SQLiteDatabase,
  readBytes: (path: string) => Promise<Uint8Array | null> = readImageHeader,
): Promise<void> {
  const rows = await db.getAllAsync<{ entry_id: string; position: number; path: string; width: number | null; height: number | null }>(
    'SELECT entry_id, position, path, width, height FROM entry_images WHERE width IS NULL OR height IS NULL OR width <= 0 OR height <= 0',
  );
  for (const row of rows) {
    try {
      const bytes = await readBytes(row.path);
      const measured = bytes ? imagePixelSize(bytes) : null;
      if (!measured) continue;
      await db.runAsync(
        'UPDATE entry_images SET width = ?, height = ? WHERE entry_id = ? AND position = ? AND path = ? AND (width IS NULL OR height IS NULL OR width <= 0 OR height <= 0)',
        [measured.width, measured.height, row.entry_id, row.position, row.path],
      );
    } catch {
      // 文件头暂时读不到就留着 NULL，下次打开再试。
    }
  }
}
