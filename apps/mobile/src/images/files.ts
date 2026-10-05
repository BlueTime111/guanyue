import { Directory, File, Paths } from 'expo-file-system';

import { createId } from '@/lib/id';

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
  const match = /^images\/([A-Za-z0-9_-]+)\/([0-2])\.jpg$/.exec(path);
  if (!match?.[1] || !match[2]) throw new Error('图片路径无效');
  return `images/.incoming/${match[1]}-${match[2]}.jpg`;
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

export function tempImageRelative(): string {
  return `images/tmp/${createId()}.jpg`;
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
