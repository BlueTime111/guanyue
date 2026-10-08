import { crc32, deflateSync, inflateSync } from 'node:zlib';

import { straightSegmentCrosses } from '@/components/notch';
import { SHARE_CANVAS_WIDTH_PX, shareSlotHeight } from '@/image';
import { shareCanvasMetrics } from '@/share/canvas';
import { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, shareCanvasInk, shareTicketOutline, type ShareInk } from '@/share/outline';
import { darkPalette, lightPalette } from '@/theme/palette';

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])) >>> 0, 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

/** 按轮廓上色，写成颜色类型 2 的 RGB PNG。没有 alpha 通道。 */
function opaqueSharePng(height: number, tearY: number, ink: ShareInk): Buffer {
  const width = SHARE_CANVAS_WIDTH_PX;
  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const pixel = shareCanvasInk(x, y, height, tearY, ink);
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

function readRgbPng(png: Buffer): { width: number; height: number; colorType: number; pixels: Buffer } {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = -1;
  const idat: Buffer[] = [];
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9] ?? -1;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 3;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    expect(raw[y * (stride + 1)]).toBe(0);
    raw.copy(pixels, y * stride, y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
  }
  return { width, height, colorType, pixels };
}

function pixel(png: { width: number; pixels: Buffer }, x: number, y: number): { r: number; g: number; b: number; a: number } {
  const offset = (y * png.width + x) * 3;
  return { r: png.pixels[offset] ?? 0, g: png.pixels[offset + 1] ?? 0, b: png.pixels[offset + 2] ?? 0, a: 255 };
}

function rgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

describe('分享图轮廓和 PNG', () => {
  const short = shareCanvasMetrics({ titleLines: 1, bodyLines: 1, fullInApp: false, imageHeights: [527] });
  const long = shareCanvasMetrics({ titleLines: 1, bodyLines: 8, fullInApp: true, imageHeights: [527, 527, 527] });

  it('短内容 1535，八行三图 3265，空内容仍是 1440，槽高不超过 2340', () => {
    expect(short.height).toBe(1535);
    expect(short.stubTop).toBe(1535 - 252);
    expect(long.height).toBe(3265);
    expect(long.stubTop).toBe(3265 - 252);
    const empty = shareCanvasMetrics({ titleLines: 1, bodyLines: 0, fullInApp: false, imageHeights: [] });
    expect(empty.height).toBe(1440);
    expect(empty.stubTop).toBe(1440 - 252);
    expect(shareSlotHeight(640, 1920)).toBe(2340);
    expect(shareSlotHeight(100, 10000)).toBe(2340);
    expect(shareSlotHeight(1080, 2400)).toBe(2080);
  });

  it('凹口圆心在票根左右边、半径 30，直边在凹口处断开', () => {
    const tearY = short.height - 252;
    const d = shareTicketOutline(short.height, tearY);
    const left = SHARE_OUTER_PX;
    const right = SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX;
    expect(d).toContain(`L ${right} ${tearY - SHARE_NOTCH_RADIUS} A ${SHARE_NOTCH_RADIUS} ${SHARE_NOTCH_RADIUS} 0 0 0 ${right} ${tearY + SHARE_NOTCH_RADIUS}`);
    expect(d).toContain(`L ${left} ${tearY + SHARE_NOTCH_RADIUS} A ${SHARE_NOTCH_RADIUS} ${SHARE_NOTCH_RADIUS} 0 0 0 ${left} ${tearY - SHARE_NOTCH_RADIUS}`);
    expect(straightSegmentCrosses(d, tearY, left, left + SHARE_NOTCH_RADIUS)).toBe(false);
    expect(straightSegmentCrosses(d, tearY, right - SHARE_NOTCH_RADIUS, right)).toBe(false);
  });

  it.each([
    ['light', lightPalette],
    ['dark', darkPalette],
  ] as const)('IMG-A14/A15 %s PNG 不透明，四角、凹口是 share-mat，直边是 share-edge', (_scheme, palette) => {
    const tearY = short.stubTop;
    const png = opaqueSharePng(short.height, tearY, { mat: palette.shareMat, edge: palette.shareEdge, bg: palette.bg });
    const image = readRgbPng(png);
    expect(image.colorType).toBe(2);
    expect(image.width).toBe(1080);
    expect(image.height).toBe(1535);
    const mat = rgb(palette.shareMat);
    const edge = rgb(palette.shareEdge);
    const bg = rgb(palette.bg);
    const samples = [
      [0, 0],
      [1079, 0],
      [0, image.height - 1],
      [1079, image.height - 1],
      [540, 0],
      [540, image.height - 1],
      [0, Math.floor(image.height / 2)],
      [1079, Math.floor(image.height / 2)],
      [47, tearY],
      [1033, tearY],
    ];
    for (const [x, y] of samples) {
      const got = pixel(image, x, y);
      expect(got.a).toBe(255);
      expect(got).toMatchObject({ ...mat, a: 255 });
    }
    for (const [x, y] of [
      [32, tearY - 40],
      [32, tearY + 40],
      [1048, tearY - 40],
      [1048, tearY + 40],
    ]) {
      expect(pixel(image, x, y)).toMatchObject({ ...edge, a: 255 });
    }
    expect(pixel(image, 540, 400)).toMatchObject({ ...bg, a: 255 });
  });
});
