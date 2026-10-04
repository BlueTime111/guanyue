/** 时间线作品名链接：短名称也要有至少 48dp 的点击区。 */
export const WORK_NAME_MIN = 48;
/** 记录票根正文上内边距（TicketCard record）。点击区先把这 10 用满，不伸出卡片。 */
export const RECORD_BODY_PADDING_TOP = 10;
/**
 * 作品名文字底到正文顶。原来是 3，最多再多 6，硬上限 9。
 * 固定为 6：1 倍字号下「上内边距 10 + 行高 20 + 6」= 36，剩下的叠进正文，不再把间距拉开。
 */
export const WORK_NAME_VISUAL_GAP = 6;
export const WORK_NAME_MAX_GAP = 9;

export interface HitRect {
  top: number;
  bottom: number;
  height: number;
  width: number;
}

/**
 * y 与作品名文字同一坐标系（文字上沿为 textTop）。
 * 顶边吃掉 10 的上内边距；高度至少 48，不够的部分叠进正文第一行。
 * foldTop 有值且会相撞时，底边停在「展开 / 收起」上沿。
 */
export function workNameHitRect(
  textTop: number,
  textHeight: number,
  foldTop: number | null,
): { top: number; bottom: number; height: number; shrunk: boolean } {
  const top = textTop - RECORD_BODY_PADDING_TOP;
  const owned = RECORD_BODY_PADDING_TOP + textHeight + WORK_NAME_VISUAL_GAP;
  const desiredHeight = Math.max(WORK_NAME_MIN, owned);
  let bottom = top + desiredHeight;
  let shrunk = false;
  if (foldTop != null && bottom > foldTop) {
    bottom = foldTop;
    shrunk = true;
  }
  return { top, bottom, height: Math.max(0, bottom - top), shrunk };
}

/**
 * 正文 1、2、3 行没有「展开 / 收起」。超过 3 行才有，收起时正文只占 3 行。
 * 坐标 0 是作品名文字上沿。
 */
export function timelineHitBounds(input: {
  nameTextHeight: number;
  noteLineHeight: number;
  noteLines: number;
  expanded: boolean;
  columnWidth: number;
  foldLineHeight?: number;
}): {
  visualGap: number;
  owned: number;
  name: HitRect;
  fold: HitRect | null;
  shrunk: boolean;
  separated: boolean;
  insideCard: boolean;
} {
  const showFold = input.noteLines > 3;
  const visibleLines = showFold && !input.expanded ? 3 : input.noteLines;
  const noteStart = input.nameTextHeight + WORK_NAME_VISUAL_GAP;
  const noteHeight = visibleLines * input.noteLineHeight;
  let fold: HitRect | null = null;
  let foldTop: number | null = null;
  if (showFold) {
    const box = foldToggleBox(input.foldLineHeight ?? FOLD_LINE_HEIGHT);
    const top = noteStart + noteHeight + box.marginTop;
    foldTop = top;
    fold = { top, bottom: top + box.minHeight, height: box.minHeight, width: input.columnWidth };
  }
  const nameHit = workNameHitRect(0, input.nameTextHeight, foldTop);
  const name: HitRect = { ...nameHit, width: input.columnWidth };
  const separated = fold == null || name.bottom <= fold.top + 0.01;
  return {
    visualGap: WORK_NAME_VISUAL_GAP,
    owned: RECORD_BODY_PADDING_TOP + input.nameTextHeight + WORK_NAME_VISUAL_GAP,
    name,
    fold,
    shrunk: nameHit.shrunk,
    separated,
    insideCard: name.top >= -RECORD_BODY_PADDING_TOP - 0.01,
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
export function foldToggleTouchRect(lineHeight: number, noteHeight: number, columnWidth = FOLD_HIT_MIN): {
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
  const width = Math.max(columnWidth, box.minWidth);
  return {
    top,
    bottom,
    height,
    width,
    visualGap,
    insideParent,
    insideCard: insideParent && box.paddingBottom <= RECORD_BODY_PADDING_BOTTOM,
  };
}
