import { LIST_TEAR_RADIUS, MINI_TEAR_RADIUS, PERFORATION_CENTER_SPACING, TEAR_RADIUS } from '@guanyue/shared';

/**
 * 票根闭合轮廓。描边居中，所以矩形和圆角向内收半个线宽，否则视口会裁掉外面半条。
 * 缺口圆心仍放在外缘上，弧端点是这条内缩直线和圆的交点。弧向卡片内（sweep 0）。
 */

export const ADMISSION_NOTCH_RADIUS = 8;
export const ADMISSION_CORNER = 14;
export const ADMISSION_DOT_MARGIN = 16;

export const LIST_PERFORATION_INSET = LIST_TEAR_RADIUS + 3;
export const RECORD_PERFORATION_INSET = TEAR_RADIUS + 3;
export const MINI_PERFORATION_INSET = MINI_TEAR_RADIUS + 2;

function fmt(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/** 上下缺口。圆心在顶边和底边的 notchX 上。 */
export function ticketOutline(width: number, height: number, notchX: number, radius: number, corner: number, strokeWidth = 1): string {
  const inset = strokeWidth / 2;
  const c = corner - inset;
  const dx = Math.sqrt(Math.max(0, radius * radius - inset * inset));
  const top = inset;
  const bottom = height - inset;
  const left = inset;
  const right = width - inset;
  return [
    `M ${fmt(left + c)} ${fmt(top)}`,
    `L ${fmt(notchX - dx)} ${fmt(top)}`,
    `A ${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(notchX + dx)} ${fmt(top)}`,
    `L ${fmt(right - c)} ${fmt(top)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(right)} ${fmt(top + c)}`,
    `L ${fmt(right)} ${fmt(bottom - c)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(right - c)} ${fmt(bottom)}`,
    `L ${fmt(notchX + dx)} ${fmt(bottom)}`,
    `A ${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(notchX - dx)} ${fmt(bottom)}`,
    `L ${fmt(left + c)} ${fmt(bottom)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(left)} ${fmt(bottom - c)}`,
    `L ${fmt(left)} ${fmt(top + c)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(left + c)} ${fmt(top)}`,
    'Z',
  ].join(' ');
}

/**
 * 底边缺口上的半圆。投影仍用原来的轮廓下移 dy，半径取 r+dy。
 * 半圆停在底边上，只清掉底缺口里的影子，不把投影底边再挖宽。
 */
export function bottomShadowNotch(notchX: number, edgeY: number, radius: number): string {
  return `M ${fmt(notchX - radius)} ${fmt(edgeY)} A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(notchX + radius)} ${fmt(edgeY)} Z`;
}

/** 左右缺口。圆心在左右边上的 notchY。入场券横向打孔用这个。 */
export function sideNotchOutline(width: number, height: number, notchY: number, radius: number, corner: number, strokeWidth = 1): string {
  const inset = strokeWidth / 2;
  const c = corner - inset;
  const dy = Math.sqrt(Math.max(0, radius * radius - inset * inset));
  const top = inset;
  const bottom = height - inset;
  const left = inset;
  const right = width - inset;
  return [
    `M ${fmt(left + c)} ${fmt(top)}`,
    `L ${fmt(right - c)} ${fmt(top)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(right)} ${fmt(top + c)}`,
    `L ${fmt(right)} ${fmt(notchY - dy)}`,
    `A ${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(right)} ${fmt(notchY + dy)}`,
    `L ${fmt(right)} ${fmt(bottom - c)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(right - c)} ${fmt(bottom)}`,
    `L ${fmt(left + c)} ${fmt(bottom)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(left)} ${fmt(bottom - c)}`,
    `L ${fmt(left)} ${fmt(notchY + dy)}`,
    `A ${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(left)} ${fmt(notchY - dy)}`,
    `L ${fmt(left)} ${fmt(top + c)}`,
    `A ${fmt(c)} ${fmt(c)} 0 0 1 ${fmt(left + c)} ${fmt(top)}`,
    'Z',
  ].join(' ');
}

/** 竖排打孔的圆心 y。组件和像素测试共用，避免测试自己排点。 */
export function perforationYs(height: number, inset: number, spacing = PERFORATION_CENTER_SPACING): number[] {
  const ys: number[] = [];
  const end = height - inset;
  for (let y = inset; y <= end + 1e-6; y += spacing) ys.push(Math.round(y * 1000) / 1000);
  return ys;
}

/**
 * 入场券横排打孔，返回相对打孔行左缘的圆心 x（行内再留 margin）。
 * rowWidth 是打孔那一行量到的宽度。
 */
export function admissionPerforationXs(rowWidth: number, margin = ADMISSION_DOT_MARGIN, spacing = PERFORATION_CENTER_SPACING): number[] {
  const inner = Math.max(0, rowWidth - margin * 2);
  const count = inner > 0 ? Math.floor(inner / spacing) : 0;
  return Array.from({ length: count }, (_, index) => 1 + index * spacing);
}

/**
 * 「我的作品」空状态线描，路径与设计稿 build.py 一致。
 * 轮廓、分界虚线和星在旋转组里。两个同心圆和底部虚线不旋转。
 * 票面 y=34..78，分界虚线 M62 30v52 落到 y=30..82，上下各伸出 4。
 * 左右凹口圆心 (30,56)、(138,56)，半径 8。
 */
export const EMPTY_SKETCH = {
  width: 168,
  height: 120,
  stroke: 1.5,
  lineCap: 'round',
  lineJoin: 'round',
  rotation: -6,
  originX: 84,
  originY: 56,
  outline: 'M30 34h108v14a8 8 0 0 0 0 16v14H30V64a8 8 0 0 0 0-16z',
  stub: 'M62 30v52',
  stubDash: '2 3',
  star: 'M96 46l3.5 7 7.7 1.1-5.6 5.4 1.3 7.6-6.9-3.6-6.9 3.6 1.3-7.6-5.6-5.4 7.7-1.1z',
  /** 在旋转组外。 */
  ring: { x: 132, y: 96, outer: 10, inner: 3 },
  /** 在旋转组外。 */
  mark: 'M40 98h60',
  markDash: '2 5',
  notchRadius: 8,
  notches: {
    left: { x: 30, y: 56 },
    right: { x: 138, y: 56 },
  },
} as const;
