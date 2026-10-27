import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX } from '@/image';

/** 分享图四周外圈。票根画在里面，凹口露出这层颜色。 */
export const SHARE_OUTER_PX = 32;
export const SHARE_TICKET_RADIUS = 24;
export const SHARE_NOTCH_RADIUS = 30;

/** 撕线上的 44 个点。第 i 个圆心 x = margin + i×936/43，默认 margin 72 时首尾是 72 和 1008。 */
export function sharePerforationXs(margin: number, count = 44): number[] {
  return Array.from({ length: count }, (_, index) => margin + (index * SHARE_IMAGE_WIDTH_PX) / (count - 1));
}

/** 2px 描边居中，半宽 1。 */
const STROKE_HALF = 1;

export interface ShareInk {
  mat: string;
  edge: string;
  bg: string;
}

/**
 * 票根闭合轮廓。四角圆角 24，撕线两端各一个向内的半圆凹口。
 * 直边在凹口处断开，描边顺着弧走，不补直径上的弦。
 */
export function shareTicketOutline(height: number, tearY: number): string {
  const left = SHARE_OUTER_PX;
  const right = SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX;
  const top = SHARE_OUTER_PX;
  const bottom = height - SHARE_OUTER_PX;
  const corner = SHARE_TICKET_RADIUS;
  const notch = SHARE_NOTCH_RADIUS;
  return [
    `M ${left + corner} ${top}`,
    `L ${right - corner} ${top}`,
    `A ${corner} ${corner} 0 0 1 ${right} ${top + corner}`,
    `L ${right} ${tearY - notch}`,
    `A ${notch} ${notch} 0 0 0 ${right} ${tearY + notch}`,
    `L ${right} ${bottom - corner}`,
    `A ${corner} ${corner} 0 0 1 ${right - corner} ${bottom}`,
    `L ${left + corner} ${bottom}`,
    `A ${corner} ${corner} 0 0 1 ${left} ${bottom - corner}`,
    `L ${left} ${tearY + notch}`,
    `A ${notch} ${notch} 0 0 0 ${left} ${tearY - notch}`,
    `L ${left} ${top + corner}`,
    `A ${corner} ${corner} 0 0 1 ${left + corner} ${top}`,
    'Z',
  ].join(' ');
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** 圆角矩形有符号距离。负值在内部。 */
function sdRoundedBox(px: number, py: number, halfW: number, halfH: number, radius: number): number {
  const qx = Math.abs(px) - halfW + radius;
  const qy = Math.abs(py) - halfH + radius;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
}

function nearNotchArc(x: number, y: number, originX: number, tearY: number, inward: 1 | -1): boolean {
  const dx = x - originX;
  const dy = y - tearY;
  if (inward * dx < -STROKE_HALF) return false;
  if (Math.abs(dy) > SHARE_NOTCH_RADIUS + STROKE_HALF) return false;
  return Math.abs(Math.hypot(dx, dy) - SHARE_NOTCH_RADIUS) <= STROKE_HALF;
}

function insideNotch(x: number, y: number, originX: number, tearY: number, inward: 1 | -1): boolean {
  const dx = x - originX;
  const dy = y - tearY;
  if (inward * dx < 0) return false;
  return dx * dx + dy * dy <= SHARE_NOTCH_RADIUS * SHARE_NOTCH_RADIUS;
}

/** 缺口直径上被拿掉的直边，含描边伸到卡片外的那半像素。这里露外圈，不留横线。 */
function onOpenChord(x: number, y: number, originX: number, tearY: number, inward: 1 | -1): boolean {
  const dx = inward * (x - originX);
  if (dx > STROKE_HALF || dx < -STROKE_HALF) return false;
  return Math.abs(y - tearY) < SHARE_NOTCH_RADIUS;
}

/** 分享画布上这个点的不透明颜色。凹口里是外圈，描边在轮廓上，票根里是 bg。 */
export function shareCanvasInk(
  x: number,
  y: number,
  height: number,
  tearY: number,
  ink: ShareInk,
): { r: number; g: number; b: number; a: number } {
  const left = SHARE_OUTER_PX;
  const right = SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX;
  const top = SHARE_OUTER_PX;
  const bottom = height - SHARE_OUTER_PX;
  const sd = sdRoundedBox(x - (left + right) / 2, y - (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, SHARE_TICKET_RADIUS);
  const mat = hexRgb(ink.mat);
  const edge = hexRgb(ink.edge);
  const bg = hexRgb(ink.bg);
  const pick = (rgb: [number, number, number]) => ({ r: rgb[0], g: rgb[1], b: rgb[2], a: 255 });
  if (nearNotchArc(x, y, left, tearY, 1) || nearNotchArc(x, y, right, tearY, -1)) return pick(edge);
  if (insideNotch(x, y, left, tearY, 1) || insideNotch(x, y, right, tearY, -1)) return pick(mat);
  if (onOpenChord(x, y, left, tearY, 1) || onOpenChord(x, y, right, tearY, -1)) return pick(mat);
  if (Math.abs(sd) <= STROKE_HALF) return pick(edge);
  if (sd < 0) return pick(bg);
  return pick(mat);
}
