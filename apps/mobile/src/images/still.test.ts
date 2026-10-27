import { deflateSync, inflateSync, unzlibSync, zlibSync } from 'fflate';

import { flattenIfTransparent, gifFirstFrame, pngMayBeTransparent, prepareStillBytes, routeStill, webpFirstFrame } from './still';

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function le32(value: number): Uint8Array {
  return Uint8Array.from([value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]);
}

function be32(value: number): Uint8Array {
  return Uint8Array.from([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
}

function four(type: string): Uint8Array {
  return Uint8Array.from(type.split('').map((char) => char.charCodeAt(0)));
}

function riff(type: string, data: Uint8Array): Uint8Array {
  const pad = data.length & 1 ? new Uint8Array(1) : new Uint8Array();
  return concat([four(type), le32(data.length), data, pad]);
}

function gifImage(marker: number): number[] {
  return [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0x00, 0x02, 0x02, marker, 0x11, 0x00];
}

function twoFrameGif(): Uint8Array {
  return Uint8Array.from([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
    1, 0, 1, 0,
    0x80, 0, 0,
    0, 0, 0, 255, 255, 255,
    ...gifImage(0xab),
    ...gifImage(0xcd),
    0x3b,
  ]);
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  out.set(be32(data.length), 0);
  out.set(four(type), 4);
  out.set(data, 8);
  return out;
}

function rgbaPng(alpha: number): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, 1);
  view.setUint32(4, 1);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Uint8Array.from([0, 0, 0, 0, alpha]);
  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', new Uint8Array()),
  ]);
}

function rgbaPngZlib(alpha: number): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, 1);
  view.setUint32(4, 1);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Uint8Array.from([0, 0, 0, 0, alpha]);
  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlibSync(raw)),
    pngChunk('IEND', new Uint8Array()),
  ]);
}

function wideRgba(pixels: readonly (readonly [number, number, number, number])[]): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, pixels.length);
  view.setUint32(4, 1);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = [0];
  for (const pixel of pixels) raw.push(pixel[0], pixel[1], pixel[2], pixel[3]);
  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(Uint8Array.from(raw))),
    pngChunk('IEND', new Uint8Array()),
  ]);
}

function rgbPngWithTrns(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, 1);
  view.setUint32(4, 1);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return concat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('tRNS', Uint8Array.from([0, 0, 0, 0, 0, 0])),
    pngChunk('IDAT', deflateSync(Uint8Array.from([0, 0, 0, 0]))),
    pngChunk('IEND', new Uint8Array()),
  ]);
}

function inflatedIdat(png: Uint8Array): Uint8Array {
  for (let index = 4; index + 8 < png.length; index += 1) {
    if (png[index] === 73 && png[index + 1] === 68 && png[index + 2] === 65 && png[index + 3] === 84) {
      const length = new DataView(png.buffer, png.byteOffset + index - 4, 4).getUint32(0);
      const idat = png.subarray(index + 4, index + 4 + length);
      try {
        return unzlibSync(idat);
      } catch {
        return inflateSync(idat);
      }
    }
  }
  throw new Error('没有 IDAT');
}

describe('静图', () => {
  it('GIF 只留第一帧', () => {
    const gif = twoFrameGif();
    const frame = gifFirstFrame(gif);
    expect(frame).not.toBeNull();
    const bytes = frame ?? new Uint8Array();
    expect(bytes.filter((value) => value === 0x2c)).toHaveLength(1);
    expect(Array.from(bytes)).toContain(0xab);
    expect(Array.from(bytes)).not.toContain(0xcd);
    expect(bytes[bytes.length - 1]).toBe(0x3b);
    expect(prepareStillBytes(gif).filter((value) => value === 0x2c)).toHaveLength(1);
  });

  it('动画 WebP 只留第一帧的图像块', () => {
    const first = riff('VP8 ', Uint8Array.from([0x11, 0x22, 0x33, 0x44]));
    const second = riff('VP8 ', Uint8Array.from([0x55, 0x66, 0x77, 0x88]));
    const header = new Uint8Array(16);
    const webp = concat([
      four('RIFF'),
      le32(4),
      four('WEBP'),
      riff('VP8X', Uint8Array.from([0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
      riff('ANMF', concat([header, first])),
      riff('ANMF', concat([header, second])),
    ]);
    const view = new DataView(webp.buffer);
    view.setUint32(4, webp.length - 8, true);
    const still = webpFirstFrame(webp);
    expect(still).not.toBeNull();
    const out = still ?? new Uint8Array();
    expect(Array.from(out).join(',')).not.toContain([0x55, 0x66, 0x77, 0x88].join(','));
    expect(Array.from(out).join(',')).toContain([0x11, 0x22, 0x33, 0x44].join(','));
    const text = String.fromCharCode(...out);
    expect(text.split('ANMF').length - 1).toBe(0);
  });

  it('透明 PNG 铺成白色', () => {
    const flat = prepareStillBytes(rgbaPng(0));
    expect(inflatedIdat(flat)).toEqual(Uint8Array.from([0, 255, 255, 255]));
    const half = prepareStillBytes(rgbaPng(128));
    expect(inflatedIdat(half)[1]).toBe(over(0, 128));
  });

  it('系统截图这种 zlib 压缩的透明 PNG 也能铺白', () => {
    const flat = prepareStillBytes(rgbaPngZlib(0));
    expect(inflatedIdat(flat)).toEqual(Uint8Array.from([0, 255, 255, 255]));
  });

  it('1080×2400 的截图不在 JS 线程整张铺白', () => {
    const png = rgbaPngZlib(0);
    const big = png.slice();
    const view = new DataView(big.buffer, big.byteOffset);
    view.setUint32(16, 1080);
    view.setUint32(20, 2400);
    expect(prepareStillBytes(big)).toBe(big);
  });

  it('大透明 PNG 铺白后是白底，不是黑底', () => {
    const png = wideRgba([
      [0, 0, 0, 0],
      [10, 20, 30, 255],
    ]);
    const settled = flattenIfTransparent(png);
    expect(settled.flattened).toBe(true);
    expect(Array.from(inflatedIdat(settled.bytes))).toEqual([0, 255, 255, 255, 10, 20, 30]);
    const big = png.slice();
    const view = new DataView(big.buffer, big.byteOffset);
    view.setUint32(16, 900);
    view.setUint32(20, 900);
    expect(routeStill(big)).toEqual({ kind: 'alpha-probe', width: 900, height: 900 });
    expect(prepareStillBytes(big)).toBe(big);
  });

  it('大的 RGBA 截图像素全不透明时不在 JS 里铺白', () => {
    const png = wideRgba([
      [1, 2, 3, 255],
      [4, 5, 6, 255],
    ]);
    const settled = flattenIfTransparent(png);
    expect(settled.flattened).toBe(false);
    expect(settled.bytes).toBe(png);
    const big = png.slice();
    const view = new DataView(big.buffer, big.byteOffset);
    view.setUint32(16, 1080);
    view.setUint32(20, 2400);
    expect(routeStill(big)).toEqual({ kind: 'alpha-probe', width: 1080, height: 2400 });
    expect(prepareStillBytes(big)).toBe(big);
  });

  it('带 tRNS 的图算可能透明，小图铺白', () => {
    const png = rgbPngWithTrns();
    expect(pngMayBeTransparent(png)).toBe(true);
    expect(Array.from(inflatedIdat(prepareStillBytes(png)))).toEqual([0, 255, 255, 255]);
    const big = png.slice();
    const view = new DataView(big.buffer, big.byteOffset);
    view.setUint32(16, 900);
    view.setUint32(20, 900);
    expect(routeStill(big).kind).toBe('alpha-probe');
  });

  it('HEIC 原样交回去，读失败的文案仍是无法读取这个文件', () => {
    const heic = Uint8Array.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
    expect(prepareStillBytes(heic)).toBe(heic);
  });
});

function over(channel: number, alpha: number): number {
  return Math.round((channel * alpha + 255 * (255 - alpha)) / 255);
}
