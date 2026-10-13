/** 票根闭合轮廓。直边在缺口处断开，描边顺着半圆弧走进卡片，不补直径上的弦。 */

export const ADMISSION_NOTCH_RADIUS = 8;
export const ADMISSION_CORNER = 14;

export const EMPTY_TICKET = { width: 96, height: 64, stub: 32, radius: 6, corner: 8, stroke: 1.5 };

/** 空状态线描的打孔：存根分界线上竖排 4 个，间距与票根打孔相同。 */
export const EMPTY_TICKET_DOTS = 4;

export function emptyTicketPerforation(spacing = 5): { x: number; y: number }[] {
  const span = (EMPTY_TICKET_DOTS - 1) * spacing;
  const start = (EMPTY_TICKET.height - span) / 2;
  return Array.from({ length: EMPTY_TICKET_DOTS }, (_, index) => ({
    x: EMPTY_TICKET.stub,
    y: start + index * spacing,
  }));
}

export interface OutlineNotch {
  edge: 'top' | 'bottom' | 'left' | 'right';
  /** 顶边和底边是圆心 x，左边和右边是圆心 y。 */
  at: number;
  radius: number;
}

export interface OutlineInk {
  bg: string;
  fill: string | null;
  stroke: string;
  strokeWidth: number;
}

function sdRoundedBox(px: number, py: number, halfW: number, halfH: number, radius: number): number {
  const qx = Math.abs(px) - halfW + radius;
  const qy = Math.abs(py) - halfH + radius;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - radius;
}

/** 上下缺口。圆心在顶边和底边的 notchX 上，弧向卡片内。 */
export function ticketOutline(width: number, height: number, notchX: number, radius: number, corner: number): string {
  const r = radius;
  const c = corner;
  return [
    `M ${c} 0`,
    `L ${notchX - r} 0`,
    `A ${r} ${r} 0 0 0 ${notchX + r} 0`,
    `L ${width - c} 0`,
    `A ${c} ${c} 0 0 1 ${width} ${c}`,
    `L ${width} ${height - c}`,
    `A ${c} ${c} 0 0 1 ${width - c} ${height}`,
    `L ${notchX + r} ${height}`,
    `A ${r} ${r} 0 0 0 ${notchX - r} ${height}`,
    `L ${c} ${height}`,
    `A ${c} ${c} 0 0 1 0 ${height - c}`,
    `L 0 ${c}`,
    `A ${c} ${c} 0 0 1 ${c} 0`,
    'Z',
  ].join(' ');
}

/** 左右缺口。圆心在左右边上的 notchY，弧向卡片内。入场券横向打孔用这个。 */
export function sideNotchOutline(width: number, height: number, notchY: number, radius: number, corner: number): string {
  const r = radius;
  const c = corner;
  return [
    `M ${c} 0`,
    `L ${width - c} 0`,
    `A ${c} ${c} 0 0 1 ${width} ${c}`,
    `L ${width} ${notchY - r}`,
    `A ${r} ${r} 0 0 0 ${width} ${notchY + r}`,
    `L ${width} ${height - c}`,
    `A ${c} ${c} 0 0 1 ${width - c} ${height}`,
    `L ${c} ${height}`,
    `A ${c} ${c} 0 0 1 0 ${height - c}`,
    `L 0 ${notchY + r}`,
    `A ${r} ${r} 0 0 0 0 ${notchY - r}`,
    `L 0 ${c}`,
    `A ${c} ${c} 0 0 1 ${c} 0`,
    'Z',
  ].join(' ');
}

function inNotch(x: number, y: number, notch: OutlineNotch, width: number, height: number): boolean {
  const r = notch.radius;
  if (notch.edge === 'top' || notch.edge === 'bottom') {
    const cy = notch.edge === 'top' ? 0 : height;
    const dx = x - notch.at;
    const dy = y - cy;
    if (dx * dx + dy * dy > r * r) return false;
    return notch.edge === 'top' ? dy >= 0 : dy <= 0;
  }
  const cx = notch.edge === 'left' ? 0 : width;
  const dx = x - cx;
  const dy = y - notch.at;
  if (dx * dx + dy * dy > r * r) return false;
  return notch.edge === 'left' ? dx >= 0 : dx <= 0;
}

function nearNotchArc(x: number, y: number, notch: OutlineNotch, width: number, height: number, half: number): boolean {
  const r = notch.radius;
  const cx = notch.edge === 'left' ? 0 : notch.edge === 'right' ? width : notch.at;
  const cy = notch.edge === 'top' ? 0 : notch.edge === 'bottom' ? height : notch.at;
  const dx = x - cx;
  const dy = y - cy;
  if (Math.abs(Math.hypot(dx, dy) - r) > half) return false;
  if (notch.edge === 'top') return dy >= -half;
  if (notch.edge === 'bottom') return dy <= half;
  if (notch.edge === 'left') return dx >= -half;
  return dx <= half;
}

function onRemovedChord(x: number, y: number, notch: OutlineNotch, width: number, height: number, half: number): boolean {
  const r = notch.radius;
  if (notch.edge === 'top') return y <= half && Math.abs(x - notch.at) < r - half;
  if (notch.edge === 'bottom') return y >= height - half && Math.abs(x - notch.at) < r - half;
  if (notch.edge === 'left') return x <= half && Math.abs(y - notch.at) < r - half;
  return x >= width - half && Math.abs(y - notch.at) < r - half;
}

/** 这个点是页面底、卡片填色，还是描边。描边盖住填色。线描插画 fill 为 null，内部也是页面底。 */
export function outlineInk(
  x: number,
  y: number,
  width: number,
  height: number,
  corner: number,
  notches: readonly OutlineNotch[],
  ink: OutlineInk,
): string {
  const half = ink.strokeWidth / 2;
  if (notches.some((notch) => nearNotchArc(x, y, notch, width, height, half))) return ink.stroke;
  if (notches.some((notch) => inNotch(x, y, notch, width, height))) return ink.bg;
  const sd = sdRoundedBox(x - width / 2, y - height / 2, width / 2, height / 2, corner);
  const chord = notches.some((notch) => onRemovedChord(x, y, notch, width, height, half));
  if (!chord && Math.abs(sd) <= half) return ink.stroke;
  if (sd < -half && ink.fill != null) return ink.fill;
  return ink.bg;
}

/**
 * 半圆弧的中点。两端距离必须正好是直径。
 * sweep 0 的中点在行进方向的逆时针一侧（屏幕坐标 y 向下）。
 */
export function semicircleMidpoint(x1: number, y1: number, x2: number, y2: number, sweep: 0 | 1): { x: number; y: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const radius = len / 2;
  const clockwiseX = dy / len;
  const clockwiseY = -dx / len;
  const sign = sweep === 1 ? 1 : -1;
  return { x: (x1 + x2) / 2 + sign * clockwiseX * radius, y: (y1 + y2) / 2 + sign * clockwiseY * radius };
}

export function notchCenter(notch: OutlineNotch, width: number, height: number): { x: number; y: number } {
  if (notch.edge === 'top') return { x: notch.at, y: 0 };
  if (notch.edge === 'bottom') return { x: notch.at, y: height };
  if (notch.edge === 'left') return { x: 0, y: notch.at };
  return { x: width, y: notch.at };
}
