/** 时间线作品名链接：短名称也要有至少 48dp 的点击区。 */
export const WORK_NAME_MIN = 48;

/**
 * 点击区就是 Pressable 自己的布局框，不靠 hitSlop。
 * 安卓会丢掉父级边界外的 hitSlop，作品名又贴着父级上沿和左沿，下沿还会被后面的笔记抢走。
 */
export function workNameBox(): { minWidth: number; minHeight: number } {
  return { minWidth: WORK_NAME_MIN, minHeight: WORK_NAME_MIN };
}

/** 文字比 48 更宽或更高时，点击区跟着文字走，否则就是 48×48。 */
export function workNameTouchSize(textWidth: number, textHeight: number): { width: number; height: number } {
  const box = workNameBox();
  return {
    width: Math.max(textWidth, box.minWidth),
    height: Math.max(textHeight, box.minHeight),
  };
}

/** 「展开 / 收起」行高 13/20。票根正文下内边距是 11（TicketCard record）。 */
export const FOLD_LINE_HEIGHT = 20;
export const RECORD_BODY_PADDING_BOTTOM = 11;
export const FOLD_HIT_MIN = 48;
/** 笔记正文到「展开」字的可见间距。 */
export const FOLD_VISUAL_GAP = 2;

/**
 * 按钮边框盒自己就是 ≥48 的点击区，不靠 hitSlop。
 * 多出来的高度：先用正文已有的 11 下内边距，剩下的叠进笔记里。
 * 负 margin 把可见字距保持在 2，父级再用同样的下内边距把盒子兜住，避免被票根 overflow:hidden 裁掉。
 */
export function foldToggleBox(lineHeight = FOLD_LINE_HEIGHT): {
  minWidth: number;
  minHeight: number;
  paddingTop: number;
  paddingBottom: number;
  marginTop: number;
  marginBottom: number;
  parentPaddingBottom: number;
  parentMarginBottom: number;
} {
  const roomBelow = Math.min(RECORD_BODY_PADDING_BOTTOM, Math.max(0, FOLD_HIT_MIN - lineHeight));
  const roomAbove = Math.max(0, FOLD_HIT_MIN - lineHeight - roomBelow);
  return {
    minWidth: FOLD_HIT_MIN,
    minHeight: roomAbove + lineHeight + roomBelow,
    paddingTop: roomAbove,
    paddingBottom: roomBelow,
    marginTop: FOLD_VISUAL_GAP - roomAbove,
    marginBottom: -roomBelow,
    parentPaddingBottom: roomBelow,
    parentMarginBottom: -roomBelow,
  };
}

/**
 * 以笔记正文上沿为 0，算出「展开 / 收起」边框盒。
 * insideParent：整块都在 FoldingNote 边框内。
 * insideCard：下沿没有伸出票根正文下内边距，不会被卡片 overflow:hidden 裁掉。
 */
export function foldToggleTouchRect(lineHeight: number, noteHeight: number): {
  top: number;
  bottom: number;
  height: number;
  width: number;
  visualGap: number;
  insideParent: boolean;
  insideCard: boolean;
} {
  const box = foldToggleBox(lineHeight);
  const top = noteHeight + box.marginTop;
  const height = box.minHeight;
  const bottom = top + height;
  const parentBorderBottom = noteHeight + FOLD_VISUAL_GAP + lineHeight + box.parentPaddingBottom;
  const visualGap = box.marginTop + box.paddingTop;
  const insideParent = top >= 0 && bottom <= parentBorderBottom + 0.01;
  return {
    top,
    bottom,
    height,
    width: box.minWidth,
    visualGap,
    insideParent,
    insideCard: insideParent && box.paddingBottom <= RECORD_BODY_PADDING_BOTTOM,
  };
}
