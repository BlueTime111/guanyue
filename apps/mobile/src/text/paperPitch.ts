import { ticketScale } from '@guanyue/shared';

/**
 * 信纸横线在量到真实行高之前的间距。
 * 按设计行高乘结构倍数，不除 fontScale。除完再当 dp 用，横线会比系统放大后的字矮一截。
 */
export function paperLineFallback(base: number, fontScale: number): number {
  return base * ticketScale(fontScale);
}

/** 纸高必须盖住这么多行实测行高，不能用除过字号的样式行高。 */
export function paperBlockHeight(linePitch: number, rows: number): number {
  return linePitch * rows;
}
