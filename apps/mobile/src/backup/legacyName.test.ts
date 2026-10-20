import { exportFileName } from '@guanyue/shared';

import { interpretBackup } from './zip';

const instant = Date.UTC(2026, 9, 4, 13, 8, 0);

function oldBackup(): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({
    app: 'guanyue',
    schemaVersion: 1,
    exportedAt: instant,
    works: [{ id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 10, updatedAt: 10 }],
    entries: [{ id: 'e1', workId: 'w1', note: '旧备份', recordedAt: 20, updatedAt: 20 }],
  }));
}

describe('旧文件名备份', () => {
  it('观阅-*.json 的内容仍能导入，新导出文件名是回首-', () => {
    const legacyName = '观阅-2026-10-04-210800.json';
    const parsed = interpretBackup(oldBackup());
    expect(legacyName.startsWith('观阅-')).toBe(true);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.works[0]?.title).toBe('葬送的芙莉莲');
    expect(exportFileName(instant, 'Asia/Shanghai')).toBe('回首-2026-10-04-210800.zip');
    expect(exportFileName(instant, 'Asia/Shanghai').replace(/\.zip$/i, '.json')).toBe('回首-2026-10-04-210800.json');
  });
});
