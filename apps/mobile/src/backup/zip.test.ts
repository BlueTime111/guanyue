import { strFromU8, unzipSync, zipSync } from 'fflate';

import { minimalJpeg } from '@/images/pixels';

import { packBackupZip, readBackupZip } from './zip';

const json = JSON.stringify({
  app: 'guanyue',
  schemaVersion: 2,
  exportedAt: 30,
  works: [{ id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 10, updatedAt: 10 }],
  entries: [
    {
      id: 'e1',
      workId: 'w1',
      note: '有图',
      recordedAt: 20,
      updatedAt: 20,
      images: ['images/e1/0.jpg'],
    },
  ],
});

const v1 = JSON.stringify({
  app: 'guanyue',
  schemaVersion: 1,
  exportedAt: 30,
  works: [{ id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 10, updatedAt: 10 }],
  entries: [{ id: 'e1', workId: 'w1', note: '旧备份', recordedAt: 20, updatedAt: 20 }],
});

describe('备份 zip', () => {
  it('v2 打包再读回，图片字节还在', () => {
    const jpeg = minimalJpeg(32, 16);
    const packed = packBackupZip(json, { 'images/e1/0.jpg': jpeg });
    const parsed = readBackupZip(packed);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.backup.schemaVersion).toBe(2);
      expect(parsed.backup.entries[0]?.images).toEqual(['images/e1/0.jpg']);
      expect(parsed.backup.entries[0]?.note).toBe('有图');
    }
    const files = unzipSync(packed);
    expect(files['images/e1/0.jpg']).toEqual(jpeg);
    expect(strFromU8(files['backup.json']!)).toContain('"schemaVersion":2');
  });

  it('zip 里缺了引用的图就失败，不把半份数据当成成功', () => {
    const packed = zipSync({ 'backup.json': new TextEncoder().encode(json) });
    const parsed = readBackupZip(packed);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe('备份里的插图不完整或无法读取');
  });

  it('旧的 v1 JSON 打进 zip 也能恢复成 0 张图', () => {
    const packed = packBackupZip(v1, {});
    const parsed = readBackupZip(packed);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.entries[0]?.images).toEqual([]);
  });
});
