import { DEFAULT_SHARE_SLOGAN, saveSlogan } from '@guanyue/shared';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getMeta, setMeta } from '@/db/repository';
import { useDataSignal } from '@/db/signal';

export const SHARE_SLOGAN_META_KEY = 'shareSlogan';

/** 没存过用「拾忆」。存过空字符串就只显示「回首」。 */
export async function readShareSlogan(db: SQLiteDatabase): Promise<string> {
  const stored = await getMeta(db, SHARE_SLOGAN_META_KEY);
  if (stored == null) return DEFAULT_SHARE_SLOGAN;
  return saveSlogan(stored);
}

export async function writeShareSlogan(db: SQLiteDatabase, value: string, updatedAt: number): Promise<string> {
  const saved = saveSlogan(value);
  await setMeta(db, SHARE_SLOGAN_META_KEY, saved, updatedAt);
  return saved;
}

/** 设置里一改，分享预览跟着变。数据库还没读到时先用默认。 */
export function useShareSlogan(): string {
  const db = useSQLiteContext();
  const signal = useDataSignal();
  const [slogan, setSlogan] = useState(DEFAULT_SHARE_SLOGAN);
  useEffect(() => {
    let cancel = false;
    readShareSlogan(db).then((value) => {
      if (!cancel) setSlogan(value);
    });
    return () => {
      cancel = true;
    };
  }, [db, signal]);
  return slogan;
}
