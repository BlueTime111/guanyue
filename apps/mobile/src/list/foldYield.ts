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
