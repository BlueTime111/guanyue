import type { ImageSize } from './aspect.ts';
import { builtinCategories, parseBackupCategoryList, type Category } from './category.ts';
import { countGraphemes } from './grapheme.ts';
import { shareSloganFromBackup } from './slogan.ts';
import { isWorkType, type Entry, type Work } from './types.ts';

export const BACKUP_SCHEMA_VERSION = 3;
const ACCEPTED_SCHEMAS = new Set([1, 2, 3]);
export const AUTO_BACKUP_KEEP = 3;

export interface BackupFile {
  app: 'guanyue';
  schemaVersion: number;
  exportedAt: number;
  works: Work[];
  entries: Entry[];
  /**
   * 分享落款。缺省表示默认「拾忆」。空字符串表示页脚只有「回首」。
   * schema 2 起就有。旧版解析时会丢掉不认识的字段。
   */
  shareSlogan?: string;
  /**
   * schema 3 起带上分类。旧备份没有这个字段时，解析结果补上四个内置分类，全部显示。
   */
  categories?: Category[];
}

export type BackupErrorCode =
  | 'unreadable'
  | 'watchlog'
  | 'not-guanyue'
  | 'newer-schema'
  | 'bad-schema'
  | 'incomplete'
  | 'bad-type'
  | 'too-long'
  | 'bad-title'
  | 'duplicate'
  | 'bad-time'
  | 'orphan'
  | 'bad-images';

export const BACKUP_ERROR_TEXT: Record<BackupErrorCode, string> = {
  unreadable: '这个文件无法读取，不是回首的备份',
  watchlog: '这是 WatchLog 的备份，回首不能导入',
  'not-guanyue': '这不是回首的备份文件',
  'newer-schema': '这份备份来自更新版本的回首，请先升级 App',
  'bad-schema': '备份格式不正确',
  incomplete: '备份内容不完整',
  'bad-type': '备份里有无法识别的作品类型',
  'too-long': '备份里有超出长度限制的内容',
  'bad-title': '备份里有格式不正确的作品名称',
  duplicate: '备份里有重复的数据',
  'bad-time': '备份里有无效的时间',
  orphan: '备份里有找不到所属作品的记录',
  'bad-images': '备份里的插图不完整或无法读取',
};

export type BackupFailure = { ok: false; code: BackupErrorCode; message: string };

export type BackupResult = { ok: true; backup: BackupFile } | BackupFailure;

function fail(code: BackupErrorCode): BackupFailure {
  return { ok: false, code, message: BACKUP_ERROR_TEXT[code] };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function trimEnds(value: string): string {
  return value.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
}

function checkWork(item: unknown, seen: ReadonlySet<string>, categoryIds: ReadonlySet<string> | null): { ok: true; work: Work } | BackupFailure {
  if (!isObject(item)) return fail('incomplete');
  const { id, title, type, createdAt, updatedAt } = item;
  if (typeof id !== 'string' || id.length === 0 || typeof title !== 'string' || !('type' in item) || !('createdAt' in item) || !('updatedAt' in item)) {
    return fail('incomplete');
  }
  if (typeof type !== 'string' || (categoryIds ? !categoryIds.has(type) : !isWorkType(type))) return fail('bad-type');
  const trimmed = trimEnds(title);
  if (trimmed.length === 0 || countGraphemes(trimmed) > 100) return fail('too-long');
  if (/[\r\n]/.test(title)) return fail('bad-title');
  if (seen.has(id)) return fail('duplicate');
  if (!isNonNegativeInt(createdAt) || !isNonNegativeInt(updatedAt)) return fail('bad-time');
  return { ok: true, work: { id, title, type, createdAt, updatedAt } };
}

/** 备份包内的相对路径。允许 images/<id>/<文件名>.jpg 或 .png，拒绝 .. 和绝对路径。 */
export function isSafeImagePath(path: string): boolean {
  return /^images\/[A-Za-z0-9_-]+\/[A-Za-z0-9][A-Za-z0-9_-]*\.(jpg|png)$/.test(path);
}

function checkImages(
  value: unknown,
  files: ReadonlySet<string> | undefined,
  schema: number,
  seenImages: Set<string>,
): { ok: true; images: string[] } | BackupFailure {
  if (schema === 1) {
    if (value == null) return { ok: true, images: [] };
    if (Array.isArray(value) && value.length === 0) return { ok: true, images: [] };
    return fail('bad-schema');
  }
  if (value == null) return { ok: true, images: [] };
  if (!Array.isArray(value) || value.length > 3) return fail('bad-images');
  const images: string[] = [];
  for (const path of value) {
    if (typeof path !== 'string' || !isSafeImagePath(path)) return fail('bad-images');
    images.push(path);
  }
  if (images.length > 0 && !files) return fail('bad-images');
  if (files) {
    for (const path of images) {
      if (!files.has(path)) return fail('bad-images');
    }
  }
  for (const path of images) {
    if (seenImages.has(path)) return fail('duplicate');
    seenImages.add(path);
  }
  return { ok: true, images };
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * 可选。缺省、长度不符或值不合法时丢掉，留给导入从文件头补。
 * 不因此判整份备份失败。
 */
function checkImageSizes(value: unknown, count: number): { ok: true; imageSizes?: ImageSize[] } {
  if (value == null) return { ok: true };
  if (!Array.isArray(value) || value.length !== count) return { ok: true };
  const imageSizes: ImageSize[] = [];
  for (const item of value) {
    if (!isObject(item) || !isPositiveInt(item.width) || !isPositiveInt(item.height)) return { ok: true };
    imageSizes.push({ width: item.width, height: item.height });
  }
  return { ok: true, imageSizes };
}

function checkEntry(
  item: unknown,
  seen: ReadonlySet<string>,
  workIds: ReadonlySet<string>,
  files: ReadonlySet<string> | undefined,
  schema: number,
  seenImages: Set<string>,
): { ok: true; entry: Entry } | BackupFailure {
  if (!isObject(item)) return fail('incomplete');
  const { id, workId, note, recordedAt, updatedAt } = item;
  if (
    typeof id !== 'string' ||
    id.length === 0 ||
    typeof workId !== 'string' ||
    workId.length === 0 ||
    typeof note !== 'string' ||
    !('recordedAt' in item) ||
    !('updatedAt' in item)
  ) {
    return fail('incomplete');
  }
  if (countGraphemes(note) > 1000) return fail('too-long');
  if (seen.has(id)) return fail('duplicate');
  if (!isNonNegativeInt(recordedAt) || !isNonNegativeInt(updatedAt)) return fail('bad-time');
  if (!workIds.has(workId)) return fail('orphan');
  const images = checkImages(item.images, files, schema, seenImages);
  if (!images.ok) return images;
  const imageSizes = checkImageSizes(item.imageSizes, images.images.length);
  return {
    ok: true,
    entry: {
      id,
      workId,
      note,
      recordedAt,
      updatedAt,
      images: images.images,
      ...(imageSizes.imageSizes ? { imageSizes: imageSizes.imageSizes } : {}),
    },
  };
}

/** 校验备份。`app` 为 watchlog 时单独拒绝，不改当前数据。带图时必须传入包内文件集合。 */
export function parseBackup(raw: string, files?: ReadonlySet<string>): BackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail('unreadable');
  }
  if (isObject(parsed) && parsed.app === 'watchlog') return fail('watchlog');
  if (!isObject(parsed) || parsed.app !== 'guanyue') return fail('not-guanyue');

  const schema = parsed.schemaVersion;
  if (typeof schema === 'number' && Number.isSafeInteger(schema) && schema > BACKUP_SCHEMA_VERSION) {
    return fail('newer-schema');
  }
  if (typeof schema !== 'number' || !ACCEPTED_SCHEMAS.has(schema)) return fail('bad-schema');

  if (!Array.isArray(parsed.works) || !Array.isArray(parsed.entries) || !isNonNegativeInt(parsed.exportedAt)) {
    return fail('incomplete');
  }

  let categories: Category[];
  if (schema < 3) {
    categories = builtinCategories();
  } else {
    if (!('categories' in parsed)) return fail('incomplete');
    const checkedCategories = parseBackupCategoryList(parsed.categories);
    if (!checkedCategories.ok) return fail(checkedCategories.code);
    categories = checkedCategories.categories;
  }
  const categoryIds = schema < 3 ? null : new Set(categories.map((category) => category.id));

  const works: Work[] = [];
  const workIds = new Set<string>();
  for (const item of parsed.works) {
    const checked = checkWork(item, workIds, categoryIds);
    if (!checked.ok) return checked;
    workIds.add(checked.work.id);
    works.push(checked.work);
  }

  const entries: Entry[] = [];
  const entryIds = new Set<string>();
  const seenImages = new Set<string>();
  for (const item of parsed.entries) {
    const checked = checkEntry(item, entryIds, workIds, files, schema, seenImages);
    if (!checked.ok) return checked;
    entryIds.add(checked.entry.id);
    entries.push(checked.entry);
  }

  const shareSlogan = 'shareSlogan' in parsed ? shareSloganFromBackup(parsed.shareSlogan) : undefined;
  return {
    ok: true,
    backup: {
      app: 'guanyue',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: parsed.exportedAt,
      works,
      entries,
      categories,
      ...(shareSlogan !== undefined ? { shareSlogan } : {}),
    },
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** UTC 时间戳，文件名以 Z 结尾。 */
export function autoBackupStamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}-${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

export interface ParsedAutoBackupName {
  stamp: string;
  seq: number;
}

const AUTO_BACKUP_NAME = /^guanyue-(\d{8}-\d{6}Z)(?:-(\d+))?\.(?:json|zip)$/;

export function parseAutoBackupName(name: string): ParsedAutoBackupName | null {
  const match = AUTO_BACKUP_NAME.exec(name);
  if (!match || !match[1]) return null;
  const seq = match[2] ? Number(match[2]) : 1;
  if (!Number.isSafeInteger(seq) || seq < 1) return null;
  return { stamp: match[1], seq };
}

/** 先比文件名里的 UTC 时间，再比序号。无后缀视为 1，`-10` 在 `-9` 之后。 */
export function compareAutoBackupNames(a: string, b: string): number {
  const left = parseAutoBackupName(a);
  const right = parseAutoBackupName(b);
  if (!left && !right) return a < b ? -1 : a > b ? 1 : 0;
  if (!left) return -1;
  if (!right) return 1;
  if (left.stamp !== right.stamp) return left.stamp < right.stamp ? -1 : 1;
  return left.seq - right.seq;
}

/** 同一秒已有文件时用 `-2`、`-3`，不覆盖。 */
export function allocateAutoBackupFileName(date: Date, existing: readonly string[]): string {
  const stamp = autoBackupStamp(date);
  const base = `guanyue-${stamp}.zip`;
  if (!existing.includes(base)) return base;
  let seq = 2;
  while (existing.includes(`guanyue-${stamp}-${seq}.zip`)) seq += 1;
  return `guanyue-${stamp}-${seq}.zip`;
}

/** 新写入的是 zip。旧的 `.json` 自动备份仍参与排序和保留。 */
export function isAutoBackupFileName(name: string): boolean {
  return parseAutoBackupName(name) !== null;
}

/**
 * 按文件名只留最新 3 份。
 * 刚写入的那份即使按名字不在最新 3 份里，也不删除。
 * 不认识的文件（如 notes.txt）不出现在 keep 或 remove 里，清理时不得删除。
 */

export function planAutoBackupRetention(
  names: readonly string[],
  justWritten: string,
  keep = AUTO_BACKUP_KEEP,
): { keep: string[]; remove: string[] } {
  const unique = [...new Set(names.filter(isAutoBackupFileName))];
  if (isAutoBackupFileName(justWritten) && !unique.includes(justWritten)) unique.push(justWritten);
  const sorted = unique.sort(compareAutoBackupNames);
  const newest = new Set(sorted.slice(Math.max(0, sorted.length - keep)));
  if (isAutoBackupFileName(justWritten)) newest.add(justWritten);
  return {
    keep: sorted.filter((name) => newest.has(name)),
    remove: sorted.filter((name) => !newest.has(name)),
  };
}

export const BACKUP_JSON_MAX_BYTES = 50 * 1024 * 1024;
export const BACKUP_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const BACKUP_ARCHIVE_MAX_BYTES = 2 * 1024 * 1024 * 1024;
export const BACKUP_MAX_COMPRESSION_RATIO = 100;

export interface BackupZipEntrySize {
  name: string;
  /** 压缩后字节。0 且未压缩大于 0 视为无限压缩比。 */
  compressed: number;
  uncompressed: number;
}

function isByteCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/**
 * 在解压之前用中央目录里的大小拒绝炸弹和超限文件。
 * 压缩比按未压缩 / 压缩，大于 100 才拒绝。正好 100 可以通过。
 * `backup.json` 单独按 50MB，其余每个条目按 20MB。全体未压缩之和不超过 2GB。
 * 这些上限都按「这个文件无法读取，不是回首的备份」。
 */
export function backupZipSizeError(entries: readonly BackupZipEntrySize[]): BackupFailure | null {
  let total = 0;
  for (const entry of entries) {
    if (!isByteCount(entry.compressed) || !isByteCount(entry.uncompressed)) return fail('unreadable');
    if (entry.uncompressed > entry.compressed * BACKUP_MAX_COMPRESSION_RATIO) return fail('unreadable');
    total += entry.uncompressed;
    if (total > BACKUP_ARCHIVE_MAX_BYTES) return fail('unreadable');
    const name = entry.name.replaceAll('\\', '/');
    if (name === 'backup.json') {
      if (entry.uncompressed > BACKUP_JSON_MAX_BYTES) return fail('unreadable');
    } else if (entry.uncompressed > BACKUP_IMAGE_MAX_BYTES) {
      return fail('unreadable');
    }
  }
  return null;
}

/** 从文件名读出 UTC 时间，不读文件内容。 */
export function autoBackupInstant(name: string): number | null {
  const parsed = parseAutoBackupName(name);
  if (!parsed) return null;
  const match = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})Z$/.exec(parsed.stamp);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6]));
}
