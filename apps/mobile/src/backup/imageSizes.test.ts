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
});
