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

/** 今年邮戳日期 12。往年日期行小一档，才能在 1× 的 58 环里放下「12月30日」。 */
export const POSTMARK_DATE_FONT = 12;
export const POSTMARK_PREVIOUS_DATE_FONT = POSTMARK_DATE_FONT - 1;
export const POSTMARK_MAX_FONT_MULTIPLIER = 1.15;
export const POSTMARK_MIN_FONT_SCALE = 0.8;

export const APP_BAR_BASE = 52;
export const TAB_ROW_BASE = 64;
export const SECTION_HEADER_BASE = 34;

/** 页头、导航等结构高度。k 停在 1.3，不跟着更大的系统字号继续长。 */
export function structuralSize(base: number, fontScale: number): number {
  return Math.round(base * ticketScale(fontScale) * 100) / 100;
}

/**
 * 纸线行距这类结构行高停在 1.3。
 * 原生 Text 会再乘一次系统字号，所以先除掉这个倍数，避免叠乘。
 */
export function cappedTextLineHeight(base: number, fontScale: number, platformScalesText: boolean): number {
  const target = base * ticketScale(fontScale);
  if (!platformScalesText) return target;
  const safe = fontScale > 0 ? fontScale : 1;
  return target / safe;
}

/** 1× 为 58，1.3× 为 66。26.67 来自 SPEC，结果取到 0.01。 */
export function postmarkDiameter(fontScale: number): number {
  const scale = ticketScale(fontScale);
  return Math.round((58 + (scale - 1) * 26.67) * 100) / 100;
}
