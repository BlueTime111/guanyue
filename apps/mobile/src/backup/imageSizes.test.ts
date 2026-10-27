import { BACKUP_SCHEMA_VERSION, parseBackup } from '@guanyue/shared';

import { resolveImageSizes } from '@/backup/sizes';
import { packBackupZip, interpretBackup } from '@/backup/zip';
import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { replaceLibrary } from '@/db/repository';
import { minimalJpeg } from '@/images/pixels';

const work = { id: 'w1', title: '哆啦', type: 'MANGA' as const, createdAt: 1, updatedAt: 1 };
const entry = { id: 'e1', workId: 'w1', note: '一句', recordedAt: 2, updatedAt: 2, images: ['images/e1/a.jpg'] };

describe('备份里的图片尺寸', () => {
  it('IMG-A09 旧备份仍能导入；有 imageSizes 就用，没有就从文件头补，读不到返回 null', () => {
    const declared = parseBackup(
      JSON.stringify({
        app: 'guanyue',
        schemaVersion: 2,
        exportedAt: 3,
        works: [work],
        entries: [{ ...entry, imageSizes: [{ width: 640, height: 480 }] }],
      }),
      new Set(entry.images),
    );
    expect(declared.ok).toBe(true);
    if (!declared.ok) return;
    expect(declared.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(declared.backup.entries[0]?.imageSizes).toEqual([{ width: 640, height: 480 }]);

    const portrait = minimalJpeg(800, 1200);
    const oldJson = JSON.stringify({ app: 'guanyue', schemaVersion: 2, exportedAt: 3, works: [work], entries: [entry] });
    const zip = packBackupZip(oldJson, { 'images/e1/a.jpg': portrait });
    const restored = interpretBackup(zip);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(restored.backup.entries[0]?.imageSizes).toEqual([{ width: 800, height: 1200 }]);

    expect(resolveImageSizes(entry.images, undefined, {})).toEqual([null]);
    expect(resolveImageSizes(entry.images, [{ width: 10, height: 20 }], { 'images/e1/a.jpg': portrait })).toEqual([{ width: 10, height: 20 }]);
  });

  it('IMG-A09 长度不符、小数、0、负数、字符串和非对象都从文件头补', () => {
    const portrait = minimalJpeg(800, 1200);
    const invalid = [
      [{ width: 1, height: 1 }, { width: 2, height: 2 }],
      [{ width: 1.5, height: 480 }],
      [{ width: 0, height: 480 }],
      [{ width: -1, height: 480 }],
      [{ width: '640', height: 480 }],
      'nope',
    ];
    for (const imageSizes of invalid) {
      const parsed = parseBackup(
        JSON.stringify({
          app: 'guanyue',
          schemaVersion: 2,
          exportedAt: 3,
          works: [work],
          entries: [{ ...entry, imageSizes }],
        }),
        new Set(entry.images),
      );
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.backup.entries[0]?.imageSizes).toBeUndefined();
      expect(resolveImageSizes(entry.images, parsed.backup.entries[0]?.imageSizes, { 'images/e1/a.jpg': portrait })).toEqual([
        { width: 800, height: 1200 },
      ]);
    }
  });

  it('IMG-A09 读不到 SOF 时 resolveImageSizes 返回 null，整库替换写成 NULL', async () => {
    const sizes = resolveImageSizes(entry.images, undefined, { 'images/e1/a.jpg': Uint8Array.from([1, 2, 3, 4]) });
    expect(sizes).toEqual([null]);
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await replaceLibrary(db, [work], [{ ...entry, images: [...entry.images], imageSizes: sizes }]);
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images').get()).toEqual({
      path: 'images/e1/a.jpg',
      width: null,
      height: null,
    });
    sqlite.close();
  });
});
