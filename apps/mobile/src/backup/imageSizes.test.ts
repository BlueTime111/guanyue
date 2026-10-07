import { BACKUP_SCHEMA_VERSION, parseBackup } from '@guanyue/shared';

import { resolveImageSizes } from '@/backup/sizes';
import { packBackupZip, interpretBackup } from '@/backup/zip';
import { minimalJpeg } from '@/images/pixels';

const work = { id: 'w1', title: '哆啦', type: 'MANGA' as const, createdAt: 1, updatedAt: 1 };
const entry = { id: 'e1', workId: 'w1', note: '一句', recordedAt: 2, updatedAt: 2, images: ['images/e1/a.jpg'] };

describe('备份里的图片尺寸', () => {
  it('IMG-A09 schemaVersion 仍是 2；有 imageSizes 就用，旧备份从文件头补，读不到按 16:9', () => {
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
    expect(restored.backup.schemaVersion).toBe(2);
    expect(restored.backup.entries[0]?.imageSizes).toEqual([{ width: 800, height: 1200 }]);

    expect(resolveImageSizes(entry.images, undefined, {})).toEqual([{ width: 16, height: 9 }]);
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
});
