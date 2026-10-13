import { Resvg } from '@resvg/resvg-js';

import { LIST_STUB_WIDTH, LIST_TEAR_RADIUS, MINI_TEAR_RADIUS, TEAR_RADIUS, recordStubWidth } from '@guanyue/shared';

import { straightSegmentCrosses } from '@/components/notch';
import {
  ADMISSION_CORNER,
  ADMISSION_DOT_MARGIN,
  ADMISSION_NOTCH_RADIUS,
  EMPTY_SKETCH,
  LIST_PERFORATION_INSET,
  MINI_PERFORATION_INSET,
  RECORD_PERFORATION_INSET,
  admissionPerforationXs,
  bottomShadowNotch,
  perforationYs,
  sideNotchOutline,
  ticketOutline,
} from '@/components/ticketOutline';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX } from '@/image';
import { SHARE_MARGIN_PX, shareCanvasMetrics } from '@/share/canvas';
import { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, sharePerforationXs, shareTicketOutline } from '@/share/outline';
import { ticketElevation } from '@/theme/elevation';
import { darkPalette, lightPalette, type Palette } from '@/theme/palette';

const SCALE = 3;
/** 与描边色的欧氏距离小于这个值，算描边。 */
const STROKE_DISTANCE = 30;

jest.setTimeout(60_000);

interface Raster {
  data: Uint8Array;
  width: number;
  height: number;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function dist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function render(svg: string): Raster {
  const png = new Resvg(svg).render();
  return { data: png.pixels, width: png.width, height: png.height };
}

function pixel(img: Raster, x: number, y: number): [number, number, number] {
  const index = (y * img.width + x) * 4;
  return [img.data[index] ?? 0, img.data[index + 1] ?? 0, img.data[index + 2] ?? 0];
}

function isStroke(img: Raster, x: number, y: number, stroke: [number, number, number]): boolean {
  return dist(pixel(img, x, y), stroke) < STROKE_DISTANCE;
}

function verticalRuns(img: Raster, x: number, stroke: [number, number, number]): number[] {
  const runs: number[] = [];
  let run = 0;
  for (let y = 0; y <= img.height; y += 1) {
    const on = y < img.height && isStroke(img, x, y, stroke);
    if (on) run += 1;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  return runs;
}

function horizontalRuns(img: Raster, y: number, stroke: [number, number, number]): number[] {
  const runs: number[] = [];
  let run = 0;
  for (let x = 0; x <= img.width; x += 1) {
    const on = x < img.width && isStroke(img, x, y, stroke);
    if (on) run += 1;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  return runs;
}

/**
 * 从外缘数进来的第一段描边。打孔点在票面里面，不参与线宽。
 * 弧底在像素网格上不一定正好压在圆心那一列，取圆心附近最薄的那一段外缘描边。
 */
function leadingRun(runs: number[]): number {
  const width = runs[0];
  if (width == null) throw new Error('没有描边');
  return width;
}

function thinnestLeading(centerSvg: number, span: number, measure: (index: number) => number[]): number {
  const center = centerSvg * SCALE;
  let best = Number.POSITIVE_INFINITY;
  for (let index = Math.floor(center - span); index <= Math.ceil(center + span); index += 1) {
    const runs = measure(index);
    if (runs.length === 0) continue;
    best = Math.min(best, leadingRun(runs));
  }
  if (!Number.isFinite(best)) throw new Error(`圆心 ${centerSvg} 附近没有描边`);
  return best;
}

function svgDoc(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * SCALE}" height="${height * SCALE}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
}

/** 缺口直径上，圆心左右（或上下）各 r−2 的设备像素里，描边色有几个。底边和右边取网格内最后一行/列。 */
function strokeOnChord(img: Raster, axis: 'row' | 'col', fixed: number, centerSvg: number, radius: number, stroke: [number, number, number]): number {
  const span = (radius - 2) * SCALE;
  const center = centerSvg * SCALE;
  const limit = axis === 'row' ? img.width : img.height;
  let count = 0;
  let seen = 0;
  for (let index = 0; index < limit; index += 1) {
    if (Math.abs(index + 0.5 - center) > span) continue;
    seen += 1;
    const x = axis === 'row' ? index : fixed;
    const y = axis === 'row' ? fixed : index;
    if (isStroke(img, x, y, stroke)) count += 1;
  }
  expect(seen).toBeGreaterThan(0);
  return count;
}

function expectOpenChord(img: Raster, axis: 'row' | 'col', fixed: number, centerSvg: number, radius: number, stroke: [number, number, number], bg: [number, number, number]) {
  const span = (radius - 2) * SCALE;
  const center = centerSvg * SCALE;
  const limit = axis === 'row' ? img.width : img.height;
  let seen = 0;
  for (let index = 0; index < limit; index += 1) {
    if (Math.abs(index + 0.5 - center) > span) continue;
    seen += 1;
    const x = axis === 'row' ? index : fixed;
    const y = axis === 'row' ? fixed : index;
    const color = pixel(img, x, y);
    expect(dist(color, stroke)).toBeGreaterThanOrEqual(STROKE_DISTANCE);
    expect(dist(color, bg)).toBeLessThan(8);
  }
  expect(seen).toBeGreaterThan(0);
}

describe('缺口真栅格', () => {
  it.each(['light', 'dark'] as const)('%s 直边和弧底一样厚，直径上没有描边，影子不进缺口', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const stroke = rgb(palette.cardLine);
    const bg = rgb(palette.bg);
    const dy = ticketElevation(scheme);
    const cards: {
      name: string;
      width: number;
      height: number;
      corner: number;
      d: string;
      chords: { axis: 'row' | 'col'; fixed: 'start' | 'end'; center: number; radius: number }[];
      straight: { axis: 'x' | 'y'; at: number };
      arcAt: number;
      dots: { x: number; y: number }[];
      shadow: boolean;
    }[] = [
      {
        name: '列表票根',
        width: 358,
        height: 76,
        corner: 10,
        d: ticketOutline(358, 76, LIST_STUB_WIDTH, LIST_TEAR_RADIUS, 10),
        chords: [
          { axis: 'row', fixed: 'start', center: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS },
          { axis: 'row', fixed: 'end', center: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS },
        ],
        straight: { axis: 'x', at: 24 },
        arcAt: LIST_STUB_WIDTH,
        dots: perforationYs(76, LIST_PERFORATION_INSET).map((y) => ({ x: LIST_STUB_WIDTH, y })),
        shadow: true,
      },
      {
        name: '记录票根',
        width: 358,
        height: 120,
        corner: 12,
        d: ticketOutline(358, 120, recordStubWidth(1), TEAR_RADIUS, 12),
        chords: [
          { axis: 'row', fixed: 'start', center: recordStubWidth(1), radius: TEAR_RADIUS },
          { axis: 'row', fixed: 'end', center: recordStubWidth(1), radius: TEAR_RADIUS },
        ],
        straight: { axis: 'x', at: 26 },
        arcAt: recordStubWidth(1),
        dots: perforationYs(120, RECORD_PERFORATION_INSET).map((y) => ({ x: recordStubWidth(1), y })),
        shadow: true,
      },
      {
        name: '迷你票根',
        width: 358,
        height: 48,
        corner: 10,
        d: ticketOutline(358, 48, recordStubWidth(1), MINI_TEAR_RADIUS, 10),
        chords: [
          { axis: 'row', fixed: 'start', center: recordStubWidth(1), radius: MINI_TEAR_RADIUS },
          { axis: 'row', fixed: 'end', center: recordStubWidth(1), radius: MINI_TEAR_RADIUS },
        ],
        straight: { axis: 'x', at: 24 },
        arcAt: recordStubWidth(1),
        dots: perforationYs(48, MINI_PERFORATION_INSET).map((y) => ({ x: recordStubWidth(1), y })),
        shadow: true,
      },
      {
        name: '详情记录票根',
        width: 342,
        height: 120,
        corner: 12,
        d: ticketOutline(342, 120, recordStubWidth(1), TEAR_RADIUS, 12),
        chords: [
          { axis: 'row', fixed: 'start', center: recordStubWidth(1), radius: TEAR_RADIUS },
          { axis: 'row', fixed: 'end', center: recordStubWidth(1), radius: TEAR_RADIUS },
        ],
        straight: { axis: 'x', at: 26 },
        arcAt: recordStubWidth(1),
        dots: perforationYs(120, RECORD_PERFORATION_INSET).map((y) => ({ x: recordStubWidth(1), y })),
        shadow: true,
      },
      {
        name: '详情迷你票根',
        width: 342,
        height: 48,
        corner: 10,
        d: ticketOutline(342, 48, recordStubWidth(1), MINI_TEAR_RADIUS, 10),
        chords: [
          { axis: 'row', fixed: 'start', center: recordStubWidth(1), radius: MINI_TEAR_RADIUS },
          { axis: 'row', fixed: 'end', center: recordStubWidth(1), radius: MINI_TEAR_RADIUS },
        ],
        straight: { axis: 'x', at: 24 },
        arcAt: recordStubWidth(1),
        dots: perforationYs(48, MINI_PERFORATION_INSET).map((y) => ({ x: recordStubWidth(1), y })),
        shadow: true,
      },
      {
        name: '入场券',
        width: 358,
        height: 220,
        corner: ADMISSION_CORNER,
        d: sideNotchOutline(358, 220, 88, ADMISSION_NOTCH_RADIUS, ADMISSION_CORNER),
        chords: [
          { axis: 'col', fixed: 'start', center: 88, radius: ADMISSION_NOTCH_RADIUS },
          { axis: 'col', fixed: 'end', center: 88, radius: ADMISSION_NOTCH_RADIUS },
        ],
        straight: { axis: 'y', at: 40 },
        arcAt: 88,
        dots: admissionPerforationXs(358 - 2).map((x) => ({ x: 1 + ADMISSION_DOT_MARGIN + x, y: 88 })),
        shadow: false,
      },
    ];

    for (const card of cards) {
      const circles = card.dots.map((dot) => `<circle cx="${dot.x}" cy="${dot.y}" r="1" fill="${palette.perf}"/>`).join('');
      const notch = card.chords[0]!;
      const shadow = card.shadow
        ? `<path d="${card.d}" fill="${palette.ticketShadow}" transform="translate(0 ${dy})"/><path d="${bottomShadowNotch(notch.center, card.height, notch.radius + dy)}" fill="${palette.bg}"/>`
        : '';
      const img = render(
        svgDoc(
          card.width,
          card.height,
          `<rect width="${card.width}" height="${card.height}" fill="${palette.bg}"/>${shadow}<path d="${card.d}" fill="${palette.card}" stroke="${palette.cardLine}" stroke-width="1"/>${circles}`,
        ),
      );
      expect(img.width).toBe(card.width * SCALE);
      expect(img.height).toBe(card.height * SCALE);
      const straight =
        card.straight.axis === 'x'
          ? leadingRun(verticalRuns(img, Math.round(card.straight.at * SCALE), stroke))
          : leadingRun(horizontalRuns(img, Math.round(card.straight.at * SCALE), stroke));
      const arc =
        card.straight.axis === 'x'
          ? thinnestLeading(card.arcAt, SCALE, (index) => verticalRuns(img, index, stroke))
          : thinnestLeading(card.arcAt, SCALE, (index) => horizontalRuns(img, index, stroke));
      expect({ name: card.name, straight, arc }).toEqual({ name: card.name, straight: SCALE, arc: SCALE });
      for (const chord of card.chords) {
        const fixed = chord.fixed === 'start' ? 0 : chord.axis === 'row' ? img.height - 1 : img.width - 1;
        expect(strokeOnChord(img, chord.axis, fixed, chord.center, chord.radius, stroke)).toBe(0);
        expectOpenChord(img, chord.axis, fixed, chord.center, chord.radius, stroke, bg);
        const edgeY = chord.axis === 'row' ? (chord.fixed === 'start' ? 0 : card.height) : chord.center;
        if (chord.axis === 'row') {
          expect(straightSegmentCrosses(card.d, edgeY, chord.center - chord.radius, chord.center + chord.radius)).toBe(false);
        }
      }
      for (const dot of card.dots) {
        const x = Math.round(dot.x * SCALE);
        const y = Math.round(dot.y * SCALE);
        expect(dist(pixel(img, x, y), rgb(palette.perf))).toBeLessThan(8);
      }
    }
  });

  it.each(['light', 'dark'] as const)('%s 底缺口整片半圆没有影子，顶缺口和其余位置与修前投影相同', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const bg = rgb(palette.bg);
    const dy = ticketElevation(scheme);
    const cards = [
      { name: '列表票根', width: 358, height: 76, stub: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS, corner: 10 },
      { name: '记录票根', width: 358, height: 120, stub: recordStubWidth(1), radius: TEAR_RADIUS, corner: 12 },
      { name: '迷你票根', width: 358, height: 48, stub: recordStubWidth(1), radius: MINI_TEAR_RADIUS, corner: 10 },
      { name: '详情记录票根', width: 342, height: 120, stub: recordStubWidth(1), radius: TEAR_RADIUS, corner: 12 },
      { name: '详情迷你票根', width: 342, height: 48, stub: recordStubWidth(1), radius: MINI_TEAR_RADIUS, corner: 10 },
    ];
    for (const card of cards) {
      const d = ticketOutline(card.width, card.height, card.stub, card.radius, card.corner);
      const canvasH = card.height + dy;
      const beforeShadow = `<path d="${d}" fill="${palette.ticketShadow}" transform="translate(0 ${dy})"/>`;
      const afterShadow = `${beforeShadow}<path d="${bottomShadowNotch(card.stub, card.height, card.radius + dy)}" fill="${palette.bg}"/>`;
      const ticket = `<path d="${d}" fill="${palette.card}" stroke="${palette.cardLine}" stroke-width="1"/>`;
      const beforeLayer = render(svgDoc(card.width, canvasH, `<rect width="${card.width}" height="${canvasH}" fill="${palette.bg}"/>${beforeShadow}`));
      const afterLayer = render(svgDoc(card.width, canvasH, `<rect width="${card.width}" height="${canvasH}" fill="${palette.bg}"/>${afterShadow}`));
      const beforeCard = render(svgDoc(card.width, canvasH, `<rect width="${card.width}" height="${canvasH}" fill="${palette.bg}"/>${beforeShadow}${ticket}`));
      const afterCard = render(svgDoc(card.width, canvasH, `<rect width="${card.width}" height="${canvasH}" fill="${palette.bg}"/>${afterShadow}${ticket}`));
      let disc = 0;
      let shadowIn = 0;
      let shadowBefore = 0;
      let differ = 0;
      let top = 0;
      let layerDiffer = 0;
      const leaks: string[] = [];
      for (let py = 0; py < afterLayer.height; py += 1) {
        for (let px = 0; px < afterLayer.width; px += 1) {
          const sx = (px + 0.5) / SCALE;
          const sy = (py + 0.5) / SCALE;
          const bottom = (sx - card.stub) ** 2 + (sy - card.height) ** 2 <= card.radius ** 2 && sy <= card.height;
          const index = (py * afterLayer.width + px) * 4;
          if (bottom) {
            disc += 1;
            const color = pixel(afterLayer, px, py);
            if (color[0] !== bg[0] || color[1] !== bg[1] || color[2] !== bg[2]) {
              shadowIn += 1;
              if (leaks.length < 4) leaks.push(`${sx.toFixed(2)},${sy.toFixed(2)}`);
            }
            const previous = pixel(beforeLayer, px, py);
            if (previous[0] !== bg[0] || previous[1] !== bg[1] || previous[2] !== bg[2]) shadowBefore += 1;
            continue;
          }
          const topNotch = (sx - card.stub) ** 2 + sy ** 2 <= card.radius ** 2 && sy >= 0;
          if (topNotch) top += 1;
          // 顶缺口和卡片下方的投影条不在票面底下，直接比修前那条投影路径。
          if (topNotch || sy > card.height) {
            const layerSame =
              beforeLayer.data[index] === afterLayer.data[index] &&
              beforeLayer.data[index + 1] === afterLayer.data[index + 1] &&
              beforeLayer.data[index + 2] === afterLayer.data[index + 2] &&
              beforeLayer.data[index + 3] === afterLayer.data[index + 3];
            if (!layerSame) layerDiffer += 1;
          }
          const same =
            beforeCard.data[index] === afterCard.data[index] &&
            beforeCard.data[index + 1] === afterCard.data[index + 1] &&
            beforeCard.data[index + 2] === afterCard.data[index + 2] &&
            beforeCard.data[index + 3] === afterCard.data[index + 3];
          if (!same) differ += 1;
        }
      }
      const diameter = Math.floor(card.radius * 2 * SCALE);
      expect({ name: card.name, disc, shadowIn, leaks, differ, layerDiffer, top }).toEqual({
        name: card.name,
        disc: expect.any(Number),
        shadowIn: 0,
        leaks: [],
        differ: 0,
        layerDiffer: 0,
        top: expect.any(Number),
      });
      expect(disc).toBeGreaterThan(diameter);
      expect(shadowBefore).toBeGreaterThan(0);
      expect(top).toBeGreaterThan(diameter);
    }
  });

  it.each(['light', 'dark'] as const)('分享图 %s 撕口直径是外圈色，直边和弧底一样厚', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageHeights: [527] });
    const tearY = metrics.stubTop;
    const d = shareTicketOutline(metrics.height, tearY);
    const dots = sharePerforationXs(SHARE_MARGIN_PX)
      .map((x) => `<circle cx="${x}" cy="${tearY}" r="3.5" fill="${palette.perf}"/>`)
      .join('');
    const img = render(
      svgDoc(
        SHARE_CANVAS_WIDTH_PX,
        metrics.height,
        `<rect width="${SHARE_CANVAS_WIDTH_PX}" height="${metrics.height}" fill="${palette.shareMat}"/><path d="${d}" fill="${palette.bg}" stroke="${palette.shareEdge}" stroke-width="2"/>${dots}`,
      ),
    );
    const stroke = rgb(palette.shareEdge);
    const mat = rgb(palette.shareMat);
    for (const center of [SHARE_OUTER_PX, SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX]) {
      const straight = leadingRun(horizontalRuns(img, Math.round((tearY - SHARE_NOTCH_RADIUS - 20) * SCALE), stroke));
      const arc = thinnestLeading(tearY, SCALE, (index) => horizontalRuns(img, index, stroke));
      expect(straight).toBe(arc);
      expect(straight).toBeGreaterThanOrEqual(SCALE * 2 - 1);
      // 分享图凹口圆心在外圈内侧，不在画布边上。沿直径取点。
      expect(strokeOnChord(img, 'col', Math.round(center * SCALE), tearY, SHARE_NOTCH_RADIUS, stroke)).toBe(0);
      expectOpenChord(img, 'col', Math.round(center * SCALE), tearY, SHARE_NOTCH_RADIUS, stroke, mat);
      expect(straightSegmentCrosses(d, tearY, center, center + (center === SHARE_OUTER_PX ? SHARE_NOTCH_RADIUS : -SHARE_NOTCH_RADIUS))).toBe(false);
    }
    const xs = sharePerforationXs(SHARE_MARGIN_PX);
    for (const x of [xs[0]!, xs[xs.length - 1]!]) {
      expect(dist(pixel(img, Math.round(x * SCALE), Math.round(tearY * SCALE)), rgb(palette.perf))).toBeLessThan(8);
    }
    expect(SHARE_IMAGE_WIDTH_PX).toBe(936);
  });

  it.each(['light', 'dark'] as const)('空状态 %s 旋转后描边不碰画布边，左右凹口直径是底色', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const sketch = EMPTY_SKETCH;
    const stamp = rgb(palette.stamp);
    const bg = rgb(palette.bg);
    expect(sketch.outline).toBe('M30 34h108v14a8 8 0 0 0 0 16v14H30V64a8 8 0 0 0 0-16z');
    expect(sketch.stub).toBe('M62 30v52');
    expect(sketch.star).toBe('M96 46l3.5 7 7.7 1.1-5.6 5.4 1.3 7.6-6.9-3.6-6.9 3.6 1.3-7.6-5.6-5.4 7.7-1.1z');
    expect(sketch.mark).toBe('M40 98h60');
    expect(sketch.ring).toEqual({ x: 132, y: 96, outer: 10, inner: 3 });
    const img = render(
      svgDoc(
        sketch.width,
        sketch.height,
        `<rect width="${sketch.width}" height="${sketch.height}" fill="${palette.bg}"/>
        <g transform="rotate(${sketch.rotation} ${sketch.originX} ${sketch.originY})" fill="none" stroke="${palette.stamp}" stroke-width="${sketch.stroke}" stroke-linecap="round" stroke-linejoin="round">
          <path d="${sketch.outline}"/>
          <path d="${sketch.stub}" stroke-dasharray="${sketch.stubDash}"/>
          <path d="${sketch.star}"/>
        </g>
        <g fill="none" stroke="${palette.stamp}" stroke-width="${sketch.stroke}" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="${sketch.ring.x}" cy="${sketch.ring.y}" r="${sketch.ring.outer}"/>
          <circle cx="${sketch.ring.x}" cy="${sketch.ring.y}" r="${sketch.ring.inner}"/>
          <path d="${sketch.mark}" stroke-dasharray="${sketch.markDash}"/>
        </g>`,
      ),
    );
    expect(img.width).toBe(sketch.width * SCALE);
    expect(img.height).toBe(sketch.height * SCALE);
    for (let x = 0; x < img.width; x += 1) {
      expect(dist(pixel(img, x, 0), bg)).toBeLessThan(2);
      expect(dist(pixel(img, x, img.height - 1), bg)).toBeLessThan(2);
    }
    for (let y = 0; y < img.height; y += 1) {
      expect(dist(pixel(img, 0, y), bg)).toBeLessThan(2);
      expect(dist(pixel(img, img.width - 1, y), bg)).toBeLessThan(2);
    }
    const theta = (sketch.rotation * Math.PI) / 180;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const rotate = (x: number, y: number) => ({
      x: sketch.originX + (x - sketch.originX) * cos - (y - sketch.originY) * sin,
      y: sketch.originY + (x - sketch.originX) * sin + (y - sketch.originY) * cos,
    });
    for (const notch of [sketch.notches.left, sketch.notches.right]) {
      let seen = 0;
      for (let t = -(sketch.notchRadius - 2); t <= sketch.notchRadius - 2; t += 1 / SCALE) {
        const point = rotate(notch.x, notch.y + t);
        const x = Math.floor(point.x * SCALE);
        const y = Math.floor(point.y * SCALE);
        expect(x).toBeGreaterThan(0);
        expect(y).toBeGreaterThan(0);
        expect(x).toBeLessThan(img.width - 1);
        expect(y).toBeLessThan(img.height - 1);
        const color = pixel(img, x, y);
        expect(dist(color, stamp)).toBeGreaterThanOrEqual(STROKE_DISTANCE);
        expect(dist(color, bg)).toBeLessThan(8);
        seen += 1;
      }
      expect(seen).toBeGreaterThan(0);
    }
  });
});
