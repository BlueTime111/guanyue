import { Directory, File, Paths } from 'expo-file-system';

import { createId } from '@/lib/id';
import { jpegPixelSize } from '@/images/pixels';
import { isShareTempFileName, startupImageDeletes } from '@/images/sweepPlan';

function partsOf(relative: string): string[] {
  return relative.split('/').filter((part) => part.length > 0 && part !== '.' && part !== '..');
}

export function imageFile(relative: string): File {
  const parts = partsOf(relative);
  const name = parts.pop();
  if (!name) throw new Error('图片路径无效');
  const dir = new Directory(Paths.document, ...parts);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, name);
}

export function imageUri(relative: string): string {
  return imageFile(relative).uri;
}

/** 展示用，不在渲染时创建目录。 */
export function imageDisplayUri(relative: string): string {
  const base = Paths.document.uri;
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}${relative}`;
}

export function incomingRelative(path: string): string {
  const match = /^images\/([A-Za-z0-9_-]+)\/([A-Za-z0-9][A-Za-z0-9_-]*)\.(jpg|png)$/.exec(path);
  if (!match?.[1] || !match[2] || !match[3]) throw new Error('图片路径无效');
  return `images/.incoming/${match[1]}-${match[2]}.${match[3]}`;
}

/** 先复制到临时文件，避免在数据库提交前覆盖已经落盘的主图。 */
export async function stageCopies(sources: readonly string[]): Promise<string[]> {
  const staged: string[] = [];
  try {
    for (const source of sources) {
      const dest = tempImageRelative();
      await copyRelative(source, dest);
      staged.push(dest);
    }
    return staged;
  } catch (error) {
    await removeImages(staged);
    throw error;
  }
}

export async function publishStaged(finals: readonly string[], staged: readonly string[]): Promise<void> {
  for (let index = 0; index < staged.length; index += 1) {
    const source = staged[index];
    const dest = finals[index];
    if (!source || !dest) continue;
    await copyRelative(source, dest);
  }
}

export async function stageIncoming(files: Readonly<Record<string, Uint8Array>>): Promise<void> {
  const written: string[] = [];
  try {
    for (const [path, bytes] of Object.entries(files)) {
      const relative = incomingRelative(path);
      await writeImageBytes(relative, bytes);
      written.push(relative);
    }
  } catch (error) {
    await removeImages(written);
    throw error;
  }
}

export async function promoteIncoming(paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    await copyRelative(incomingRelative(path), path);
  }
}

export async function clearIncoming(paths: readonly string[]): Promise<void> {
  await removeImages(paths.map((path) => incomingRelative(path)));
}

export async function readEntryImageFiles(entries: readonly { images: readonly string[] }[]): Promise<Record<string, Uint8Array> | null> {
  const files: Record<string, Uint8Array> = {};
  for (const entry of entries) {
    for (const path of entry.images) {
      const bytes = await readImageBytes(path);
      if (!bytes) return null;
      files[path] = bytes;
    }
  }
  return files;
}

export function tempImageRelative(ext: 'jpg' | 'png' = 'jpg'): string {
  return `images/tmp/${createId()}.${ext}`;
}

export function savedImageRelative(entryId: string, index: number): string {
  return `images/${entryId}/${index}.jpg`;
}

export async function writeImageBytes(relative: string, bytes: Uint8Array): Promise<void> {
  const file = imageFile(relative);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
}

export async function readImageBytes(relative: string): Promise<Uint8Array | null> {
  const file = imageFile(relative);
  if (!file.exists) return null;
  return file.bytes();
}

/** 启动补宽高先读这一段。SOF 一般就在文件头里。 */
export const JPEG_PROBE_BYTES = 65536;

/** 前 64KB 找不到 SOF 时，再把窗口扩到这里。 */
export const JPEG_HEADER_BYTES = 262144;

export function clipJpegHeader(bytes: Uint8Array, limit = JPEG_HEADER_BYTES): Uint8Array {
  if (bytes.byteLength <= limit) return bytes;
  return bytes.subarray(0, limit);
}

/** 先读 64KB。找不到 SOF 再从当前偏移继续读到 256KB。 */
export function readJpegHeaderWindow(read: (length: number) => Uint8Array): Uint8Array {
  const first = read(JPEG_PROBE_BYTES);
  if (jpegPixelSize(first)) return first;
  if (first.byteLength >= JPEG_HEADER_BYTES) return clipJpegHeader(first);
  const rest = read(JPEG_HEADER_BYTES - first.byteLength);
  if (rest.byteLength === 0) return first;
  const combined = new Uint8Array(first.byteLength + rest.byteLength);
  combined.set(first, 0);
  combined.set(rest, first.byteLength);
  return clipJpegHeader(combined);
}

export async function readImageHeader(relative: string): Promise<Uint8Array | null> {
  const file = imageFile(relative);
  if (!file.exists) return null;
  const handle = file.open();
  try {
    return readJpegHeaderWindow((length) => handle.readBytes(length));
  } finally {
    handle.close();
  }
}

export async function copyUriToRelative(uri: string, relative: string): Promise<void> {
  const dest = imageFile(relative);
  if (dest.exists) dest.delete();
  const source = new File(uri);
  await source.copy(dest);
}

export async function copyRelative(from: string, to: string): Promise<void> {
  if (from === to) return;
  const dest = imageFile(to);
  if (dest.exists) dest.delete();
  await imageFile(from).copy(dest);
}

function baseName(uri: string): string {
  const trimmed = uri.replace(/\/+$/, '');
  const cut = trimmed.lastIndexOf('/');
  const raw = cut >= 0 ? trimmed.slice(cut + 1) : trimmed;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function listEntries(dir: Directory): (Directory | File)[] {
  try {
    if (!dir.exists) return [];
    return dir.list();
  } catch {
    return [];
  }
}

function deleteEntry(entry: Directory | File): void {
  try {
    if (entry.exists) entry.delete();
  } catch {
    // 单个文件删不掉不挡住启动，也不挡住下一次分享。
  }
}

/** 生成新的分享图之前，清掉上一次留在缓存根目录的分享图。子目录由预览按自己的地址删。 */
export function clearShareTemps(): void {
  const cache = new Directory(Paths.cache);
  for (const entry of listEntries(cache)) {
    if (entry instanceof Directory) continue;
    if (!isShareTempFileName(baseName(entry.uri))) continue;
    deleteEntry(entry);
  }
}

/** 冷启动清掉每一代分享图的临时目录。名字以 share- 开头。 */
function clearShareCacheDirs(): void {
  const cache = new Directory(Paths.cache);
  for (const entry of listEntries(cache)) {
    if (!(entry instanceof Directory)) continue;
    if (!baseName(entry.uri).startsWith('share-')) continue;
    deleteEntry(entry);
  }
}

/**
 * 迁移成功之后调用。正式目录里没有记录引用的文件删掉，选图临时目录清空，分享临时图也清。
 * 单个文件失败不影响其余文件，也不把启动变成失败。
 */
export async function sweepStartupImages(referenced: readonly string[]): Promise<void> {
  const keep = new Set(referenced);
  const root = new Directory(Paths.document, 'images');
  const onDisk: string[] = [];
  const files = new Map<string, File>();
  for (const entry of listEntries(root)) {
    const name = baseName(entry.uri);
    if (!(entry instanceof Directory)) {
      const relative = `images/${name}`;
      onDisk.push(relative);
      files.set(relative, entry);
      continue;
    }
    if (name === '.incoming') continue;
    for (const child of listEntries(entry)) {
      if (child instanceof Directory) continue;
      const relative = `images/${name}/${baseName(child.uri)}`;
      onDisk.push(relative);
      files.set(relative, child);
    }
  }
  for (const relative of startupImageDeletes(onDisk, keep)) {
    const file = files.get(relative);
    if (file) deleteEntry(file);
  }
  clearShareTemps();
  clearShareCacheDirs();
}

export async function removeImages(paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    try {
      const file = imageFile(path);
      if (file.exists) file.delete();
    } catch {
      // 库已经提交时，删不掉的文件下次保存再清。不把删文件失败变成数据回滚。
    }
  }
}
