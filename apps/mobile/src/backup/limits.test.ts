import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { zipSync } from 'fflate';

import { parseBackup } from '@guanyue/shared';

import { minimalJpeg } from '@/images/pixels';

import { restoreHasRoom } from './room';
import { interpretBackup, readBackupZip } from './zip';

const work = { id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 10, updatedAt: 10 };
const entry = { id: 'e1', workId: 'w1', note: '有图', recordedAt: 20, updatedAt: 20 };

function backupJson(extra: Record<string, unknown>): string {
  return JSON.stringify({
    app: 'guanyue',
    schemaVersion: 2,
    exportedAt: 30,
    works: [work],
    entries: [entry],
    ...extra,
  });
}

describe('备份边界', () => {
  it('压缩比过高的 zip 在解压前拒绝', () => {
    const packed = zipSync({ 'backup.json': new Uint8Array(256 * 1024) }, { level: 9 });
    const parsed = readBackupZip(packed);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.code).toBe('unreadable');
      expect(parsed.message).toBe('这个文件无法读取，不是回首的备份');
    }
  });

  it('v1 带图、重复路径、读不出宽高的图都整份失败', () => {
    const v1 = parseBackup(JSON.stringify({
      app: 'guanyue',
      schemaVersion: 1,
      exportedAt: 1,
      works: [work],
      entries: [{ ...entry, images: ['images/e1/0.jpg'] }],
    }));
    expect(v1.ok).toBe(false);
    if (!v1.ok) expect(v1.message).toBe('备份格式不正确');

    const path = 'images/e1/0.jpg';
    const duplicate = parseBackup(backupJson({
      entries: [
        { ...entry, images: [path] },
        { ...entry, id: 'e2', images: [path] },
      ],
    }), new Set([path]));
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe('duplicate');

    const bare = parseBackup(backupJson({ entries: [{ ...entry, images: [path] }] }));
    expect(bare.ok).toBe(false);
    if (!bare.ok) expect(bare.code).toBe('bad-images');

    const garbage = interpretBackup(zipSync({
      'backup.json': new TextEncoder().encode(backupJson({ entries: [{ ...entry, images: [path] }] })),
      [path]: Uint8Array.from([1, 2, 3, 4]),
    }));
    expect(garbage.ok).toBe(false);
    if (!garbage.ok) expect(garbage.message).toBe('备份里的插图不完整或无法读取');
  });

  it('zip 里没被引用的图片忽略', () => {
    const path = 'images/e1/0.jpg';
    const parsed = interpretBackup(zipSync({
      'backup.json': new TextEncoder().encode(backupJson({ entries: [{ ...entry, images: [path] }] })),
      [path]: minimalJpeg(16, 16),
      'images/e1/1.jpg': minimalJpeg(8, 8),
      'extra.txt': new TextEncoder().encode('ignore'),
    }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(Object.keys(parsed.files)).toEqual([path]);
  });

  it('新的自动备份是 zip，导出这份按原文件扩展名写', () => {
    const settings = readFileSync(join(process.cwd(), 'src/app/settings.tsx'), 'utf8');
    expect(settings).toContain("row.name.endsWith('.json')");
    expect(settings).toContain(".replace(/\\.zip$/i, '.json')");
    const commit = settings.indexOf('committed = true');
    expect(settings.indexOf('await promoteIncoming')).toBeGreaterThan(commit);
    expect(settings.indexOf('await bumpImageCacheRevision')).toBeGreaterThan(settings.indexOf('await promoteIncoming'));
    expect(settings.indexOf('await removeImages(previous')).toBeGreaterThan(settings.indexOf('await promoteIncoming'));
    expect(settings).toContain('if (!committed) await clearIncoming');
    expect(settings).toContain('恢复失败，原有数据没有改动');
    expect(settings).toContain('已恢复，有的图片没有写入');
    expect(settings.indexOf('restoreHasRoom(')).toBeLessThan(settings.indexOf('await writeAutoBackup'));
    expect(settings).toContain("message: '图片没能保存，请再试一次'");
  });

  it('空间读数不可用时不拦恢复，读数小于图片字节时拒绝', () => {
    expect(restoreHasRoom(Number.NaN, 100)).toBe(true);
    expect(restoreHasRoom(Number.POSITIVE_INFINITY, 100)).toBe(true);
    expect(restoreHasRoom(-1, 100)).toBe(true);
    expect(restoreHasRoom(0, 0)).toBe(true);
    expect(restoreHasRoom(100, 100)).toBe(true);
    expect(restoreHasRoom(99, 100)).toBe(false);
    expect(restoreHasRoom(0, 1)).toBe(false);
  });
});
