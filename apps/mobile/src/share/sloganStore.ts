import { DEFAULT_SHARE_SLOGAN, saveSlogan } from '@guanyue/shared';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getMeta, setMeta } from '@/db/repository';
import { useDataSignal } from '@/db/signal';

export const SHARE_SLOGAN_META_KEY = 'shareSlogan';

let liveSlogan: string | null = null;
let liveRevision = 0;
const liveListeners = new Set<() => void>();

/** 分享预览立刻用这份内存值。写入数据库可以晚一点，而且不必广播整页刷新。 */
export function publishShareSlogan(value: string): string {
  const saved = saveSlogan(value);
  if (liveSlogan === saved) return saved;
  liveSlogan = saved;
  liveRevision += 1;
  for (const listener of liveListeners) listener();
  return saved;
}

export function subscribeShareSlogan(listener: () => void): () => void {
  liveListeners.add(listener);
  return () => {
    liveListeners.delete(listener);
  };
}

/** 没存过用「拾忆」。存过空字符串就只显示「回首」。 */
export async function readShareSlogan(db: SQLiteDatabase): Promise<string> {
  const stored = await getMeta(db, SHARE_SLOGAN_META_KEY);
  if (stored == null) return DEFAULT_SHARE_SLOGAN;
  return saveSlogan(stored);
}

/**
 * 写入 app_meta。notify 默认 false。
 * setMeta 自己的第 5 个参数默认是 true，会调用 notifyChanged()，设置页因此整页重读备份列表。
 * 落款预览走 publishShareSlogan，不靠这次广播。
 */
export async function writeShareSlogan(db: SQLiteDatabase, value: string, updatedAt: number, notify = false): Promise<string> {
  const saved = publishShareSlogan(value);
  await setMeta(db, SHARE_SLOGAN_META_KEY, saved, updatedAt, notify);
  return saved;
}

/** 设置里一改，分享预览跟着变。数据库还没读到时先用默认或内存里的最新值。 */
export function useShareSlogan(): string {
  const db = useSQLiteContext();
  const signal = useDataSignal();
  const [slogan, setSlogan] = useState(liveSlogan ?? DEFAULT_SHARE_SLOGAN);
  useEffect(() => subscribeShareSlogan(() => {
    if (liveSlogan != null) setSlogan(liveSlogan);
  }), []);
  useEffect(() => {
    const started = liveRevision;
    let cancel = false;
    readShareSlogan(db).then((value) => {
      if (cancel || liveRevision !== started) return;
      liveSlogan = value;
      setSlogan(value);
    });
    return () => {
      cancel = true;
    };
  }, [db, signal]);
  return slogan;
}
