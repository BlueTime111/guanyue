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
