import { isEntryEdited } from '@guanyue/shared';

import { initDatabase } from './migrate';
import { openMemoryDatabase } from './memory-sqlite';
import { countEntries, deleteWork, getEntry, insertEntry, insertWork, updateEntryNote } from './repository';

const work = {
  id: 'w1',
  title: '葬送的芙莉莲',
  type: 'MANGA' as const,
  createdAt: 10,
  updatedAt: 10,
};

describe('作品和记录', () => {
  it('编辑正文只推进 updatedAt，已编辑由它决定', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '第一句',
      recordedAt: 20,
      updatedAt: 20,
    });

    const created = await getEntry(db, 'e1');
    expect(created && isEntryEdited(created)).toBe(false);

    await updateEntryNote(db, 'e1', '', 35);
    const edited = await getEntry(db, 'e1');
    expect(edited?.note).toBe('');
    expect(edited?.recordedAt).toBe(20);
    expect(edited?.updatedAt).toBe(35);
    expect(edited && isEntryEdited(edited)).toBe(true);
    sqlite.close();
  });

  it('删除作品时在同一事务里删掉它的记录', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '', recordedAt: 20, updatedAt: 20 });
    await deleteWork(db, 'w1');
    expect(await countEntries(db)).toBe(0);
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM works').get()).toEqual({ count: 0 });
    sqlite.close();
  });

  it('没有对应作品的记录插不进去', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await expect(
      insertEntry(db, { id: 'e1', workId: 'missing', note: '', recordedAt: 1, updatedAt: 1 }),
    ).rejects.toThrow();
    sqlite.close();
  });
});
