/**
 * 信纸横线在量到真实行高之前的间距：设计行高乘系统字号倍数。
 * 不除 fontScale，也不夹在 1.3。Android 量到第一行之后改用实测高度。
 */
export function paperLineFallback(base: number, fontScale: number): number {
  const scale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  return base * scale;
}

/** 纸高必须盖住这么多行实测行高，不能用除过字号的样式行高。 */
export function paperBlockHeight(linePitch: number, rows: number): number {
  return linePitch * rows;
}

/** 记下这一刻的横线纸。空的时候 3 行，随正文变高，超过 10 行就在框里滚。 */
export const PAPER_MIN_ROWS = 3;
export const PAPER_MAX_ROWS = 10;

export function paperRowCount(contentLines: number): number {
  const lines = Number.isFinite(contentLines) && contentLines > 0 ? Math.floor(contentLines) : 1;
  return Math.min(PAPER_MAX_ROWS, Math.max(PAPER_MIN_ROWS, lines));
}
