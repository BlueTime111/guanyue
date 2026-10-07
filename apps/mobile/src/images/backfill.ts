import type { SQLiteDatabase } from 'expo-sqlite';

import { FALLBACK_IMAGE_HEIGHT, FALLBACK_IMAGE_WIDTH } from '@/image';
import { readImageHeader } from '@/images/files';
import { jpegPixelSize } from '@/images/pixels';

/** 旧行没有宽高时，从 JPEG 文件头补。读不到就记 16×9，界面按 16:9 显示。 */
export async function backfillImageSizes(
  db: SQLiteDatabase,
  readBytes: (path: string) => Promise<Uint8Array | null> = readImageHeader,
): Promise<void> {
  const rows = await db.getAllAsync<{ entry_id: string; position: number; path: string; width: number | null; height: number | null }>(
    'SELECT entry_id, position, path, width, height FROM entry_images WHERE width IS NULL OR height IS NULL OR width <= 0 OR height <= 0',
  );
  for (const row of rows) {
    let width = FALLBACK_IMAGE_WIDTH;
    let height = FALLBACK_IMAGE_HEIGHT;
    try {
      const bytes = await readBytes(row.path);
      const measured = bytes ? jpegPixelSize(bytes) : null;
      if (measured) {
        width = measured.width;
        height = measured.height;
      }
    } catch {
      // 文件暂时读不到，先按 16:9 记上，避免下次启动反复扫。
    }
    await db.runAsync('UPDATE entry_images SET width = ?, height = ? WHERE entry_id = ? AND position = ?', [width, height, row.entry_id, row.position]);
  }
}
