/* eslint-disable @typescript-eslint/no-require-imports */
import { BACKUP_SCHEMA_VERSION, builtinCategories, parseBackup } from '@guanyue/shared';

const mockBytes = new Map<string, Uint8Array>();
const mockNodes = new Map<string, 'dir' | 'file'>();
let mockCopyCount = 0;
let mockFailCopyAt = 0;

function mockJoin(base: { uri?: string } | string, parts: string[]): string {
  const root = typeof base === 'string' ? base : (base.uri ?? '');
  return [root.replace(/\/$/, ''), ...parts].filter((part) => part.length > 0).join('/');
}

function mockMarkDir(uri: string) {
  mockNodes.set(uri, 'dir');
  const cut = uri.lastIndexOf('/');
  if (cut <= 'file://'.length) return;
  const parent = uri.slice(0, cut);
  if (parent && mockNodes.get(parent) !== 'dir') mockMarkDir(parent);
}

jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(base: { uri?: string } | string, ...parts: string[]) {
      this.uri = mockJoin(base, parts);
    }
    get exists() {
      return mockNodes.get(this.uri) === 'dir';
    }
    create() {
      mockMarkDir(this.uri);
    }
    list() {
      const prefix = `${this.uri}/`;
      const children: (Directory | File)[] = [];
      for (const [uri, kind] of mockNodes) {
        if (!uri.startsWith(prefix)) continue;
        const rest = uri.slice(prefix.length);
        if (rest.length === 0 || rest.includes('/')) continue;
        children.push(kind === 'dir' ? new Directory(uri) : new File(uri));
      }
      return children;
    }
    delete() {
      const prefix = `${this.uri}/`;
      for (const uri of [...mockNodes.keys()]) {
        if (uri === this.uri || uri.startsWith(prefix)) {
          mockNodes.delete(uri);
          mockBytes.delete(uri);
        }
      }
    }
  }
  class File {
    uri: string;
    constructor(base: { uri?: string } | string, ...parts: string[]) {
      this.uri = mockJoin(base, parts);
    }
    get exists() {
      return mockNodes.get(this.uri) === 'file';
    }
    delete() {
      mockNodes.delete(this.uri);
      mockBytes.delete(this.uri);
    }
    create() {
      if (!mockNodes.has(this.uri)) {
        mockNodes.set(this.uri, 'file');
        mockBytes.set(this.uri, new Uint8Array());
      }
      mockMarkDir(this.uri.slice(0, this.uri.lastIndexOf('/')));
    }
    write(bytes: Uint8Array) {
      mockNodes.set(this.uri, 'file');
      mockBytes.set(this.uri, Uint8Array.from(bytes));
      mockMarkDir(this.uri.slice(0, this.uri.lastIndexOf('/')));
    }
    bytes() {
      return mockBytes.get(this.uri) ?? new Uint8Array();
    }
    async copy(dest: File) {
      mockCopyCount += 1;
      if (mockFailCopyAt > 0 && mockCopyCount === mockFailCopyAt) throw new Error('disk');
      const data = mockBytes.get(this.uri);
      if (!data) throw new Error('missing');
      mockBytes.set(dest.uri, Uint8Array.from(data));
      mockNodes.set(dest.uri, 'file');
      mockMarkDir(dest.uri.slice(0, dest.uri.lastIndexOf('/')));
    }
  }
  return {
    Directory,
    File,
    Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } },
  };
});

import { getEntry, insertEntry, insertWork, listAllImagePaths, queryTimeline } from '@/db/repository';
import { initDatabase } from '@/db/migrate';
import { openMemoryDatabase } from '@/db/memory-sqlite';
import { commitEntryImages, planSavedImages } from '@/images/commit';
import { imageDisplayUri, readEntryImageFiles, readImageBytes, sweepStartupImages, writeImageBytes } from '@/images/files';
import { minimalJpeg } from '@/images/pixels';

const OLD = 'images/e1/0.jpg';
const NEXT_TMP = 'images/tmp/picked.jpg';
const work = { id: 'w1', title: '无职转生', type: 'MANGA' as const, createdAt: 10, updatedAt: 10 };

async function seed() {
  const { sqlite, db } = openMemoryDatabase();
  await initDatabase(db);
  await insertWork(db, work);
  await insertEntry(db, { id: 'e1', workId: 'w1', note: '快来', recordedAt: 20, updatedAt: 20, images: [OLD] });
  const oldJpeg = minimalJpeg(32, 18);
  const nextJpeg = minimalJpeg(48, 27);
  await writeImageBytes(OLD, oldJpeg);
  await writeImageBytes(NEXT_TMP, nextJpeg);
  return { sqlite, db, oldJpeg, nextJpeg };
}

async function replace(db: Awaited<ReturnType<typeof seed>>['db']) {
  await commitEntryImages({
    db,
    entryId: 'e1',
    workId: 'w1',
    note: '快来',
    previous: [OLD],
    draft: [NEXT_TMP],
    updatedAt: 99,
    recordedAt: 20,
    exists: true,
    noteChanged: false,
    imagesChanged: true,
  });
}

describe('保存后的扩展名', () => {
  it('透明 PNG 落盘仍是 png，JPEG 仍是 jpg', () => {
    expect(planSavedImages('e1', [], ['images/tmp/sticker.png'])[0]).toMatch(/^images\/e1\/[0-9a-f-]{36}\.png$/);
    expect(planSavedImages('e1', [], ['images/tmp/shot.jpg'])[0]).toMatch(/^images\/e1\/[0-9a-f-]{36}\.jpg$/);
  });
});

describe('换图后仍能看到新图', () => {
  beforeEach(() => {
    mockBytes.clear();
    mockNodes.clear();
    mockCopyCount = 0;
    mockFailCopyAt = 0;
  });

  it('IMG-R01 换图保存后，详情、时间线、分享预览和备份都是新图', async () => {
    const { sqlite, db, nextJpeg } = await seed();
    await replace(db);
    const detail = await getEntry(db, 'e1');
    const timeline = await queryTimeline(db, { type: null, cursor: null, limit: 10 });
    const fresh = detail?.images[0];
    expect(fresh).toBeDefined();
    expect(fresh).not.toBe(OLD);
    expect(fresh).toMatch(/^images\/e1\/[0-9a-f-]{36}\.jpg$/);
    expect(detail?.images).toEqual([fresh]);
    expect(timeline[0]?.images).toEqual([fresh]);
    expect(imageDisplayUri(fresh!)).not.toBe(imageDisplayUri(OLD));
    expect(await readImageBytes(fresh!)).toEqual(nextJpeg);

    const files = await readEntryImageFiles([{ images: detail?.images ?? [] }]);
    expect(files?.[fresh!]).toEqual(nextJpeg);
    const parsed = parseBackup(
      JSON.stringify({
        app: 'guanyue',
        schemaVersion: BACKUP_SCHEMA_VERSION,
        categories: builtinCategories(),
        exportedAt: 100,
        works: [work],
        entries: [{ id: 'e1', workId: 'w1', note: '快来', recordedAt: 20, updatedAt: 99, images: detail?.images }],
      }),
      new Set(Object.keys(files ?? {})),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.entries[0]?.images).toEqual([fresh]);
    sqlite.close();
  });

  it('IMG-R02 旧文件和 entry_images 里的旧路径都删掉', async () => {
    const { sqlite, db } = await seed();
    await replace(db);
    const rows = sqlite.prepare('SELECT path FROM entry_images WHERE entry_id = ? ORDER BY position').all('e1') as { path: string }[];
    expect(rows.map((row) => row.path)).not.toContain(OLD);
    expect(rows).toHaveLength(1);
    expect(await readImageBytes(OLD)).toBeNull();
    expect(await readImageBytes(NEXT_TMP)).toBeNull();
    sqlite.close();
  });

  it('IMG-R03 冷启动清无引用文件之后，新图还在', async () => {
    const { sqlite, db, nextJpeg } = await seed();
    await replace(db);
    const fresh = (await getEntry(db, 'e1'))?.images[0];
    await sweepStartupImages(await listAllImagePaths(db));
    expect((await getEntry(db, 'e1'))?.images).toEqual([fresh]);
    expect(await readImageBytes(fresh!)).toEqual(nextJpeg);
    expect(await readImageBytes(OLD)).toBeNull();
    sqlite.close();
  });

  it('IMG-A06 换图、调序和冷启动后宽高跟着图走', async () => {
    const { sqlite, db } = await seed();
    await commitEntryImages({
      db,
      entryId: 'e1',
      workId: 'w1',
      note: '快来',
      previous: [OLD],
      draft: [NEXT_TMP],
      draftSizes: [{ width: 48, height: 27 }],
      updatedAt: 99,
      recordedAt: 20,
      exists: true,
      noteChanged: false,
      imagesChanged: true,
    });
    let detail = await getEntry(db, 'e1');
    const fresh = detail?.images[0];
    expect(detail?.imageSizes).toEqual([{ width: 48, height: 27 }]);
    const second = 'images/tmp/second.jpg';
    await writeImageBytes(second, minimalJpeg(20, 10));
    await commitEntryImages({
      db,
      entryId: 'e1',
      workId: 'w1',
      note: '快来',
      previous: [fresh!],
      draft: [second, fresh!],
      draftSizes: [
        { width: 20, height: 10 },
        { width: 48, height: 27 },
      ],
      updatedAt: 100,
      recordedAt: 20,
      exists: true,
      noteChanged: false,
      imagesChanged: true,
    });
    detail = await getEntry(db, 'e1');
    expect(detail?.imageSizes).toEqual([
      { width: 20, height: 10 },
      { width: 48, height: 27 },
    ]);
    await commitEntryImages({
      db,
      entryId: 'e1',
      workId: 'w1',
      note: '快来',
      previous: detail?.images ?? [],
      draft: [detail!.images[1]!, detail!.images[0]!],
      draftSizes: [
        { width: 48, height: 27 },
        { width: 20, height: 10 },
      ],
      updatedAt: 101,
      recordedAt: 20,
      exists: true,
      noteChanged: false,
      imagesChanged: true,
    });
    await sweepStartupImages(await listAllImagePaths(db));
    detail = await getEntry(db, 'e1');
    expect(detail?.images).toHaveLength(2);
    expect(detail?.imageSizes).toEqual([
      { width: 48, height: 27 },
      { width: 20, height: 10 },
    ]);
    sqlite.close();
  });

  it('保存写到一半失败时，旧图和旧行都还在', async () => {
    const { sqlite, db, oldJpeg } = await seed();
    mockFailCopyAt = 2;
    await expect(
      commitEntryImages({
        db,
        entryId: 'e1',
        workId: 'w1',
        note: '快来',
        previous: [OLD],
        draft: [NEXT_TMP],
        updatedAt: 99,
        recordedAt: 20,
        exists: true,
        noteChanged: false,
        imagesChanged: true,
      }),
    ).rejects.toThrow('disk');
    expect((await getEntry(db, 'e1'))?.images).toEqual([OLD]);
    expect(await readImageBytes(OLD)).toEqual(oldJpeg);
    const rows = sqlite.prepare('SELECT path FROM entry_images').all() as { path: string }[];
    expect(rows).toEqual([{ path: OLD }]);
    sqlite.close();
  });
});
