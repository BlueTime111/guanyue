import { File, Paths } from 'expo-file-system';

import type { DraftImage } from '@/image';
import type { IntakeAsset } from '@/images/intake';
import { storePickedStill } from '@/images/pick';

/** 正式包恒为空。开发版把缓存里的一张静图走选图写入，不打开系统选图器。 */
export async function debugImportCachedStills(name: string | null | undefined): Promise<DraftImage[]> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return [];
  if (typeof name !== 'string' || name.length === 0 || name.includes('/') || name.includes('..')) return [];
  const file = new File(Paths.cache, name);
  if (!file.exists) return [];
  return [await storePickedStill(file.uri, 0, 0)];
}

/** 正式包恒为空。开发版只把缓存文件交给收图逻辑，页面先出占位格，写入还在进行。 */
export function debugStageCachedStills(spec: string | null | undefined): IntakeAsset[] {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return [];
  if (typeof spec !== 'string' || spec.length === 0) return [];
  const assets: IntakeAsset[] = [];
  for (const name of spec.split(',')) {
    if (!name || name.includes('/') || name.includes('..')) continue;
    const file = new File(Paths.cache, name);
    if (!file.exists) continue;
    assets.push({ uri: file.uri, width: 0, height: 0 });
  }
  return assets;
}
