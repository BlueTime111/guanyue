import type { SQLiteDatabase } from 'expo-sqlite';

import { insertEntry, saveEntryEdit } from '@/db/repository';
import { removedImagePaths, sameImageList, type ImageSize } from '@/image';
import { createId } from '@/lib/id';
import { copyRelative, removeImages, tempImageRelative } from '@/images/files';

/** 库已经写上，但删旧文件失败。调用方只提示，不把记录当成没保存。 */
export class EntryImageCleanupError extends Error {
  constructor() {
    super('cleanup');
    this.name = 'EntryImageCleanupError';
  }
}

const SAVED_NAME = /^images\/[A-Za-z0-9_-]+\/[A-Za-z0-9][A-Za-z0-9_-]*\.(jpg|png)$/;

/**
 * 还在用的旧图沿用原路径。新选的图一律换一个没人用过的文件名，
 * 避免盖住 `images/<id>/0.jpg` 之后，系统按 URI 继续画出旧图。
 */
export function planSavedImages(entryId: string, previous: readonly string[], draft: readonly string[]): string[] {
  const used = new Set<string>();
  return draft.map((path) => {
    const kept = previous.includes(path) && !path.startsWith('images/tmp/') && path.startsWith(`images/${entryId}/`) && SAVED_NAME.test(path) && !used.has(path);
    if (kept) {
      used.add(path);
      return path;
    }
    const ext = path.endsWith('.png') ? 'png' : 'jpg';
    let next = `images/${entryId}/${createId()}.${ext}`;
    while (used.has(next) || previous.includes(next)) next = `images/${entryId}/${createId()}.${ext}`;
    used.add(next);
    return next;
  });
}

async function publishFresh(sources: readonly string[], dests: readonly string[]): Promise<{ staged: string[]; published: string[] }> {
  const staged: string[] = [];
  const published: string[] = [];
  try {
    for (let index = 0; index < sources.length; index += 1) {
      const source = sources[index];
      const dest = dests[index];
      if (!source || !dest) continue;
      const temp = tempImageRelative();
      await copyRelative(source, temp);
      staged.push(temp);
      await copyRelative(temp, dest);
      published.push(dest);
    }
    return { staged, published };
  } catch (error) {
    await removeImages([...published, ...staged]);
    throw error;
  }
}

/**
 * 先把新图写到新路径，再改数据库，最后才删旧文件。
 * 中途失败时旧文件和 entry_images 都还在。
 */
export async function commitEntryImages(input: {
  db: SQLiteDatabase;
  entryId: string;
  workId: string;
  note: string;
  previous: readonly string[];
  draft: readonly string[];
  draftSizes?: readonly ImageSize[];
  updatedAt: number;
  recordedAt: number;
  exists: boolean;
  noteChanged: boolean;
  imagesChanged: boolean;
}): Promise<void> {
  const imagesChanged = input.imagesChanged && !sameImageList(input.previous, input.draft);
  const finals = imagesChanged ? planSavedImages(input.entryId, input.previous, input.draft) : input.draft.slice();
  let staged: string[] = [];
  let published: string[] = [];
  try {
    if (imagesChanged) {
      const sources: string[] = [];
      const dests: string[] = [];
      input.draft.forEach((source, index) => {
        const dest = finals[index];
        if (dest && source !== dest) {
          sources.push(source);
          dests.push(dest);
        }
      });
      const written = await publishFresh(sources, dests);
      staged = written.staged;
      published = written.published;
    }
    if (!input.exists) {
      await insertEntry(input.db, {
        id: input.entryId,
        workId: input.workId,
        note: input.note,
        recordedAt: input.recordedAt,
        updatedAt: input.updatedAt,
        images: finals,
        imageSizes: input.draftSizes,
      });
    } else if (input.noteChanged || imagesChanged) {
      await saveEntryEdit(input.db, input.entryId, input.note, finals, input.updatedAt, input.draftSizes);
    }
  } catch (error) {
    await removeImages([...published, ...staged]);
    throw error;
  }
  if (!imagesChanged) return;
  try {
    await removeImages([
      ...removedImagePaths(input.previous, finals),
      ...input.draft.filter((path) => path.startsWith('images/tmp/') && !finals.includes(path)),
      ...staged,
    ]);
  } catch {
    throw new EntryImageCleanupError();
  }
}
