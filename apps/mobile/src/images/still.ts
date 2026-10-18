import { deflateSync, inflateSync, unzlibSync } from 'fflate';

const PNG_SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

function isGif(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false;
  const sig = String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0, bytes[4] ?? 0, bytes[5] ?? 0);
  return sig === 'GIF87a' || sig === 'GIF89a';
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return fourcc(bytes, 0) === 'RIFF' && fourcc(bytes, 8) === 'WEBP';
}

function fourcc(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(bytes[offset] ?? 0, bytes[offset + 1] ?? 0, bytes[offset + 2] ?? 0, bytes[offset + 3] ?? 0);
}

function le32(value: number): Uint8Array {
  return Uint8Array.from([value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]);
}

function readLe32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16) | ((bytes[offset + 3] ?? 0) << 24);
}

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

function skipSubBlocks(bytes: Uint8Array, index: number): number {
  while (index < bytes.length) {
    const size = bytes[index] ?? 0;
    index += 1;
    if (size === 0) return index;
    index += size;
    if (index > bytes.length) return -1;
  }
  return -1;
}

/** 只留第一帧图像描述符，末尾补上 trailer。第二帧及之后丢掉。 */
export function gifFirstFrame(bytes: Uint8Array): Uint8Array | null {
  if (!isGif(bytes) || bytes.length < 13) return null;
  const packed = bytes[10] ?? 0;
  const globalColors = (packed & 0x80) !== 0 ? 3 * (2 << (packed & 7)) : 0;
  let index = 13 + globalColors;
  if (index > bytes.length) return null;
  while (index < bytes.length) {
    const marker = bytes[index];
    if (marker === 0x3b) {
      const out = bytes.slice(0, index + 1);
      return out;
    }
    if (marker === 0x21) {
      index += 2;
      index = skipSubBlocks(bytes, index);
      if (index < 0) return null;
      continue;
    }
    if (marker === 0x2c) {
      const headerEnd = index + 10;
      if (headerEnd > bytes.length) return null;
      const imagePacked = bytes[headerEnd - 1] ?? 0;
      index = headerEnd;
      if ((imagePacked & 0x80) !== 0) {
        index += 3 * (2 << (imagePacked & 7));
        if (index > bytes.length) return null;
      }
      index += 1;
      index = skipSubBlocks(bytes, index);
      if (index < 0) return null;
      const out = new Uint8Array(index + 1);
      out.set(bytes.subarray(0, index));
      out[index] = 0x3b;
      return out;
    }
    return null;
  }
  return null;
}

interface RiffChunk {
  type: string;
  data: Uint8Array;
}

function walkRiff(bytes: Uint8Array, start: number, end: number): RiffChunk[] | null {
  const chunks: RiffChunk[] = [];
  let index = start;
  while (index + 8 <= end) {
    const type = fourcc(bytes, index);
    const size = readLe32(bytes, index + 4);
    const dataStart = index + 8;
    const dataEnd = dataStart + size;
    if (size < 0 || dataEnd > end) return null;
    chunks.push({ type, data: bytes.subarray(dataStart, dataEnd) });
    index = dataEnd + (size & 1);
  }
  return chunks;
}

function riffChunk(type: string, data: Uint8Array): Uint8Array {
  const pad = data.length & 1 ? new Uint8Array(1) : new Uint8Array();
  return concat([fourccBytes(type), le32(data.length), data, pad]);
}

function fourccBytes(type: string): Uint8Array {
  return Uint8Array.from([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]);
}

function wrapWebp(chunks: readonly RiffChunk[]): Uint8Array {
  const body = concat(chunks.map((chunk) => riffChunk(chunk.type, chunk.data)));
  return concat([fourccBytes('RIFF'), le32(4 + body.length), fourccBytes('WEBP'), body]);
}

/** 动画 WebP 只留第一帧里的 VP8 / VP8L。已经是静图则原样返回。 */
export function webpFirstFrame(bytes: Uint8Array): Uint8Array | null {
  if (!isWebp(bytes)) return null;
  const chunks = walkRiff(bytes, 12, bytes.length);
  if (!chunks) return null;
  const frames = chunks.filter((chunk) => chunk.type === 'ANMF');
  if (frames.length === 0) return bytes;
  const frame = frames[0];
  if (!frame || frame.data.length < 16) return null;
  const inner = walkRiff(frame.data, 16, frame.data.length);
  if (!inner) return null;
  const bitstream = inner.find((chunk) => chunk.type === 'VP8 ' || chunk.type === 'VP8L');
  if (!bitstream) return null;
  const alpha = inner.find((chunk) => chunk.type === 'ALPH');
  if (!alpha) return wrapWebp([bitstream]);
  const width = 1 + (frame.data[6] ?? 0) + ((frame.data[7] ?? 0) << 8) + ((frame.data[8] ?? 0) << 16);
  const height = 1 + (frame.data[9] ?? 0) + ((frame.data[10] ?? 0) << 8) + ((frame.data[11] ?? 0) << 16);
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x10;
  vp8x[4] = (width - 1) & 255;
  vp8x[5] = ((width - 1) >> 8) & 255;
  vp8x[6] = ((width - 1) >> 16) & 255;
  vp8x[7] = (height - 1) & 255;
  vp8x[8] = ((height - 1) >> 8) & 255;
  vp8x[9] = ((height - 1) >> 16) & 255;
  return wrapWebp([{ type: 'VP8X', data: vp8x }, alpha, bitstream]);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = fourccBytes(type);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  const signed = new Uint8Array(4 + data.length);
  signed.set(typeBytes, 0);
  signed.set(data, 4);
  view.setUint32(8 + data.length, crc32(signed));
  return out;
}

interface PngImage {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  idat: Uint8Array;
  palette: Uint8Array | null;
  trns: Uint8Array | null;
}

function readPng(bytes: Uint8Array): PngImage | null {
  if (!isPng(bytes)) return null;
  let index = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let seenHeader = false;
  const idat: Uint8Array[] = [];
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  while (index + 8 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + index, 8);
    const length = view.getUint32(0);
    const type = fourcc(bytes, index + 4);
    const dataStart = index + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) return null;
    const data = bytes.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (data.length < 13) return null;
      const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
      width = header.getUint32(0);
      height = header.getUint32(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
      seenHeader = width > 0 && height > 0;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IEND') {
      break;
    }
    index = dataEnd + 4;
  }
  if (!seenHeader) return null;
  return { width, height, bitDepth, colorType, interlace, idat: concat(idat), palette, trns };
}

function pngHasAlpha(image: PngImage): boolean {
  return image.colorType === 4 || image.colorType === 6 || image.trns != null;
}

/** 只看 IHDR / tRNS。颜色类型 6 的系统截图也会命中，不能据此整张铺白。 */
export function pngMayBeTransparent(bytes: Uint8Array): boolean {
  const image = readPng(bytes);
  return Boolean(image && pngHasAlpha(image));
}

function pixelIsTransparent(image: PngImage, pixels: Uint8Array, index: number): boolean {
  const channels = channelsFor(image.colorType);
  if (!channels) return true;
  const pixel = index * channels;
  if (image.colorType === 6) return (pixels[pixel + 3] ?? 255) < 255;
  if (image.colorType === 4) return (pixels[pixel + 1] ?? 255) < 255;
  if (image.colorType === 2) {
    const keyR = sample16(image.trns, 0);
    const keyG = sample16(image.trns, 2);
    const keyB = sample16(image.trns, 4);
    if (keyR == null || keyG == null || keyB == null) return false;
    return (pixels[pixel] ?? 0) === keyR && (pixels[pixel + 1] ?? 0) === keyG && (pixels[pixel + 2] ?? 0) === keyB;
  }
  if (image.colorType === 0) {
    const key = sample16(image.trns, 0);
    return key != null && (pixels[pixel] ?? 0) === key;
  }
  const color = pixels[pixel] ?? 0;
  return Boolean(image.trns && color < image.trns.length && (image.trns[color] ?? 255) < 255);
}

/** 缩小后的像素里只要有一个透明点就停。全部不透明返回 false。 */
export function pngHasTransparentPixel(bytes: Uint8Array): boolean {
  const image = readPng(bytes);
  if (!image || !pngHasAlpha(image)) return false;
  if (image.bitDepth !== 8 || image.interlace !== 0) return true;
  const channels = channelsFor(image.colorType);
  if (!channels) return true;
  let raw: Uint8Array;
  try {
    try {
      raw = unzlibSync(image.idat);
    } catch {
      raw = inflateSync(image.idat);
    }
  } catch {
    return true;
  }
  let found = false;
  const pixels = unfilter(raw, image.height, image.width * channels, channels, (row) => {
    for (let index = 0; index < image.width; index += 1) {
      if (!pixelIsTransparent(image, row, index)) continue;
      found = true;
      return true;
    }
    return false;
  });
  if (!pixels) return true;
  return found;
}

/**
 * 原生已经缩到最长边之内的 PNG。
 * 有透明像素才在 JS 里铺白；截图这种全不透明的 RGBA 原样交回，调用方用原生转 JPEG。
 */
export function flattenIfTransparent(bytes: Uint8Array): { flattened: boolean; bytes: Uint8Array } {
  if (!pngHasTransparentPixel(bytes)) return { flattened: false, bytes };
  const flat = pngOnWhite(bytes);
  if (!flat) throw new Error('png');
  return { flattened: true, bytes: flat };
}

export type StillRoute = { kind: 'bytes'; bytes: Uint8Array } | { kind: 'alpha-probe'; width: number; height: number };

/** 大图只根据文件头分流。真正铺白留到原生缩小之后。 */
export function routeStill(bytes: Uint8Array): StillRoute {
  if (isPng(bytes)) {
    const image = readPng(bytes);
    if (image && pngHasAlpha(image) && !flattenPngInJs(image.width, image.height)) {
      return { kind: 'alpha-probe', width: image.width, height: image.height };
    }
  }
  return { kind: 'bytes', bytes: prepareStillBytes(bytes) };
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const pa = Math.abs(estimate - left);
  const pb = Math.abs(estimate - up);
  const pc = Math.abs(estimate - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

function unfilter(raw: Uint8Array, height: number, stride: number, bpp: number, stop?: (row: Uint8Array) => boolean): Uint8Array | null {
  const expected = height * (stride + 1);
  if (raw.length < expected) return null;
  const out = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const row = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[y * (stride + 1) + 1 + x] ?? 0;
      const left = x >= bpp ? (row[x - bpp] ?? 0) : 0;
      const up = prev ? (prev[x] ?? 0) : 0;
      const upLeft = prev && x >= bpp ? (prev[x - bpp] ?? 0) : 0;
      if (filter === 0) row[x] = value;
      else if (filter === 1) row[x] = (value + left) & 255;
      else if (filter === 2) row[x] = (value + up) & 255;
      else if (filter === 3) row[x] = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) row[x] = (value + paeth(left, up, upLeft)) & 255;
      else return null;
    }
    if (stop?.(row)) return out;
  }
  return out;
}

function overWhite(channel: number, alpha: number): number {
  return Math.round((channel * alpha + 255 * (255 - alpha)) / 255);
}

function channelsFor(colorType: number): number | null {
  if (colorType === 0 || colorType === 3) return 1;
  if (colorType === 2) return 3;
  if (colorType === 4) return 2;
  if (colorType === 6) return 4;
  return null;
}

function sample16(bytes: Uint8Array | null, offset: number): number | null {
  if (!bytes || offset + 1 >= bytes.length) return null;
  const high = bytes[offset] ?? 0;
  const low = bytes[offset + 1] ?? 0;
  if (high !== 0) return null;
  return low;
}

function rgbFromPixel(image: PngImage, pixels: Uint8Array, index: number): [number, number, number] | null {
  const channels = channelsFor(image.colorType);
  if (!channels) return null;
  const pixel = index * channels;
  if (image.colorType === 6) {
    const alpha = pixels[pixel + 3] ?? 0;
    return [overWhite(pixels[pixel] ?? 0, alpha), overWhite(pixels[pixel + 1] ?? 0, alpha), overWhite(pixels[pixel + 2] ?? 0, alpha)];
  }
  if (image.colorType === 4) {
    const gray = pixels[pixel] ?? 0;
    const alpha = pixels[pixel + 1] ?? 0;
    const value = overWhite(gray, alpha);
    return [value, value, value];
  }
  if (image.colorType === 2) {
    const red = pixels[pixel] ?? 0;
    const green = pixels[pixel + 1] ?? 0;
    const blue = pixels[pixel + 2] ?? 0;
    const keyR = sample16(image.trns, 0);
    const keyG = sample16(image.trns, 2);
    const keyB = sample16(image.trns, 4);
    if (keyR == null || keyG == null || keyB == null) return [red, green, blue];
    if (red === keyR && green === keyG && blue === keyB) return [255, 255, 255];
    return [red, green, blue];
  }
  if (image.colorType === 0) {
    const gray = pixels[pixel] ?? 0;
    const key = sample16(image.trns, 0);
    if (key != null && gray === key) return [255, 255, 255];
    return [gray, gray, gray];
  }
  const palette = image.palette;
  if (!palette) return null;
  const color = pixels[pixel] ?? 0;
  const red = palette[color * 3] ?? 0;
  const green = palette[color * 3 + 1] ?? 0;
  const blue = palette[color * 3 + 2] ?? 0;
  const alpha = image.trns && color < image.trns.length ? (image.trns[color] ?? 255) : 255;
  return [overWhite(red, alpha), overWhite(green, alpha), overWhite(blue, alpha)];
}

function encodeRgbPng(width: number, height: number, rgb: Uint8Array): Uint8Array {
  const stride = width * 3;
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return concat([PNG_SIGNATURE, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', new Uint8Array())]);
}

/**
 * 只有小图才在 JS 里把透明铺成白色。
 * 1080×2400 的系统截图整张解开、再滤镜、再压回去，会把 JS 线程占满几十秒，缩略图就出不来。
 * 大图原样交给后面的原生解码，由它缩到最长边再存。
 */
export function flattenPngInJs(width: number, height: number): boolean {
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return false;
  return width * height <= 800 * 800;
}

/** 透明像素铺到 #FFFFFF，再写成不带 alpha 的 PNG。没有透明就返回 null，调用方沿用原字节。 */
export function pngOnWhite(bytes: Uint8Array): Uint8Array | null {
  const image = readPng(bytes);
  if (!image || !pngHasAlpha(image)) return null;
  if (image.bitDepth !== 8 || image.interlace !== 0) return null;
  const channels = channelsFor(image.colorType);
  if (!channels) return null;
  let raw: Uint8Array;
  try {
    // 系统截图的 IDAT 是 zlib。自己铺白后再写回去的是裸 deflate，两种都要能解开。
    try {
      raw = unzlibSync(image.idat);
    } catch {
      raw = inflateSync(image.idat);
    }
  } catch {
    return null;
  }
  const pixels = unfilter(raw, image.height, image.width * channels, channels);
  if (!pixels) return null;
  const rgb = new Uint8Array(image.width * image.height * 3);
  for (let index = 0; index < image.width * image.height; index += 1) {
    const color = rgbFromPixel(image, pixels, index);
    if (!color) return null;
    rgb[index * 3] = color[0];
    rgb[index * 3 + 1] = color[1];
    rgb[index * 3 + 2] = color[2];
  }
  return encodeRgbPng(image.width, image.height, rgb);
}

/**
 * GIF / 动画 WebP 只留第一帧。透明 PNG 铺白。
 * HEIC 和其他不认识的字节原样返回，交给后面的解码；解码失败由调用方收成「无法读取」。
 */
export function prepareStillBytes(bytes: Uint8Array): Uint8Array {
  if (isGif(bytes)) {
    const frame = gifFirstFrame(bytes);
    if (!frame) throw new Error('gif');
    return frame;
  }
  if (isWebp(bytes)) {
    const frame = webpFirstFrame(bytes);
    if (!frame) throw new Error('webp');
    return frame;
  }
  if (isPng(bytes)) {
    const image = readPng(bytes);
    if (image && pngHasAlpha(image)) {
      if (!flattenPngInJs(image.width, image.height)) return bytes;
      const flat = pngOnWhite(bytes);
      if (!flat) throw new Error('png');
      return flat;
    }
  }
  return bytes;
}
