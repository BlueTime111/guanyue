import { mkdirSync, writeFileSync } from 'fs';
import { crc32, deflateSync } from 'node:zlib';

import { straightSegmentCrosses } from '@/components/notch';
import {
  ADMISSION_CORNER,
  ADMISSION_NOTCH_RADIUS,
  EMPTY_TICKET,
  emptyTicketPerforation,
  outlineInk,
  semicircleMidpoint,
  sideNotchOutline,
  ticketOutline,
  type OutlineInk,
  type OutlineNotch,
} from '@/components/ticketOutline';
import { SHARE_CANVAS_WIDTH_PX, SHARE_IMAGE_WIDTH_PX } from '@/image';
import { SHARE_MARGIN_PX, shareCanvasMetrics } from '@/share/canvas';
import { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, shareCanvasInk, shareTicketOutline } from '@/share/outline';
import { darkPalette, lightPalette, type Palette } from '@/theme/palette';

const OUT = '/tmp/notch-shots';

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])) >>> 0, 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

function rgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function writeRgbPng(width: number, height: number, colorAt: (x: number, y: number) => string): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const pixel = rgb(colorAt(x, y));
      const offset = y * (stride + 1) + 1 + x * 3;
      raw[offset] = pixel.r;
      raw[offset + 1] = pixel.g;
      raw[offset + 2] = pixel.b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

function scaleNearest(width: number, height: number, colorAt: (x: number, y: number) => string, factor: number): Buffer {
  return writeRgbPng(width * factor, height * factor, (x, y) => colorAt(Math.floor(x / factor), Math.floor(y / factor)));
}

interface GapResult {
  total: number;
  bg: number;
  border: number;
  other: number;
}

function measureGap(cx: number, cy: number, radius: number, sample: (x: number, y: number) => string, bg: string, border: string): GapResult {
  const span = radius - 2;
  const result = { total: 0, bg: 0, border: 0, other: 0 };
  for (let x = Math.round(cx - span); x <= Math.round(cx + span); x += 1) {
    const color = sample(x, cy);
    result.total += 1;
    if (color.toLowerCase() === bg.toLowerCase()) result.bg += 1;
    else if (color.toLowerCase() === border.toLowerCase()) result.border += 1;
    else result.other += 1;
  }
  return result;
}

function measureEdge(xs: number[], y: number, sample: (x: number, y: number) => string, border: string): { total: number; border: number } {
  let borderCount = 0;
  for (const x of xs) if (sample(x, y).toLowerCase() === border.toLowerCase()) borderCount += 1;
  return { total: xs.length, border: borderCount };
}

function edgeXs(from: number, to: number): number[] {
  const xs: number[] = [];
  for (let x = from; x <= to; x += 1) xs.push(x);
  return xs;
}

function expectGap(result: GapResult) {
  expect(result.total).toBeGreaterThan(0);
  expect(result.border).toBe(0);
  expect(result.other).toBe(0);
  expect(result.bg).toBe(result.total);
}

const results: Record<string, unknown>[] = [];

function record(place: string, scheme: string, side: string, gap: GapResult, borderRun: { total: number; border: number }) {
  results.push({ place, scheme, side, gap, border: borderRun });
  expectGap(gap);
  expect(borderRun.total).toBeGreaterThan(0);
  expect(borderRun.border).toBe(borderRun.total);
}

function expectArcInside(edge: OutlineNotch['edge'], width: number, height: number, at: number, radius: number, d: string, edgeAt?: number) {
  if (edge === 'top' || edge === 'bottom') {
    const y = edgeAt ?? (edge === 'top' ? 0 : height);
    const fromX = edge === 'top' ? at - radius : at + radius;
    const toX = edge === 'top' ? at + radius : at - radius;
    const mid = semicircleMidpoint(fromX, y, toX, y, 0);
    expect(d).toContain(`A ${radius} ${radius} 0 0 0 ${toX} ${y}`);
    expect(mid.x).toBeCloseTo(at);
    expect(mid.y).toBeCloseTo(edge === 'top' ? y + radius : y - radius);
    return;
  }
  const x = edgeAt ?? (edge === 'left' ? 0 : width);
  const fromY = edge === 'left' ? at + radius : at - radius;
  const toY = edge === 'left' ? at - radius : at + radius;
  const mid = semicircleMidpoint(x, fromY, x, toY, 0);
  expect(d).toContain(`A ${radius} ${radius} 0 0 0 ${x} ${toY}`);
  expect(mid.y).toBeCloseTo(at);
  expect(mid.x).toBeCloseTo(edge === 'left' ? x + radius : x - radius);
}

describe('缺口圆心行像素', () => {
  afterAll(() => {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/measurements.json`, JSON.stringify(results, null, 2));
  });

  const places: {
    place: string;
    width: number;
    height: number;
    corner: number;
    notches: OutlineNotch[];
    strokeWidth: number;
    fill: (palette: Palette) => string | null;
    stroke: (palette: Palette) => string;
    bg: (palette: Palette) => string;
    dots?: (palette: Palette) => { x: number; y: number; color: string }[];
  }[] = [
    {
      place: '列表票根',
      width: 358,
      height: 76,
      corner: 10,
      notches: [
        { edge: 'top', at: 60, radius: 6 },
        { edge: 'bottom', at: 60, radius: 6 },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 60, y: 9, color: palette.perf }],
    },
    {
      place: '记录票根',
      width: 358,
      height: 120,
      corner: 12,
      notches: [
        { edge: 'top', at: 56, radius: 7 },
        { edge: 'bottom', at: 56, radius: 7 },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 56, y: 10, color: palette.perf }],
    },
    {
      place: '迷你票根',
      width: 358,
      height: 48,
      corner: 10,
      notches: [
        { edge: 'top', at: 56, radius: 5 },
        { edge: 'bottom', at: 56, radius: 5 },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 56, y: 7, color: palette.perf }],
    },
    {
      place: '详情记录票根',
      width: 342,
      height: 120,
      corner: 12,
      notches: [
        { edge: 'top', at: 56, radius: 7 },
        { edge: 'bottom', at: 56, radius: 7 },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 56, y: 10, color: palette.perf }],
    },
    {
      place: '详情迷你票根',
      width: 342,
      height: 48,
      corner: 10,
      notches: [
        { edge: 'top', at: 56, radius: 5 },
        { edge: 'bottom', at: 56, radius: 5 },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 56, y: 7, color: palette.perf }],
    },
    {
      place: '入场券',
      width: 358,
      height: 220,
      corner: ADMISSION_CORNER,
      notches: [
        { edge: 'left', at: 88, radius: ADMISSION_NOTCH_RADIUS },
        { edge: 'right', at: 88, radius: ADMISSION_NOTCH_RADIUS },
      ],
      strokeWidth: 1,
      fill: (palette) => palette.card,
      stroke: (palette) => palette.cardLine,
      bg: (palette) => palette.bg,
      dots: (palette) => [{ x: 17, y: 88, color: palette.perf }],
    },
    {
      place: '空状态线描',
      width: EMPTY_TICKET.width,
      height: EMPTY_TICKET.height,
      corner: EMPTY_TICKET.corner,
      notches: [
        { edge: 'top', at: EMPTY_TICKET.stub, radius: EMPTY_TICKET.radius },
        { edge: 'bottom', at: EMPTY_TICKET.stub, radius: EMPTY_TICKET.radius },
      ],
      strokeWidth: EMPTY_TICKET.stroke,
      fill: () => null,
      stroke: (palette) => palette.stamp,
      bg: (palette) => palette.bg,
      dots: (palette) => emptyTicketPerforation().map((dot) => ({ x: dot.x, y: dot.y, color: palette.stamp })),
    },
  ];

  it.each(['light', 'dark'] as const)('%s 缺口直径是页面底色，缺口外的边框不断，打孔点还在', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    mkdirSync(OUT, { recursive: true });
    for (const place of places) {
      const ink: OutlineInk = { bg: place.bg(palette), fill: place.fill(palette), stroke: place.stroke(palette), strokeWidth: place.strokeWidth };
      const sample = (x: number, y: number) => outlineInk(x, y, place.width, place.height, place.corner, place.notches, ink);
      const painted = (x: number, y: number) => {
        const dot = place.dots?.(palette).find((item) => Math.hypot(x - item.x, y - item.y) <= 1);
        return dot ? dot.color : sample(x, y);
      };
      for (const notch of place.notches) {
        const cx = notch.edge === 'left' ? 0 : notch.edge === 'right' ? place.width : notch.at;
        const cy = notch.edge === 'top' ? 0 : notch.edge === 'bottom' ? place.height : notch.at;
        const gap = measureGap(cx, cy, notch.radius, painted, ink.bg, ink.stroke);
        let edgeRun = { total: 0, border: 0 };
        const path = notch.edge === 'top' || notch.edge === 'bottom'
          ? ticketOutline(place.width, place.height, notch.at, notch.radius, place.corner)
          : sideNotchOutline(place.width, place.height, notch.at, notch.radius, place.corner);
        expectArcInside(notch.edge, place.width, place.height, notch.at, notch.radius, path);
        if (notch.edge === 'top' || notch.edge === 'bottom') {
          const y = cy;
          const left = edgeXs(place.corner + 1, notch.at - notch.radius - 2);
          const right = edgeXs(notch.at + notch.radius + 2, place.width - place.corner - 1);
          edgeRun = measureEdge([...left, ...right], y, painted, ink.stroke);
          expect(straightSegmentCrosses(path, y, notch.at - notch.radius, notch.at + notch.radius)).toBe(false);
        } else {
          const above = edgeXs(place.corner + 1, notch.at - notch.radius - 2);
          const below = edgeXs(notch.at + notch.radius + 2, place.height - place.corner - 1);
          const x = cx;
          let border = 0;
          const ys = [...above, ...below];
          for (const y of ys) if (painted(x, y).toLowerCase() === ink.stroke.toLowerCase()) border += 1;
          edgeRun = { total: ys.length, border };
          expect(straightSegmentCrosses(path, cy, cx, cx + (notch.edge === 'left' ? notch.radius : -notch.radius))).toBe(false);
        }
        record(`${place.place}`, scheme, notch.edge, gap, edgeRun);
      }
      const drawn = place.dots?.(palette) ?? [];
      if (place.place === '空状态线描') expect(drawn).toHaveLength(4);
      for (const dot of drawn) {
        if (place.place === '空状态线描') expect(dot.x).toBe(EMPTY_TICKET.stub);
        expect(painted(Math.round(dot.x), Math.round(dot.y)).toLowerCase()).toBe(dot.color.toLowerCase());
      }
      const file = `${place.place}-${scheme}.png`;
      writeFileSync(`${OUT}/${file}`, writeRgbPng(place.width, place.height, painted));
      for (const notch of place.notches) {
        const cx = notch.edge === 'left' ? 0 : notch.edge === 'right' ? place.width : notch.at;
        const cy = notch.edge === 'top' ? 0 : notch.edge === 'bottom' ? place.height : notch.at;
        const pad = notch.radius + 6;
        const x0 = Math.max(0, Math.floor(cx - pad));
        const y0 = Math.max(0, Math.floor(cy - pad));
        const x1 = Math.min(place.width - 1, Math.ceil(cx + pad));
        const y1 = Math.min(place.height - 1, Math.ceil(cy + pad));
        writeFileSync(
          `${OUT}/${place.place}-${scheme}-${notch.edge}.png`,
          scaleNearest(x1 - x0 + 1, y1 - y0 + 1, (x, y) => painted(x + x0, y + y0), 4),
        );
      }
    }
  });

  it.each(['light', 'dark'] as const)('分享图 %s 撕线两端缺口直径是外圈色，不是描边色', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const metrics = shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageHeights: [527] });
    const tearY = metrics.stubTop;
    const ink = { mat: palette.shareMat, edge: palette.shareEdge, bg: palette.bg };
    const outline = shareCanvasInk;
    const dots = Array.from({ length: 44 }, (_, index) => SHARE_MARGIN_PX + (index * SHARE_IMAGE_WIDTH_PX) / 43);
    const sample = (x: number, y: number) => {
      if (dots.some((dotX) => (x - dotX) * (x - dotX) + (y - tearY) * (y - tearY) <= 3.5 * 3.5)) return palette.perf;
      const pixel = outline(x, y, metrics.height, tearY, ink);
      const hex = (n: number) => n.toString(16).padStart(2, '0');
      return `#${hex(pixel.r)}${hex(pixel.g)}${hex(pixel.b)}`;
    };
    const path = shareTicketOutline(metrics.height, tearY);
    for (const cx of [SHARE_OUTER_PX, SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX]) {
      const side = cx === SHARE_OUTER_PX ? 'left' : 'right';
      expectArcInside(side, SHARE_CANVAS_WIDTH_PX, metrics.height, tearY, SHARE_NOTCH_RADIUS, path, cx);
      const gap = measureGap(cx, tearY, SHARE_NOTCH_RADIUS, sample, palette.shareMat, palette.shareEdge);
      const ys = [...edgeXs(SHARE_OUTER_PX + 24 + 1, tearY - SHARE_NOTCH_RADIUS - 2), ...edgeXs(tearY + SHARE_NOTCH_RADIUS + 2, metrics.height - SHARE_OUTER_PX - 24 - 1)];
      let border = 0;
      for (const y of ys) if (sample(cx, y).toLowerCase() === palette.shareEdge.toLowerCase()) border += 1;
      record('分享图', scheme, side, gap, { total: ys.length, border });
    }
    expect(sample(dots[0]!, tearY).toLowerCase()).toBe(palette.perf.toLowerCase());
    expect(sample(dots[dots.length - 1]!, tearY).toLowerCase()).toBe(palette.perf.toLowerCase());
    mkdirSync(OUT, { recursive: true });
    const band = SHARE_NOTCH_RADIUS + 16;
    const bandTop = tearY - band;
    writeFileSync(
      `${OUT}/分享图-${scheme}.png`,
      writeRgbPng(SHARE_CANVAS_WIDTH_PX, band * 2 + 1, (x, y) => sample(x, y + bandTop)),
    );
    for (const side of ['left', 'right'] as const) {
      const cx = side === 'left' ? SHARE_OUTER_PX : SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX;
      const pad = SHARE_NOTCH_RADIUS + 8;
      const x0 = Math.max(0, cx - pad);
      const y0 = Math.max(0, tearY - pad);
      const x1 = Math.min(SHARE_CANVAS_WIDTH_PX - 1, cx + pad);
      const y1 = Math.min(metrics.height - 1, tearY + pad);
      writeFileSync(`${OUT}/分享图-${scheme}-${side}.png`, scaleNearest(x1 - x0 + 1, y1 - y0 + 1, (x, y) => sample(x + x0, y + y0), 4));
    }
  });
});
