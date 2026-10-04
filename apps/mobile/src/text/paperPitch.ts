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
