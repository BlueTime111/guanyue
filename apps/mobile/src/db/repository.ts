import { CATEGORY_NAME_MAX_WIDTH, FALLBACK_IMAGE_HEIGHT, FALLBACK_IMAGE_WIDTH, canCreateCategory, canDeleteCategory, canHideCategory, duplicateCategoryName, isBuiltinCategoryId, isCategoryColorId, isCustomCategoryIcon, normalizeNote, normalizeTitle, saveCategoryName, sloganWidth, trimTitleEdges, type Category, type Entry, type ImageSize, type Work } from '@guanyue/shared';
import type { SQLiteDatabase } from 'expo-sqlite';

import { notifyChanged } from '@/db/signal';

interface WorkRow {
  id: string;
  title: string;
  type: string;
  created_at: number;
  updated_at: number;
}

interface EntryRow {
  id: string;
  work_id: string;
  note: string;
  recorded_at: number;
  updated_at: number;
}

function toWork(row: WorkRow): Work {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface StoredImage {
  path: string;
  width: number;
  height: number;
}

function sizeOrFallback(width: number | null | undefined, height: number | null | undefined): ImageSize {
  if (width != null && height != null && width > 0 && height > 0) return { width, height };
  return { width: 16, height: 9 };
}

function toEntry(row: EntryRow, images: readonly StoredImage[] = []): Entry {
  return {
    id: row.id,
    workId: row.work_id,
    note: row.note,
    recordedAt: row.recorded_at,
    updatedAt: row.updated_at,
    images: images.map((image) => image.path),
    imageSizes: images.map((image) => ({ width: image.width, height: image.height })),
  };
}

interface ImageRow {
  entry_id: string;
  position: number;
  path: string;
  width: number | null;
  height: number | null;
}

async function loadImageMap(db: SQLiteDatabase): Promise<Map<string, StoredImage[]>> {
  const rows = await db.getAllAsync<ImageRow>('SELECT entry_id, position, path, width, height FROM entry_images ORDER BY entry_id, position');
  const map = new Map<string, StoredImage[]>();
  for (const row of rows) {
    const list = map.get(row.entry_id) ?? [];
    const size = sizeOrFallback(row.width, row.height);
    list.push({ path: row.path, width: size.width, height: size.height });
    map.set(row.entry_id, list);
  }
  return map;
}

async function writeImages(db: SQLiteDatabase, entryId: string, images: readonly string[], sizes?: readonly (ImageSize | null)[]): Promise<void> {
  await db.runAsync('DELETE FROM entry_images WHERE entry_id = ?', [entryId]);
  for (let index = 0; index < images.length; index += 1) {
    const width = sizes?.[index]?.width;
    const height = sizes?.[index]?.height;
    const known = width != null && height != null && width > 0 && height > 0;
    await db.runAsync('INSERT INTO entry_images (entry_id, position, path, width, height) VALUES (?, ?, ?, ?, ?)', [
      entryId,
      index,
      images[index],
      known ? width : null,
      known ? height : null,
    ]);
  }
}

export async function insertWork(db: SQLiteDatabase, work: Work): Promise<void> {
  await db.runAsync(
    'INSERT INTO works (id, title, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [work.id, work.title, work.type, work.createdAt, work.updatedAt],
  );
  notifyChanged();
}

/** 重试时沿用同一个 id。上次其实已经写进去了，就当成功，不覆盖已有的那一行。 */
export async function insertWorkOnce(db: SQLiteDatabase, work: Work): Promise<void> {
  if (await getWork(db, work.id)) return;
  try {
    await insertWork(db, work);
  } catch (error) {
    if (await getWork(db, work.id)) return;
    throw error;
  }
}

export async function insertEntry(db: SQLiteDatabase, entry: Omit<Entry, 'images' | 'imageSizes'> & { images?: readonly string[]; imageSizes?: readonly ImageSize[] }): Promise<void> {
  const images = entry.images ?? [];
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [entry.id, entry.workId, entry.note, entry.recordedAt, entry.updatedAt],
    );
    await writeImages(db, entry.id, images, sizesForInsert(images, entry.imageSizes));
  });
  notifyChanged();
}

/** 只改正文和 updatedAt。recordedAt 保持第一次保存的时间。两边去掉首尾空白后相同就不写，库里的原文保持原样。 */
export async function updateEntryNote(db: SQLiteDatabase, id: string, note: string, updatedAt: number): Promise<void> {
  const current = await getEntry(db, id);
  if (!current || normalizeNote(current.note) === normalizeNote(note)) return;
  await db.runAsync('UPDATE entries SET note = ?, updated_at = ? WHERE id = ?', [note, updatedAt, id]);
  notifyChanged();
}

export async function listImagePathsForWork(db: SQLiteDatabase, workId: string): Promise<string[]> {
  const rows = await db.getAllAsync<{ path: string }>(
    `SELECT i.path AS path FROM entry_images i JOIN entries e ON e.id = i.entry_id WHERE e.work_id = ? ORDER BY i.entry_id, i.position`,
    [workId],
  );
  return rows.map((row) => row.path);
}

export async function listAllImagePaths(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ path: string }>('SELECT path FROM entry_images ORDER BY entry_id, position');
  return rows.map((row) => row.path);
}

export async function deleteWork(db: SQLiteDatabase, id: string): Promise<string[]> {
  const paths = await listImagePathsForWork(db, id);
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entry_images WHERE entry_id IN (SELECT id FROM entries WHERE work_id = ?)', [id]);
    await db.runAsync('DELETE FROM entries WHERE work_id = ?', [id]);
    await db.runAsync('DELETE FROM works WHERE id = ?', [id]);
  });
  notifyChanged();
  return paths;
}

export async function getEntry(db: SQLiteDatabase, id: string): Promise<Entry | null> {
  const row = await db.getFirstAsync<EntryRow>('SELECT * FROM entries WHERE id = ?', [id]);
  if (!row) return null;
  const images = (await loadImageMap(db)).get(row.id) ?? [];
  return toEntry(row, images);
}

export async function listEntries(db: SQLiteDatabase, workId: string): Promise<Entry[]> {
  const rows = await db.getAllAsync<EntryRow>(
    'SELECT * FROM entries WHERE work_id = ? ORDER BY recorded_at DESC, id DESC',
    [workId],
  );
  const images = await loadImageMap(db);
  return rows.map((row) => toEntry(row, images.get(row.id) ?? []));
}

export async function countWorks(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM works');
  return row?.count ?? 0;
}

export async function countEntries(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM entries');
  return row?.count ?? 0;
}

export async function listWorks(db: SQLiteDatabase): Promise<Work[]> {
  const rows = await db.getAllAsync<WorkRow>('SELECT * FROM works ORDER BY created_at DESC, id DESC');
  return rows.map(toWork);
}

export async function getWork(db: SQLiteDatabase, id: string): Promise<Work | null> {
  const row = await db.getFirstAsync<WorkRow>('SELECT * FROM works WHERE id = ?', [id]);
  return row ? toWork(row) : null;
}

export interface WorkSummaryRow extends Work {
  entryCount: number;
  latestRecordedAt: number | null;
  latestNote: string | null;
  latestCoverPath: string | null;
  latestCoverRevision: number | null;
  imageCacheRevision: number;
}

interface SummarySql extends WorkRow {
  entry_count: number;
  latest_recorded_at: number | null;
  latest_note: string | null;
  latest_cover_path: string | null;
  latest_cover_revision: number | null;
  image_cache_revision: string | null;
}

export async function listWorkSummaries(db: SQLiteDatabase): Promise<WorkSummaryRow[]> {
  const rows = await db.getAllAsync<SummarySql>(`
    SELECT
      w.*,
      (SELECT COUNT(*) FROM entries e WHERE e.work_id = w.id) AS entry_count,
      (SELECT e.recorded_at FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1) AS latest_recorded_at,
      (SELECT e.note FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1) AS latest_note,
      (SELECT e.updated_at FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1) AS latest_cover_revision,
      (SELECT value FROM app_meta WHERE key = 'imageCacheRevision') AS image_cache_revision,
      (
        SELECT ei.path
        FROM entry_images ei
        WHERE ei.entry_id = (
          SELECT e.id FROM entries e WHERE e.work_id = w.id ORDER BY e.recorded_at DESC, e.id DESC LIMIT 1
        )
        ORDER BY ei.position ASC
        LIMIT 1
      ) AS latest_cover_path
    FROM works w
  `);
  return rows.map((row) => ({
    ...toWork(row),
    entryCount: row.entry_count,
    latestRecordedAt: row.latest_recorded_at,
    latestNote: row.latest_note,
    latestCoverPath: row.latest_cover_path,
    latestCoverRevision: row.latest_cover_revision,
    imageCacheRevision: Number(row.image_cache_revision) > 0 ? Math.floor(Number(row.image_cache_revision)) : 0,
  }));
}

export async function updateWork(db: SQLiteDatabase, id: string, title: string, type: string, updatedAt: number): Promise<void> {
  const current = await getWork(db, id);
  // 原名只去首尾空白，传入的名称再把换行转成空格。中间换行或空格不同就要写入。
  if (current && normalizeTitle(title) === trimTitleEdges(current.title) && current.type === type) return;
  await db.runAsync('UPDATE works SET title = ?, type = ?, updated_at = ? WHERE id = ?', [title, type, updatedAt, id]);
  notifyChanged();
}

export async function deleteEntry(db: SQLiteDatabase, id: string): Promise<string[]> {
  const images = (await loadImageMap(db)).get(id) ?? [];
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entry_images WHERE entry_id = ?', [id]);
    await db.runAsync('DELETE FROM entries WHERE id = ?', [id]);
  });
  notifyChanged();
  return images.map((image) => image.path);
}

function positiveSize(width: number | null | undefined, height: number | null | undefined): ImageSize | null {
  if (width != null && height != null && width > 0 && height > 0) return { width, height };
  return null;
}

/** 显示层拿不到宽高时填的 16×9。这对数不落库。 */
function isDisplayFallback(size: ImageSize): boolean {
  return size.width === FALLBACK_IMAGE_WIDTH && size.height === FALLBACK_IMAGE_HEIGHT;
}

/** 新建记录没有旧行可保留。显示用的 16×9 写成 NULL，真实宽高照写。长度不够的位置也是 NULL。 */
function sizesForInsert(images: readonly string[], next?: readonly ImageSize[]): (ImageSize | null)[] {
  return images.map((_, index) => {
    const size = positiveSize(next?.[index]?.width, next?.[index]?.height);
    if (!size || isDisplayFallback(size)) return null;
    return size;
  });
}

/**
 * 写入用库里的原始宽高。显示层的 16×9 不落库。
 * 调用方带了尺寸时，只有正数才写。草稿传来的 16×9 是显示兜底，保留库里的值：已有真实宽高不覆盖，原来是 NULL 仍写 NULL。
 */
async function sizesAligned(db: SQLiteDatabase, entryId: string, paths: readonly string[], next?: readonly ImageSize[]): Promise<(ImageSize | null)[]> {
  const rows = await db.getAllAsync<{ path: string; width: number | null; height: number | null }>(
    'SELECT path, width, height FROM entry_images WHERE entry_id = ? ORDER BY position',
    [entryId],
  );
  const stored = new Map<string, { width: number | null; height: number | null }>();
  for (const row of rows) {
    if (!stored.has(row.path)) stored.set(row.path, row);
  }
  const proposed = next && next.length === paths.length;
  return paths.map((path, index) => {
    const fromDb = positiveSize(stored.get(path)?.width, stored.get(path)?.height);
    const size = proposed ? positiveSize(next[index]?.width, next[index]?.height) : fromDb;
    if (!size) return null;
    if (isDisplayFallback(size)) return fromDb;
    return size;
  });
}

export async function saveEntryEdit(
  db: SQLiteDatabase,
  id: string,
  note: string,
  images: readonly string[],
  updatedAt: number,
  imageSizes?: readonly ImageSize[],
): Promise<void> {
  const current = await getEntry(db, id);
  if (!current) return;
  const noteSame = normalizeNote(current.note) === normalizeNote(note);
  const imagesSame = current.images.length === images.length && current.images.every((path, index) => path === images[index]);
  if (noteSame && imagesSame) return;
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE entries SET note = ?, updated_at = ? WHERE id = ?', [noteSame ? current.note : note, updatedAt, id]);
    await writeImages(db, id, images, await sizesAligned(db, id, images, imageSizes));
  });
  notifyChanged();
}

export async function entryExists(db: SQLiteDatabase, id: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ id: string }>('SELECT id FROM entries WHERE id = ?', [id]);
  return row != null;
}

export interface TimelineItem extends Entry {
  title: string;
  type: string;
}

interface TimelineSql extends EntryRow {
  title: string;
  type: string;
}

export async function queryTimeline(
  db: SQLiteDatabase,
  options: { type: string | null; cursor: { recordedAt: number; id: string } | null; limit: number },
): Promise<TimelineItem[]> {
  const type = options.type;
  const cursor = options.cursor;
  const rows = await db.getAllAsync<TimelineSql>(
    `
    SELECT e.*, w.title AS title, w.type AS type
    FROM entries e
    JOIN works w ON w.id = e.work_id
    WHERE (? IS NULL OR w.type = ?)
      AND (
        ? IS NULL
        OR e.recorded_at < ?
        OR (e.recorded_at = ? AND e.id < ?)
      )
    ORDER BY e.recorded_at DESC, e.id DESC
    LIMIT ?
    `,
    [
      type,
      type,
      cursor ? 1 : null,
      cursor?.recordedAt ?? 0,
      cursor?.recordedAt ?? 0,
      cursor?.id ?? '',
      options.limit,
    ],
  );
  const images = await loadImageMap(db);
  return rows.map((row) => ({ ...toEntry(row, images.get(row.id) ?? []), title: row.title, type: row.type }));
}

export async function readLibrary(db: SQLiteDatabase): Promise<{ works: Work[]; entries: Entry[] }> {
  let works: Work[] = [];
  let entries: Entry[] = [];
  await db.withTransactionAsync(async () => {
    works = await listWorks(db);
    const rows = await db.getAllAsync<EntryRow>('SELECT * FROM entries ORDER BY recorded_at DESC, id DESC');
    const images = await loadImageMap(db);
    entries = rows.map((row) => toEntry(row, images.get(row.id) ?? []));
  });
  return { works, entries };
}

/** 事务内清空并写入备份。失败时由调用方的事务回滚。meta 跟作品写在同一个事务里。 */
export async function replaceLibrary(
  db: SQLiteDatabase,
  works: readonly Work[],
  entries: readonly (Omit<Entry, 'imageSizes'> & { imageSizes?: readonly (ImageSize | null)[] })[],
  meta: readonly { key: string; value: string; updatedAt: number }[] = [],
  categories?: readonly Category[],
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM entry_images');
    await db.runAsync('DELETE FROM entries');
    await db.runAsync('DELETE FROM works');
    if (categories) await replaceCategories(db, categories);
    for (const work of works) {
      await db.runAsync('INSERT INTO works (id, title, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
        work.id,
        work.title,
        work.type,
        work.createdAt,
        work.updatedAt,
      ]);
    }
    for (const entry of entries) {
      await db.runAsync('INSERT INTO entries (id, work_id, note, recorded_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
        entry.id,
        entry.workId,
        entry.note,
        entry.recordedAt,
        entry.updatedAt,
      ]);
      await writeImages(db, entry.id, entry.images ?? [], entry.imageSizes);
    }
    for (const row of meta) {
      await db.runAsync(
        'INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
        [row.key, row.value, row.updatedAt],
      );
    }
  });
  notifyChanged();
}

/** 同一路径的图片被盖住后 +1。封面、时间线、详情把它写进 URI。 */
export const IMAGE_CACHE_REVISION_KEY = 'imageCacheRevision';

export async function readImageCacheRevision(db: SQLiteDatabase): Promise<number> {
  const raw = await getMeta(db, IMAGE_CACHE_REVISION_KEY);
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export async function bumpImageCacheRevision(db: SQLiteDatabase, updatedAt: number): Promise<number> {
  const next = (await readImageCacheRevision(db)) + 1;
  await setMeta(db, IMAGE_CACHE_REVISION_KEY, String(next), updatedAt);
  return next;
}

export async function getMeta(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', [key]);
  return row?.value ?? null;
}

export async function setMeta(db: SQLiteDatabase, key: string, value: string, updatedAt: number, notify = true): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [key, value, updatedAt],
  );
  if (notify) notifyChanged();
}

interface CategorySql {
  id: string;
  name: string;
  color: string;
  icon: string;
  builtin: number;
  hidden: number;
  created_at: number;
}

function toCategory(row: CategorySql): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    builtin: row.builtin === 1,
    hidden: row.hidden === 1,
    createdAt: row.created_at,
  };
}

export async function listCategories(db: SQLiteDatabase): Promise<Category[]> {
  const rows = await db.getAllAsync<CategorySql>('SELECT * FROM categories');
  return rows.map(toCategory);
}

export async function countWorksByCategory(db: SQLiteDatabase): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ type: string; count: number }>('SELECT type, COUNT(*) AS count FROM works GROUP BY type');
  return new Map(rows.map((row) => [row.type, row.count]));
}

async function forgetTimelineFilter(db: SQLiteDatabase, categoryId: string, updatedAt: number): Promise<void> {
  const current = await getMeta(db, 'timelineType');
  if (current === categoryId) await setMeta(db, 'timelineType', 'ALL', updatedAt, false);
}

function customCategoryFields(name: string, color: string, icon: string): boolean {
  return name.length > 0 && name === saveCategoryName(name) && sloganWidth(name) <= CATEGORY_NAME_MAX_WIDTH && isCategoryColorId(color) && isCustomCategoryIcon(icon);
}

export async function insertCategory(db: SQLiteDatabase, category: Category): Promise<void> {
  await db.withTransactionAsync(async () => {
    const existing = await listCategories(db);
    if (
      category.builtin ||
      isBuiltinCategoryId(category.id) ||
      !customCategoryFields(category.name, category.color, category.icon) ||
      !canCreateCategory(existing) ||
      duplicateCategoryName(existing, category.name)
    ) {
      throw new Error('category-rejected');
    }
    await db.runAsync(
      'INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)',
      [category.id, category.name, category.color, category.icon, category.createdAt],
    );
  });
  notifyChanged();
}

export async function updateCategory(db: SQLiteDatabase, id: string, name: string, color: string, icon: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    const existing = await listCategories(db);
    const current = existing.find((category) => category.id === id);
    if (!current || current.builtin || !customCategoryFields(name, color, icon) || duplicateCategoryName(existing, name, id)) throw new Error('category-rejected');
    await db.runAsync('UPDATE categories SET name = ?, color = ?, icon = ? WHERE id = ? AND builtin = 0', [name, color, icon, id]);
  });
  notifyChanged();
}

/** 只隐藏内置分类。会让可选分类变成零个时不写，返回 false。已经是目标状态时返回 true。当前筛选如果是它，回到全部。 */
export async function setCategoryHidden(db: SQLiteDatabase, id: string, hidden: boolean, updatedAt: number): Promise<boolean> {
  let changed = false;
  let refresh = false;
  await db.withTransactionAsync(async () => {
    const existing = await listCategories(db);
    const current = existing.find((category) => category.id === id);
    if (!current?.builtin) return;
    refresh = true;
    if (current.hidden === hidden) {
      changed = true;
      return;
    }
    if (hidden && !canHideCategory(existing, id)) return;
    await db.runAsync('UPDATE categories SET hidden = ? WHERE id = ? AND builtin = 1', [hidden ? 1 : 0, id]);
    if (hidden) await forgetTimelineFilter(db, id, updatedAt);
    changed = true;
  });
  if (refresh) notifyChanged();
  return changed;
}

export type DeleteCategoryResult = 'deleted' | 'blocked' | 'last' | 'rejected';

/** 没有作品才删。有作品时什么都不改，交给「全部挪到」。 */
export async function deleteEmptyCategory(db: SQLiteDatabase, id: string, updatedAt: number): Promise<DeleteCategoryResult> {
  const box: { result: DeleteCategoryResult } = { result: 'rejected' };
  await db.withTransactionAsync(async () => {
    const existing = await listCategories(db);
    const current = existing.find((category) => category.id === id);
    if (!current || current.builtin) {
      box.result = 'rejected';
      return;
    }
    if (!canDeleteCategory(existing, id)) {
      box.result = 'last';
      return;
    }
    const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM works WHERE type = ?', [id]);
    if ((row?.count ?? 0) > 0) {
      box.result = 'blocked';
      return;
    }
    await db.runAsync('DELETE FROM categories WHERE id = ? AND builtin = 0', [id]);
    await forgetTimelineFilter(db, id, updatedAt);
    box.result = 'deleted';
  });
  if (box.result === 'deleted') notifyChanged();
  return box.result;
}

export type MoveCategoryResult = 'moved' | 'rejected';

/**
 * 把作品改到另一个分类，再删掉原分类。同一个事务。
 * 事务里新写进来的作品也一起挪走。失败则整笔回滚。
 */
export async function moveWorksAndDeleteCategory(db: SQLiteDatabase, fromId: string, toId: string, updatedAt: number): Promise<MoveCategoryResult> {
  const box: { result: MoveCategoryResult } = { result: 'rejected' };
  await db.withTransactionAsync(async () => {
    const existing = await listCategories(db);
    const source = existing.find((category) => category.id === fromId);
    const target = existing.find((category) => category.id === toId);
    if (!source || source.builtin || !target || target.hidden || target.id === source.id || !canDeleteCategory(existing, fromId)) {
      throw new Error('category-rejected');
    }
    await db.runAsync('UPDATE works SET type = ?, updated_at = ? WHERE type = ?', [toId, updatedAt, fromId]);
    const deleted = await db.runAsync('DELETE FROM categories WHERE id = ? AND builtin = 0', [fromId]);
    if (deleted.changes !== 1) throw new Error('category-rejected');
    await forgetTimelineFilter(db, fromId, updatedAt);
    box.result = 'moved';
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === 'category-rejected') return;
    throw error;
  });
  if (box.result === 'moved') notifyChanged();
  return box.result;
}

/** 恢复备份时换掉全部分类。自定义可以超过 12 个。调用方要包在和作品同一个事务里。 */
export async function replaceCategories(db: SQLiteDatabase, categories: readonly Category[]): Promise<void> {
  await db.runAsync('DELETE FROM categories WHERE builtin = 0');
  for (const category of categories) {
    if (category.builtin) {
      await db.runAsync('UPDATE categories SET hidden = ? WHERE id = ? AND builtin = 1', [category.hidden ? 1 : 0, category.id]);
      continue;
    }
    await db.runAsync(
      'INSERT INTO categories (id, name, color, icon, builtin, hidden, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)',
      [category.id, category.name, category.color, category.icon, category.createdAt],
    );
  }
}
