/** 票根结构尺寸。k 把系统字号倍数夹在 1 和 1.3 之间。 */

export function ticketScale(fontScale: number): number {
  if (!Number.isFinite(fontScale)) return 1;
  return Math.min(1.3, Math.max(1, fontScale));
}

/** 记录票根 / 迷你票根的存根宽。1× 为 56，1.3× 为 62。 */
export function recordStubWidth(fontScale: number): number {
  return 36 + 20 * ticketScale(fontScale);
}

/** 列表票根存根宽，不随字号变。 */
export const LIST_STUB_WIDTH = 60;

export const TEAR_RADIUS = 7;
export const MINI_TEAR_RADIUS = 5;
export const LIST_TEAR_RADIUS = 6;

/** 打孔点直径 2，圆心间距 5。 */
export const PERFORATION_DIAMETER = 2;
export const PERFORATION_CENTER_SPACING = 5;

export const POSTMARK_ROTATION_DEG = -8;

/** 1× 为 58，1.3× 为 66。26.67 来自 SPEC，结果取到 0.01。 */
export function postmarkDiameter(fontScale: number): number {
  const scale = ticketScale(fontScale);
  return Math.round((58 + (scale - 1) * 26.67) * 100) / 100;
}
