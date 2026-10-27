import { BACKUP_SCHEMA_VERSION, builtinCategories } from '@guanyue/shared';

jest.mock('expo-file-system', () => {
  const store = new Map<string, Uint8Array>();
  class Directory {
    uri: string;
    constructor(base: { uri: string } | string, ...parts: string[]) {
      const root = typeof base === 'string' ? base : base.uri;
      this.uri = [root.replace(/\/$/, ''), ...parts].filter((part) => part.length > 0).join('/');
    }
    get exists() {
      return true;
    }
    create() {}
  }
  class File {
    uri: string;
    constructor(dirOrUri: Directory | string, name?: string) {
      if (name && typeof dirOrUri !== 'string') {
        const base = dirOrUri.uri.endsWith('/') ? dirOrUri.uri : `${dirOrUri.uri}/`;
        this.uri = `${base}${name}`;
      } else {
        this.uri = String(dirOrUri);
      }
    }
    get exists() {
      return store.has(this.uri);
    }
    delete() {
      store.delete(this.uri);
    }
    create() {
      if (!store.has(this.uri)) store.set(this.uri, new Uint8Array());
    }
    write(bytes: Uint8Array) {
      store.set(this.uri, Uint8Array.from(bytes));
    }
    bytes() {
      return store.get(this.uri) ?? new Uint8Array();
    }
    async copy(dest: File) {
      const data = store.get(this.uri);
      if (!data) throw new Error('missing');
      store.set(dest.uri, Uint8Array.from(data));
    }
  }
  return {
    File,
    Directory,
    Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } },
  };
});

import { countEntries, countWorks, insertEntry, insertWork, readLibrary, replaceLibrary } from '@/db/repository';
import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { clearIncoming, promoteIncoming, readEntryImageFiles, readImageBytes, removeImages, stageIncoming, writeImageBytes } from '@/images/files';
import { minimalJpeg } from '@/images/pixels';

import { entriesForExport } from './sizes';
import { interpretBackup, packBackupZip } from './zip';

const work = { id: 'w1', title: '葬送的芙莉莲', type: 'MANGA' as const, createdAt: 10, updatedAt: 10 };

describe('备份导出后清空再恢复', () => {
  it('zip（schemaVersion 2，含插图）清空数据库和图片后能按路径恢复', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '有图的一句',
      recordedAt: 20,
      updatedAt: 21,
      images: ['images/e1/0.jpg', 'images/e1/1.jpg'],
    });
    await insertEntry(db, {
      id: 'e2',
      workId: 'w1',
      note: '',
      recordedAt: 30,
      updatedAt: 30,
      images: ['images/e2/0.jpg'],
    });
    const jpeg0 = minimalJpeg(32, 16);
    const jpeg1 = minimalJpeg(8, 8);
    const jpeg2 = minimalJpeg(16, 24);
    await writeImageBytes('images/e1/0.jpg', jpeg0);
    await writeImageBytes('images/e1/1.jpg', jpeg1);
    await writeImageBytes('images/e2/0.jpg', jpeg2);

    const library = await readLibrary(db);
    const images = await readEntryImageFiles(library.entries);
    expect(images).not.toBeNull();
    const zip = packBackupZip(
      JSON.stringify({
        app: 'guanyue',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        categories: builtinCategories(),
        exportedAt: 40,
        works: library.works,
        entries: library.entries,
      }),
      images!,
    );

    await removeImages(library.entries.flatMap((entry) => entry.images));
    await replaceLibrary(db, [], []);
    expect(await countWorks(db)).toBe(0);
    expect(await countEntries(db)).toBe(0);
    expect(await readImageBytes('images/e1/0.jpg')).toBeNull();

    const parsed = interpretBackup(zip);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    const paths = Object.keys(parsed.files);
    await stageIncoming(parsed.files);
    await replaceLibrary(db, parsed.backup.works, parsed.backup.entries);
    await promoteIncoming(paths);
    await clearIncoming(paths);

    const restored = await readLibrary(db);
    expect(restored.works).toEqual(library.works);
    expect(restored.entries.map((entry) => ({ id: entry.id, note: entry.note, images: entry.images, recordedAt: entry.recordedAt }))).toEqual(
      library.entries.map((entry) => ({ id: entry.id, note: entry.note, images: entry.images, recordedAt: entry.recordedAt })),
    );
    expect(await readImageBytes('images/e1/0.jpg')).toEqual(jpeg0);
    expect(await readImageBytes('images/e1/1.jpg')).toEqual(jpeg1);
    expect(await readImageBytes('images/e2/0.jpg')).toEqual(jpeg2);
    sqlite.close();
  });

  it('IMG-A04 导出的 imageSizes 来自文件头，往返后仍是这些像素', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    await insertWork(db, work);
    await insertEntry(db, {
      id: 'e1',
      workId: 'w1',
      note: '有图',
      recordedAt: 20,
      updatedAt: 21,
      images: ['images/e1/0.jpg'],
    });
    const jpeg = minimalJpeg(32, 16);
    await writeImageBytes('images/e1/0.jpg', jpeg);
    const stored = sqlite.prepare('SELECT width, height FROM entry_images').get() as { width: number | null; height: number | null };
    expect(stored).toEqual({ width: null, height: null });
    const library = await readLibrary(db);
    const files = await readEntryImageFiles(library.entries);
    expect(files).not.toBeNull();
    const entries = entriesForExport(library.entries, files!);
    expect(entries[0]?.imageSizes).toEqual([{ width: 32, height: 16 }]);
    const zip = packBackupZip(
      JSON.stringify({
        app: 'guanyue',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        categories: builtinCategories(),
        exportedAt: 40,
        works: library.works,
        entries,
      }),
      files!,
    );
    await removeImages(['images/e1/0.jpg']);
    await replaceLibrary(db, [], []);
    const parsed = interpretBackup(zip);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.entries[0]?.imageSizes).toEqual([{ width: 32, height: 16 }]);
    const paths = Object.keys(parsed.files);
    await stageIncoming(parsed.files);
    await replaceLibrary(db, parsed.backup.works, parsed.backup.entries);
    await promoteIncoming(paths);
    await clearIncoming(paths);
    const restored = sqlite.prepare('SELECT width, height FROM entry_images').get() as { width: number; height: number };
    expect(restored).toEqual({ width: 32, height: 16 });
    expect(await readImageBytes('images/e1/0.jpg')).toEqual(jpeg);
    sqlite.close();
  });

  it('游戏记录写库、导出、导入、恢复后类型和正文都还在', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const game = { id: 'g1', title: '原神', type: 'GAME' as const, createdAt: 11, updatedAt: 11 };
    await insertWork(db, game);
    await insertEntry(db, {
      id: 'e9',
      workId: 'g1',
      note: '打到第二章',
      recordedAt: 22,
      updatedAt: 23,
      images: ['images/e9/0.jpg'],
    });
    const jpeg = minimalJpeg(24, 24);
    await writeImageBytes('images/e9/0.jpg', jpeg);
    const library = await readLibrary(db);
    const images = await readEntryImageFiles(library.entries);
    expect(images).not.toBeNull();
    const zip = packBackupZip(
      JSON.stringify({
        app: 'guanyue',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        categories: builtinCategories(),
        exportedAt: 40,
        works: library.works,
        entries: library.entries,
      }),
      images!,
    );
    await removeImages(['images/e9/0.jpg']);
    await replaceLibrary(db, [], []);
    expect(await countWorks(db)).toBe(0);
    const parsed = interpretBackup(zip);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.works[0]?.type).toBe('GAME');
    const paths = Object.keys(parsed.files);
    await stageIncoming(parsed.files);
    await replaceLibrary(db, parsed.backup.works, parsed.backup.entries);
    await promoteIncoming(paths);
    await clearIncoming(paths);
    const restored = await readLibrary(db);
    expect(restored.works).toEqual([game]);
    expect(restored.entries[0]?.note).toBe('打到第二章');
    expect(restored.entries[0]?.images).toEqual(['images/e9/0.jpg']);
    expect(await readImageBytes('images/e9/0.jpg')).toEqual(jpeg);
    sqlite.close();
  });

  it('旧版 v0.3 的 .json 备份能恢复，记录没有插图', async () => {
    const { sqlite, db } = openMemoryDatabase();
    await initDatabase(db);
    const raw = JSON.stringify({
      app: 'guanyue',
      schemaVersion: 1,
      exportedAt: 50,
      works: [work],
      entries: [{ id: 'e1', workId: 'w1', note: 'vc5 留下的正文', recordedAt: 20, updatedAt: 20 }],
    });
    const parsed = interpretBackup(new TextEncoder().encode(raw));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.files).toEqual({});
    await replaceLibrary(db, parsed.backup.works, parsed.backup.entries);
    const restored = await readLibrary(db);
    expect(await countWorks(db)).toBe(1);
    expect(restored.entries).toHaveLength(1);
    expect(restored.entries[0]?.note).toBe('vc5 留下的正文');
    expect(restored.entries[0]?.recordedAt).toBe(20);
    expect(restored.entries[0]?.images).toEqual([]);
    sqlite.close();
  });
});
