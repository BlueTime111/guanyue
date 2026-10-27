import type { DraftImage } from '@/image';

/** 模拟器打不开系统选图器时，用这三张已经放进应用目录的图走同一套草稿缩略图。 */
export const DEBUG_SEED_IMAGES: readonly DraftImage[] = [
  { path: 'images/debug/land.jpg', width: 800, height: 600 },
  { path: 'images/debug/sq.jpg', width: 800, height: 800 },
  { path: 'images/debug/port.jpg', width: 750, height: 1000 },
];

/** 正式包恒为空。只给新建记录用，编辑已有记录不走这里。 */
export function debugSeedImages(count: number | null | undefined): DraftImage[] {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return [];
  if (typeof count !== 'number' || !Number.isFinite(count)) return [];
  const n = Math.floor(count);
  if (n <= 0) return [];
  return DEBUG_SEED_IMAGES.slice(0, Math.min(DEBUG_SEED_IMAGES.length, n)).map((item) => ({ ...item }));
}
