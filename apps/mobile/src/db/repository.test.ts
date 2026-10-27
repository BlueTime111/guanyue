jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: { document: {} } }));

import { TIMELINE_FETCH_SIZE, isEntryEdited, pageFromFetch } from '@guanyue/shared';

import { backfillImageSizes } from '@/images/backfill';
import { minimalJpeg } from '@/images/pixels';

import { initDatabase } from './migrate';
import { openMemoryDatabase } from './memory-sqlite';
import { bumpImageCacheRevision, countEntries, countWorksByCategory, deleteEmptyCategory, deleteEntry, deleteWork, getEntry, getMeta, getWork, insertCategory, insertEntry, insertWork, insertWorkOnce, listCategories, listWorkSummaries, moveWorksAndDeleteCategory, queryTimeline, readImageCacheRevision, readLibrary, replaceLibrary, saveEntryEdit, setCategoryHidden, setMeta, updateCategory, updateEntryNote, updateWork } from './repository';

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

  it('时间线按游标取 51 条，第 51 条只用来判断还有更多', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    for (let index = 0; index < 51; index += 1) {
      await insertEntry(db, { id: `e${String(index).padStart(2, '0')}`, workId: 'w1', note: '', recordedAt: 1000 - index, updatedAt: 1000 - index });
    }
    const fetched = await queryTimeline(db, { type: null, cursor: null, limit: TIMELINE_FETCH_SIZE });
    const page = pageFromFetch(fetched);
    expect(fetched).toHaveLength(51);
    expect(page.items).toHaveLength(50);
    expect(page.hasMore).toBe(true);
    const next = await queryTimeline(db, { type: null, cursor: page.nextCursor, limit: TIMELINE_FETCH_SIZE });
    expect(next).toHaveLength(1);
    expect(next[0]?.id).toBe('e50');
    sqlite.close();
  });

  it('正文没变就保存，不改 updatedAt，也不算已编辑', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '第一句', recordedAt: 20, updatedAt: 20 });
    await updateEntryNote(db, 'e1', '第一句', 99);
    const row = await getEntry(db, 'e1');
    expect(row?.updatedAt).toBe(20);
    expect(row && isEntryEdited(row)).toBe(false);
    sqlite.close();
  });

  it('备份带来的首尾空白不算修改，原文保持原样', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '  海  ', recordedAt: 20, updatedAt: 20 });
    await updateEntryNote(db, 'e1', '海', 99);
    const row = await getEntry(db, 'e1');
    expect(row?.note).toBe('  海  ');
    expect(row?.updatedAt).toBe(20);
    sqlite.close();
  });

  it('只改大小写或中间空白也写入', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: 'abc', recordedAt: 20, updatedAt: 20 });
    await updateEntryNote(db, 'e1', 'ABC', 99);
    expect((await getEntry(db, 'e1'))?.note).toBe('ABC');
    await updateEntryNote(db, 'e1', 'a b', 100);
    await updateEntryNote(db, 'e1', 'a  b', 101);
    const spaced = await getEntry(db, 'e1');
    expect(spaced?.note).toBe('a  b');
    expect(spaced?.updatedAt).toBe(101);
    sqlite.close();
  });

  it('名称和类型都没变就保存，不改 updatedAt', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await updateWork(db, 'w1', work.title, work.type, 99);
    expect((await getWork(db, 'w1'))?.updatedAt).toBe(10);
    sqlite.close();
  });

  it('备份带来的首尾空格不算改名，原名保持原样', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, { ...work, title: '  海贼王  ' });
    await updateWork(db, 'w1', '海贼王', 'MANGA', 99);
    const row = await getWork(db, 'w1');
    expect(row?.title).toBe('  海贼王  ');
    expect(row?.updatedAt).toBe(10);
    sqlite.close();
  });

  it('原名中间的换行不等于空格，会写入整理后的名称', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, { ...work, title: 'a\nb' });
    await updateWork(db, 'w1', 'a b', 'MANGA', 99);
    const row = await getWork(db, 'w1');
    expect(row?.title).toBe('a b');
    expect(row?.updatedAt).toBe(99);
    sqlite.close();
  });

  it('作品名只改中间空格也写入', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, { ...work, title: 'a b' });
    await updateWork(db, 'w1', 'a  b', 'MANGA', 99);
    const row = await getWork(db, 'w1');
    expect(row?.title).toBe('a  b');
    expect(row?.updatedAt).toBe(99);
    sqlite.close();
  });

  it('作品名只改大小写也写入，updatedAt 会变', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, { ...work, title: 'abc' });
    await updateWork(db, 'w1', 'ABC', 'MANGA', 99);
    const row = await getWork(db, 'w1');
    expect(row?.title).toBe('ABC');
    expect(row?.updatedAt).toBe(99);
    sqlite.close();
  });

  it('同一个作品 id 已经写入时，再保存按成功处理', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await expect(insertWorkOnce(db, { ...work, title: '第二次', updatedAt: 99 })).resolves.toBeUndefined();
    expect((await getWork(db, 'w1'))?.title).toBe('葬送的芙莉莲');
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM works').get()).toEqual({ count: 1 });
    sqlite.close();
  });

  it('导出读取在事务里，而且不带 app_meta 里的草稿', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await setMeta(db, 'draft:work:new', '{"title":"未保存"}', 1, false);
    let transactions = 0;
    const original = db.withTransactionAsync.bind(db);
    db.withTransactionAsync = async (task) => {
      transactions += 1;
      return original(task);
    };
    const library = await readLibrary(db);
    expect(transactions).toBeGreaterThan(0);
    expect(JSON.stringify(library)).not.toContain('未保存');
    await replaceLibrary(db, [], []);
    expect(await getMeta(db, 'draft:work:new')).toContain('未保存');
    sqlite.close();
  });

  it('落款和作品写在同一个事务里，失败一起回滚', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    let transactions = 0;
    const originalTransaction = db.withTransactionAsync.bind(db);
    db.withTransactionAsync = async (task) => {
      transactions += 1;
      return originalTransaction(task);
    };
    await replaceLibrary(db, [], [], [{ key: 'shareSlogan', value: '春风', updatedAt: 5 }]);
    expect(transactions).toBe(1);
    expect(await getMeta(db, 'shareSlogan')).toBe('春风');
    expect(await getWork(db, 'w1')).toBeNull();

    await insertWork(db, work);
    const originalRun = db.runAsync.bind(db) as (sql: string, params?: unknown[]) => Promise<unknown>;
    const writable = db as unknown as { runAsync: (sql: string, params?: unknown[]) => Promise<unknown> };
    writable.runAsync = async (sql, params) => {
      if (sql.startsWith('INSERT INTO app_meta')) throw new Error('meta failed');
      return originalRun(sql, params ?? []);
    };
    await expect(replaceLibrary(db, [], [], [{ key: 'shareSlogan', value: '夜航', updatedAt: 6 }])).rejects.toThrow('meta failed');
    expect(await getWork(db, 'w1')).toBeTruthy();
    expect(await getMeta(db, 'shareSlogan')).toBe('春风');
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

  it('删除记录或作品时，同一事务清掉插图行并交出路径', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '', recordedAt: 20, updatedAt: 20, images: ['images/e1/0.jpg'] });
    await insertEntry(db, { id: 'e2', workId: 'w1', note: '有两张', recordedAt: 21, updatedAt: 21, images: ['images/e2/0.jpg', 'images/e2/1.jpg'] });
    expect((await deleteEntry(db, 'e1'))).toEqual(['images/e1/0.jpg']);
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM entry_images').get()).toEqual({ count: 2 });
    expect(await deleteWork(db, 'w1')).toEqual(['images/e2/0.jpg', 'images/e2/1.jpg']);
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM entries').get()).toEqual({ count: 0 });
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM entry_images').get()).toEqual({ count: 0 });
    sqlite.close();
  });

  it('只改插图顺序也更新 updatedAt；图和正文都没变则不写', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '一句', recordedAt: 20, updatedAt: 20, images: ['images/e1/0.jpg', 'images/e1/1.jpg'] });
    await saveEntryEdit(db, 'e1', '一句', ['images/e1/0.jpg', 'images/e1/1.jpg'], 99);
    expect((await getEntry(db, 'e1'))?.updatedAt).toBe(20);
    await saveEntryEdit(db, 'e1', '一句', ['images/e1/1.jpg', 'images/e1/0.jpg'], 40);
    const edited = await getEntry(db, 'e1');
    expect(edited?.updatedAt).toBe(40);
    expect(edited?.images).toEqual(['images/e1/1.jpg', 'images/e1/0.jpg']);
    expect(edited?.recordedAt).toBe(20);
    sqlite.close();
  });

  it('IMG-A03 编辑旧记录后未知尺寸仍是 NULL，之后还能被 backfill 补上', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '旧',
      recordedAt: 20,
      updatedAt: 20,
      images: ['images/e1/known.jpg', 'images/e1/old.jpg'],
      imageSizes: [{ width: 640, height: 480 }],
    });
    const shown = await getEntry(db, 'e1');
    expect(shown?.imageSizes).toEqual([
      { width: 640, height: 480 },
      { width: 16, height: 9 },
    ]);
    await saveEntryEdit(db, 'e1', '改过', ['images/e1/known.jpg', 'images/e1/old.jpg'], 50, shown?.imageSizes);
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all()).toEqual([
      { path: 'images/e1/known.jpg', width: 640, height: 480 },
      { path: 'images/e1/old.jpg', width: null, height: null },
    ]);
    await backfillImageSizes(db, async (path) => (path.endsWith('old.jpg') ? minimalJpeg(900, 1600) : null));
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all()).toEqual([
      { path: 'images/e1/known.jpg', width: 640, height: 480 },
      { path: 'images/e1/old.jpg', width: 900, height: 1600 },
    ]);
    sqlite.close();
  });

  it('新建记录时显示用的 16×9 写成 NULL，真实宽高和真正的 16:9 照写', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '新',
      recordedAt: 20,
      updatedAt: 20,
      images: ['images/e1/real.jpg', 'images/e1/unknown.jpg', 'images/e1/wide.jpg'],
      imageSizes: [
        { width: 800, height: 600 },
        { width: 16, height: 9 },
        { width: 1600, height: 900 },
      ],
    });
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all()).toEqual([
      { path: 'images/e1/real.jpg', width: 800, height: 600 },
      { path: 'images/e1/unknown.jpg', width: null, height: null },
      { path: 'images/e1/wide.jpg', width: 1600, height: 900 },
    ]);
    expect((await getEntry(db, 'e1'))?.imageSizes).toEqual([
      { width: 800, height: 600 },
      { width: 16, height: 9 },
      { width: 1600, height: 900 },
    ]);
    sqlite.close();
  });

  it('IMG-A03 显示用的 16×9 不覆盖库里的真实宽高，原来是 NULL 也仍然写 NULL', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '旧',
      recordedAt: 20,
      updatedAt: 20,
      images: ['images/e1/real.jpg', 'images/e1/unknown.jpg'],
      imageSizes: [{ width: 800, height: 600 }],
    });
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all()).toEqual([
      { path: 'images/e1/real.jpg', width: 800, height: 600 },
      { path: 'images/e1/unknown.jpg', width: null, height: null },
    ]);
    await saveEntryEdit(
      db,
      'e1',
      '改过',
      ['images/e1/real.jpg', 'images/e1/unknown.jpg'],
      50,
      [
        { width: 16, height: 9 },
        { width: 16, height: 9 },
      ],
    );
    expect(sqlite.prepare('SELECT path, width, height FROM entry_images ORDER BY position').all()).toEqual([
      { path: 'images/e1/real.jpg', width: 800, height: 600 },
      { path: 'images/e1/unknown.jpg', width: null, height: null },
    ]);
    sqlite.close();
  });

  it('整库替换会写回插图路径', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await replaceLibrary(
      db,
      [work],
      [{ id: 'e1', workId: 'w1', note: '', recordedAt: 20, updatedAt: 20, images: ['images/e1/0.jpg'] }],
    );
    expect((await getEntry(db, 'e1'))?.images).toEqual(['images/e1/0.jpg']);
    sqlite.close();
  });

  it('COVER-01 封面只取最近一条记录的第一张图，这一条没图就不往前找', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertWork(db, { ...work, id: 'w2', title: '更早有图' });
    await insertWork(db, { ...work, id: 'w3', title: '没有记录' });
    await insertEntry(db, {
      id: 'old',
      workId: 'w1',
      note: '旧',
      recordedAt: 10,
      updatedAt: 10,
      images: ['images/old/first.jpg', 'images/old/second.jpg'],
    });
    await insertEntry(db, {
      id: 'new',
      workId: 'w1',
      note: '新',
      recordedAt: 30,
      updatedAt: 30,
      images: ['images/new/second.jpg', 'images/new/first.jpg'],
    });
    await insertEntry(db, {
      id: 'earlier-pic',
      workId: 'w2',
      note: '有图',
      recordedAt: 10,
      updatedAt: 10,
      images: ['images/w2/old.jpg'],
    });
    await insertEntry(db, {
      id: 'latest-empty',
      workId: 'w2',
      note: '没图',
      recordedAt: 40,
      updatedAt: 40,
    });

    const listed = await listWorkSummaries(db);
    const byId = new Map(listed.map((item) => [item.id, item]));
    expect(byId.get('w1')?.latestCoverPath).toBe('images/new/second.jpg');
    expect(byId.get('w1')?.latestCoverRevision).toBe(30);
    expect(byId.get('w2')?.latestCoverPath).toBeNull();
    expect(byId.get('w2')?.latestNote).toBe('没图');
    expect(byId.get('w3')?.latestCoverPath).toBeNull();
    expect(byId.get('w3')?.latestCoverRevision).toBeNull();
    sqlite.close();
  });

  it('COVER-03 删记录、换图、调顺序、整库恢复之后封面跟着变', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '先',
      recordedAt: 10,
      updatedAt: 10,
      images: ['images/e1/old.jpg'],
    });
    await insertEntry(db, {
      id: 'e2',
      workId: 'w1',
      note: '后',
      recordedAt: 20,
      updatedAt: 20,
      images: ['images/e2/a.jpg', 'images/e2/b.jpg'],
    });
    expect((await listWorkSummaries(db))[0]?.latestCoverPath).toBe('images/e2/a.jpg');

    await saveEntryEdit(db, 'e2', '后', ['images/e2/b.jpg', 'images/e2/a.jpg'], 21);
    expect((await listWorkSummaries(db))[0]?.latestCoverPath).toBe('images/e2/b.jpg');
    expect((await listWorkSummaries(db))[0]?.latestCoverRevision).toBe(21);

    await saveEntryEdit(db, 'e2', '后', ['images/e2/fresh.jpg'], 22);
    expect((await listWorkSummaries(db))[0]?.latestCoverPath).toBe('images/e2/fresh.jpg');

    await deleteEntry(db, 'e2');
    expect((await listWorkSummaries(db))[0]?.latestCoverPath).toBe('images/e1/old.jpg');

    await replaceLibrary(
      db,
      [work],
      [{ id: 'e9', workId: 'w1', note: '恢复', recordedAt: 50, updatedAt: 90, images: ['images/restored/cover.jpg'] }],
    );
    const restored = (await listWorkSummaries(db))[0];
    expect(restored?.latestCoverPath).toBe('images/restored/cover.jpg');
    expect(restored?.latestCoverRevision).toBe(90);
    expect(restored?.latestCoverPath).not.toBe('images/e1/old.jpg');
    expect(restored?.imageCacheRevision).toBe(0);
    sqlite.close();
  });

  it('COVER-03 恢复覆盖同一路径后，缓存修订号加一，列表能读到', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, { id: 'e1', workId: 'w1', note: '图', recordedAt: 20, updatedAt: 20, images: ['images/e1/a.jpg'] });
    expect(await readImageCacheRevision(db)).toBe(0);
    expect((await listWorkSummaries(db))[0]?.imageCacheRevision).toBe(0);
    expect(await bumpImageCacheRevision(db, 30)).toBe(1);
    expect(await bumpImageCacheRevision(db, 31)).toBe(2);
    expect(await readImageCacheRevision(db)).toBe(2);
    expect((await listWorkSummaries(db))[0]?.imageCacheRevision).toBe(2);
    expect((await listWorkSummaries(db))[0]?.latestCoverPath).toBe('images/e1/a.jpg');
    sqlite.close();
  });
});

describe('分类', () => {
  const board = { id: 'board', name: '桌游', color: 'ginger', icon: 'dice', builtin: false, hidden: false, createdAt: 5 };

  it('升级后有四个内置分类，作品可以引用自定义分类', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const categories = await listCategories(db);
    expect(categories.map((category) => category.id).sort()).toEqual(['GAME', 'MANGA', 'MOVIE', 'SERIES']);
    await insertCategory(db, board);
    await insertWork(db, { id: 'w2', title: '卡坦岛', type: 'board', createdAt: 6, updatedAt: 6 });
    expect((await countWorksByCategory(db)).get('board')).toBe(1);
    sqlite.close();
  });

  it('有作品时不能直接删，挪走并删除在同一个事务里，失败则什么都不改', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertCategory(db, board);
    await insertCategory(db, { ...board, id: 'pod', name: '播客', icon: 'mic', color: 'teal', createdAt: 6 });
    await insertWork(db, { id: 'w2', title: '卡坦岛', type: 'board', createdAt: 7, updatedAt: 7 });
    expect(await deleteEmptyCategory(db, 'board', 8)).toBe('blocked');
    expect(await getWork(db, 'w2')).toMatchObject({ type: 'board', updatedAt: 7 });

    await setCategoryHidden(db, 'SERIES', true, 9);
    expect(await moveWorksAndDeleteCategory(db, 'board', 'SERIES', 9)).toBe('rejected');
    expect((await listCategories(db)).some((category) => category.id === 'board')).toBe(true);
    expect(await getWork(db, 'w2')).toMatchObject({ type: 'board' });

    expect(await moveWorksAndDeleteCategory(db, 'board', 'pod', 10)).toBe('moved');
    expect(await getWork(db, 'w2')).toMatchObject({ type: 'pod', updatedAt: 10 });
    expect((await listCategories(db)).some((category) => category.id === 'board')).toBe(false);
    expect((await getEntry(db, 'missing'))).toBeNull();
    sqlite.close();
  });

  it('名称超宽、颜色或图标不在名单里时不能写入', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await expect(insertCategory(db, { ...board, name: '一二三四五六七' })).rejects.toThrow('category-rejected');
    await expect(insertCategory(db, { ...board, name: ' 桌游 ' })).rejects.toThrow('category-rejected');
    await expect(insertCategory(db, { ...board, color: 'manga' })).rejects.toThrow('category-rejected');
    await expect(insertCategory(db, { ...board, icon: 'film' })).rejects.toThrow('category-rejected');
    await insertCategory(db, { ...board, name: '一二三四五六' });
    await expect(updateCategory(db, 'board', '一二三四五六七', 'ginger', 'dice')).rejects.toThrow('category-rejected');
    await expect(updateCategory(db, 'board', '桌游', 'nope', 'dice')).rejects.toThrow('category-rejected');
    await expect(updateCategory(db, 'board', '桌游', 'ginger', 'film')).rejects.toThrow('category-rejected');
    expect((await listCategories(db)).find((category) => category.id === 'board')?.name).toBe('一二三四五六');
    sqlite.close();
  });

  it('只剩一个可选分类时不能隐藏，也不能删掉最后一个自定义分类', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await setCategoryHidden(db, 'MOVIE', true, 1);
    await setCategoryHidden(db, 'SERIES', true, 1);
    expect(await setCategoryHidden(db, 'SERIES', true, 1)).toBe(true);
    await setCategoryHidden(db, 'GAME', true, 1);
    expect(await setCategoryHidden(db, 'MANGA', true, 1)).toBe(false);
    await insertCategory(db, board);
    expect(await setCategoryHidden(db, 'MANGA', true, 2)).toBe(true);
    expect(await deleteEmptyCategory(db, 'board', 3)).toBe('last');
    expect((await listCategories(db)).some((category) => category.id === 'board')).toBe(true);
    sqlite.close();
  });

  it('恢复备份可以留下超过 12 个自定义分类，并一起回滚', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const extra = Array.from({ length: 13 }, (_, index) => ({
      id: `c${index}`,
      name: `类${index}`,
      color: 'brick',
      icon: 'bookmark',
      builtin: false,
      hidden: false,
      createdAt: index + 1,
    }));
    const builtins = (await listCategories(db)).map((category) => ({ ...category, hidden: category.id === 'SERIES' }));
    await replaceLibrary(db, [], [], [], [...builtins, ...extra]);
    expect((await listCategories(db)).filter((category) => !category.builtin)).toHaveLength(13);
    expect((await listCategories(db)).find((category) => category.id === 'SERIES')?.hidden).toBe(true);
    sqlite.close();
  });
});
