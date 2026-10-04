/** 后段（类型 +「记录了一次」）放得下前段最后一行剩余宽度时才接在同一行。 */
export function tailFitsInline(lastLineWidth: number, gap: number, tailWidth: number, available: number): boolean {
  return lastLineWidth + gap + tailWidth <= available + 0.5;
}

/** 「›」两侧各一个不换行空格，避免箭头单独落在行首或行尾。 */
export const INLINE_CHEVRON = '\u00A0›\u00A0';

/** 「·」两侧各一个不换行空格，避免 ›· 粘在一起，也不在点号处断行。 */
export const INLINE_DOT = '\u00A0·\u00A0';

/** 同一行里的「› ·」：两侧都是不换行空格，中间只留一个。 */
export function inlineChevronDot(): string {
  return `\u00A0›${INLINE_DOT}`;
}

const JOINER = '\u2060';

/** 组内插入词连接符，避免「记录了一次」被拆开。 */
export function unbreakable(text: string): string {
  return Array.from(text).join(JOINER);
}
