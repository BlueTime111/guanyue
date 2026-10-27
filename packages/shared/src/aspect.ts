/** 图框最瘦的比例。更瘦的超长竖图收到这里，左右留边。横图不设上限。 */
export const ASPECT_MIN = 0.4;
/** 不再夹宽图。保留导出，避免旧引用断掉。 */
export const ASPECT_MAX = Number.POSITIVE_INFINITY;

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

/** 图框宽/高。r ≥ 0.4 时就是原图比例；更瘦则收到 0.4。读不到宽高时按 16:9。 */
export function clampAspect(width: number, height: number): number {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) {
    return FALLBACK_IMAGE_WIDTH / FALLBACK_IMAGE_HEIGHT;
  }
  const ratio = width / height;
  if (ratio < ASPECT_MIN) return ASPECT_MIN;
  return ratio;
}
