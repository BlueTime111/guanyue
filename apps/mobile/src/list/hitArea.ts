/** 时间线作品名链接：短名称也要有至少 48dp 的点击区。 */
export const WORK_NAME_MIN = 48;

export function workNameHit(): {
  minWidth: number;
  hitSlop: { top: number; bottom: number; left: number; right: number };
} {
  return { minWidth: WORK_NAME_MIN, hitSlop: { top: 14, bottom: 14, left: 16, right: 16 } };
}

/** 文字本身很窄时，最小宽度和 hitSlop 仍让宽高达到 48。 */
export function workNameTouchSize(textWidth: number, textHeight: number): { width: number; height: number } {
  const hit = workNameHit();
  return {
    width: Math.max(textWidth, hit.minWidth) + hit.hitSlop.left + hit.hitSlop.right,
    height: textHeight + hit.hitSlop.top + hit.hitSlop.bottom,
  };
}

/** 「展开 / 收起」行高 13/20。票根正文下内边距是 11（TicketCard record）。 */
export const FOLD_LINE_HEIGHT = 20;
export const RECORD_BODY_PADDING_BOTTOM = 11;
export const FOLD_HIT_MIN = 48;

/**
 * 按钮本身不加上下 padding、也不设 minHeight。
 * 下沿 hitSlop 不超过正文已有的下内边距，其余补在上方，使行高 + 上下 hitSlop ≥ 48。
 * 安卓不把父级边界外的 hitSlop 送进来，所以父级要用等量 padding 包住这块，再用负 margin 叠回内边距，不增加票根高度。
 */
export function foldToggleHit(lineHeight = FOLD_LINE_HEIGHT): {
  marginTop: number;
  hitSlop: { top: number; bottom: number; left: number; right: number };
} {
  const bottom = RECORD_BODY_PADDING_BOTTOM;
  const top = Math.max(0, FOLD_HIT_MIN - lineHeight - bottom);
  return { marginTop: 2, hitSlop: { top, bottom, left: 12, right: 12 } };
}

export function foldToggleHitHeight(lineHeight = FOLD_LINE_HEIGHT): number {
  const hit = foldToggleHit(lineHeight);
  return lineHeight + hit.hitSlop.top + hit.hitSlop.bottom;
}
