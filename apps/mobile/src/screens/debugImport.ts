import { File, Paths } from 'expo-file-system';

import type { DraftImage } from '@/image';
import { storePickedStill } from '@/images/pick';

/** 正式包恒为空。开发版把缓存里的一张静图走选图写入，不打开系统选图器。 */
export async function debugImportCachedStills(name: string | null | undefined): Promise<DraftImage[]> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return [];
  if (typeof name !== 'string' || name.length === 0 || name.includes('/') || name.includes('..')) return [];
  const file = new File(Paths.cache, name);
  if (!file.exists) return [];
  return [await storePickedStill(file.uri, 0, 0)];
}
