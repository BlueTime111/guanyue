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
