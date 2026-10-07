/** 显示比例 r = 宽/高，夹在 3:4 和 2:1 之间。 */
export const ASPECT_MIN = 0.75;
export const ASPECT_MAX = 2;

/** 读不到宽高时按旧的 16:9 显示。 */
export const FALLBACK_IMAGE_WIDTH = 16;
export const FALLBACK_IMAGE_HEIGHT = 9;

export interface ImageSize {
  width: number;
  height: number;
}

export function fallbackImageSize(): ImageSize {
  return { width: FALLBACK_IMAGE_WIDTH, height: FALLBACK_IMAGE_HEIGHT };
}

/** 原图宽高比，超出 [0.75, 2] 的部分由界面 cover 居中裁掉。 */
export function clampAspect(width: number, height: number): number {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return FALLBACK_IMAGE_WIDTH / FALLBACK_IMAGE_HEIGHT;
  }
  const ratio = width / height;
  if (ratio < ASPECT_MIN) return ASPECT_MIN;
  if (ratio > ASPECT_MAX) return ASPECT_MAX;
  return ratio;
}
