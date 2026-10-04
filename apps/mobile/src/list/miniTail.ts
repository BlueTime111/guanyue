/** 后段（类型 +「记录了一次」）放得下前段最后一行剩余宽度时才接在同一行。 */
export function tailFitsInline(lastLineWidth: number, gap: number, tailWidth: number, available: number): boolean {
  return lastLineWidth + gap + tailWidth <= available + 0.5;
}

const JOINER = '\u2060';

/** 组内插入词连接符，避免「记录了一次」被拆开。 */
export function unbreakable(text: string): string {
  return Array.from(text).join(JOINER);
}
