import { isWorkType, WORK_TYPES, WORK_TYPE_LABEL } from '@guanyue/shared';

import { interpretBackup } from './zip';

/** vc15 及更早遇到 GAME 会整份拒绝。这一版起接受，顺序在剧集之后。 */
it('含一部游戏的备份可以导入', () => {
  expect(WORK_TYPES).toEqual(['MANGA', 'MOVIE', 'SERIES', 'GAME']);
  expect(WORK_TYPE_LABEL.GAME).toBe('游戏');
  expect(isWorkType('GAME')).toBe(true);
  expect(isWorkType('show')).toBe(false);
  const raw = JSON.stringify({
    app: 'guanyue',
    schemaVersion: 2,
    exportedAt: 30,
    works: [{ id: 'w-game', title: '原神', type: 'GAME', createdAt: 10, updatedAt: 10 }],
    entries: [{ id: 'e-game', workId: 'w-game', note: '打了一局', recordedAt: 20, updatedAt: 20, images: [] }],
  });
  const parsed = interpretBackup(new TextEncoder().encode(raw));
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(parsed.backup.works[0]).toMatchObject({ type: 'GAME', title: '原神' });
    expect(parsed.backup.entries[0]?.note).toBe('打了一局');
  }
});
