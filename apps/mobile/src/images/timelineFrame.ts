import { PixelRatio } from 'react-native';

/**
 * 时间线图框比例下限。r = 宽 / 高。
 * 只改这一处。详情页和分享图仍用 §2.18 的 0.4。
 */
export const TIMELINE_ASPECT_MIN = 0.8;

/** 图框宽/高。r ≥ 下限时用原比例；更瘦则收到下限。 */
export function timelineFrameAspect(r: number): number {
  return Math.max(r, TIMELINE_ASPECT_MIN);
}

/** 图框高。r ≥ 下限时是原图高度；更瘦则停在列宽 / 下限。 */
export function frameHeight(colWidth: number, r: number): number {
  return colWidth / timelineFrameAspect(r);
}

/** r 小于下限时左右留 img-mat。等于下限铺满整宽，没有留白。 */
export function timelineSideMat(r: number): boolean {
  return r < TIMELINE_ASPECT_MIN;
}

/** 留白占框宽的比例。一边一份，左右对称。 */
export function timelineSideMatFraction(r: number): number {
  if (!timelineSideMat(r)) return 0;
  return (1 - r / TIMELINE_ASPECT_MIN) / 2;
}

/** 图在框里的比例。left/top/width/height 都是框的分数。 */
export type ContainRect = { left: number; top: number; width: number; height: number };

/**
 * contain：图比框更宽就上下留白，更瘦就左右留白。
 * imageAspect、frameAspect 都是宽/高。
 */
export function containFractions(imageAspect: number, frameAspect: number): ContainRect {
  if (!(imageAspect > 0) || !(frameAspect > 0) || !Number.isFinite(imageAspect) || !Number.isFinite(frameAspect)) {
    return { left: 0, top: 0, width: 1, height: 1 };
  }
  if (imageAspect >= frameAspect) {
    const height = frameAspect / imageAspect;
    return { left: 0, top: (1 - height) / 2, width: 1, height };
  }
  const width = imageAspect / frameAspect;
  return { left: (1 - width) / 2, top: 0, width, height: 1 };
}

/** 按设备像素取整。没有 PixelRatio 时退回整数 dp。左右或上下的边取整后相减，避免百分比出 1px 缝。 */
export function roundDevicePx(value: number): number {
  const round = PixelRatio?.roundToNearestPixel;
  return typeof round === 'function' ? round(value) : Math.round(value);
}

export function containPixels(imageAspect: number, frameWidth: number, frameHeight: number): ContainRect {
  if (!(frameWidth > 0) || !(frameHeight > 0)) return { left: 0, top: 0, width: 0, height: 0 };
  const fractions = containFractions(imageAspect, frameWidth / frameHeight);
  const left = roundDevicePx(fractions.left * frameWidth);
  const top = roundDevicePx(fractions.top * frameHeight);
  const right = roundDevicePx((fractions.left + fractions.width) * frameWidth);
  const bottom = roundDevicePx((fractions.top + fractions.height) * frameHeight);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
