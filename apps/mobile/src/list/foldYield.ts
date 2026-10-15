export interface FoldLine {
  /** 这一行的原文。安卓硬换行时行尾带 `\n`，软折行没有。 */
  text?: string;
  chars: number;
}

/**
 * 右上角按钮只挡住第一行。软折行才在断点插一个换行；
 * 硬换行的行文本已经以 `\n` 结尾，再插一个会多出空行。
 * 不需要让开时返回 null。
 */
export function softBreakIndex(text: string, lines: readonly FoldLine[]): number | null {
  const first = lines[0];
  if (!first) return null;
  const lineText = first.text ?? '';
  if (lineText.length === 0 || lineText.endsWith('\n')) return null;
  const head = first.chars;
  if (head <= 0 || head >= text.length) return null;
  return head;
}

export function foldingDisplay(text: string, lines: readonly FoldLine[]): string {
  const head = softBreakIndex(text, lines);
  if (head == null) return text;
  return `${text.slice(0, head)}\n${text.slice(head)}`;
}

/** 第一行右侧留给 ⋯ 的空档。从第二行起不再留。 */
export const MORE_LINE_RESERVE = 36;

/** ⋯ 点击区边长。可以伸进上面那 36，也可以伸出文字栏。 */
export const MORE_HIT_SIZE = 44;

export const MORE_FLOAT_WIDTH = 28;
export const MORE_FLOAT_HEIGHT = 26;

/** 视觉仍是 28×26。点按范围补到 44×44。 */
export function moreFloatingHitSlop(): { top: number; bottom: number; left: number; right: number } {
  const extraW = MORE_HIT_SIZE - MORE_FLOAT_WIDTH;
  const extraH = MORE_HIT_SIZE - MORE_FLOAT_HEIGHT;
  const left = extraW / 2;
  const top = extraH / 2;
  return { top, bottom: extraH - top, left, right: extraW - left };
}

/** 已经量过并插入让行之后，屏幕上的第一行。 */
export function reservedDisplay(text: string, head: number | null): string {
  if (head == null) return text;
  if (head >= text.length) return `${text}\n`;
  return `${text.slice(0, head)}\n${text.slice(head)}`;
}

function contentOf(lineText: string): string {
  return lineText.endsWith('\n') ? lineText.slice(0, -1) : lineText;
}

/** 代理对不能从中间切开。切不开时退回 0，调用方就不要插空行。 */
function snapHead(text: string, keep: number): number {
  if (keep <= 0 || keep >= text.length) return keep;
  const before = text.charCodeAt(keep - 1);
  const after = text.charCodeAt(keep);
  if (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) return keep - 1;
  return keep;
}

/**
 * 这一行比 limit 宽时，返回应留在第一行的字数。
 * 字数等于 text.length 表示正文刚好，把后面嵌着的箭头换到下一行。
 * 放得下、或只能剩空行时返回 null。
 */
export function firstLineCut(text: string, lineText: string, lineWidth: number, limit: number): number | null {
  if (!(lineWidth > limit) || limit <= 0 || text.length === 0) return null;
  const content = contentOf(lineText);
  if (content.length === 0 || lineWidth <= 0) return null;
  let keep = Math.floor((limit * content.length) / lineWidth);
  if (keep < 1) keep = 1;
  if (keep > text.length) keep = text.length;
  keep = snapHead(text, keep);
  if (keep < 1) return null;
  if (keep >= text.length) return content.length > text.length ? text.length : null;
  return keep;
}

/**
 * 只认当前画出来的那一行，丢掉更早一次满宽测量。
 * 还没插入让行时，满宽第一行是原文的前缀（箭头算在行尾）。
 */
export function acceptsMeasuredLine(display: string, lineText: string): boolean {
  const content = contentOf(lineText);
  if (content.length === 0) return false;
  const shown = display.split('\n')[0] ?? '';
  if (content === shown) return true;
  if (display.includes('\n')) return false;
  return display.startsWith(content) || content.startsWith(display);
}

export function headFromVisible(text: string, display: string, lineText: string, lineWidth: number, limit: number): number | null {
  if (!acceptsMeasuredLine(display, lineText)) return null;
  return firstLineCut(text, lineText, lineWidth, limit);
}

/**
 * 窄容器里实际折出来的第一行。返回应留在第一行的字数。
 * 整段都在这一行（后面只是箭头）时返回 null，调用方不要再拆。
 */
export function leadingHead(text: string, lineText: string): number | null {
  const content = contentOf(lineText);
  if (!content || !text) return null;
  if (text.startsWith(content)) {
    const keep = snapHead(text, content.length);
    if (keep < 1 || keep >= text.length) return null;
    return keep;
  }
  return null;
}
