const mockCalls: { op: string; uri?: string; size?: { width?: number; height?: number }; format?: string; width?: number; height?: number }[] = [];
const mockWritten: { path: string; bytes: Uint8Array }[] = [];

type ProbeState = { alpha: number; width: number; height: number };

function mockState(): ProbeState {
  return (globalThis as { __gyProbe?: ProbeState }).__gyProbe ?? { alpha: 255, width: 1080, height: 2400 };
}

function mockConcat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function mockChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(Uint8Array.from(type.split('').map((char) => char.charCodeAt(0))), 4);
  out.set(data, 8);
  return out;
}

function mockPngOf(width: number, height: number, alpha: number): Uint8Array {
  const { deflateSync } = require('fflate') as typeof import('fflate');
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = [0, 9, 8, 7, alpha];
  return mockConcat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    mockChunk('IHDR', ihdr),
    mockChunk('IDAT', deflateSync(Uint8Array.from(raw))),
    mockChunk('IEND', new Uint8Array()),
  ]);
}

function mockHeaderPng(width: number, height: number): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return mockConcat([
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    mockChunk('IHDR', ihdr),
    mockChunk('IDAT', Uint8Array.from([0])),
    mockChunk('IEND', new Uint8Array()),
  ]);
}

function mockScaled(resize: { width?: number; height?: number } | null, source: { width: number; height: number }) {
  if (!resize) return { width: source.width, height: source.height };
  if (resize.height) return { width: Math.max(1, Math.round((source.width * resize.height) / source.height)), height: resize.height };
  const width = resize.width ?? source.width;
  return { width, height: Math.max(1, Math.round((source.height * width) / source.width)) };
}

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }) }));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate(uri: string) {
      mockCalls.push({ op: 'manipulate', uri });
      let resize: { width?: number; height?: number } | null = null;
      return {
        resize(size: { width?: number; height?: number }) {
          resize = size;
          mockCalls.push({ op: 'resize', size });
          return this;
        },
        async renderAsync() {
          const source = mockState();
          const size = mockScaled(resize, source);
          resize = null;
          mockCalls.push({ op: 'render', width: size.width, height: size.height });
          return {
            width: size.width,
            height: size.height,
            release() {
              mockCalls.push({ op: 'release-image' });
            },
            async saveAsync(options: { format?: string }) {
              const { minimalJpeg } = require('@/images/pixels') as typeof import('@/images/pixels');
              const current = mockState();
              const bytes = options.format === 'png' ? mockPngOf(1, 1, current.alpha) : minimalJpeg(size.width, size.height);
              const out = `file:///out-${mockCalls.length}.${options.format}`;
              mockCalls.push({ op: 'save', format: options.format, uri: out, width: size.width, height: size.height });
              (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.set(out, bytes);
              return { uri: out, width: size.width, height: size.height };
            },
          };
        },
        release() {
          mockCalls.push({ op: 'release-context' });
        },
      };
    },
  },
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    exists = false;
    constructor(uri: string | { uri: string }, name?: string) {
      this.uri = typeof uri === 'string' ? (name ? `${uri}/${name}` : uri) : `${uri.uri}/${name ?? ''}`;
    }
    async bytes() {
      if ((globalThis as { __gyThrowBytes?: boolean }).__gyThrowBytes && this.uri.startsWith('file:///out-')) throw new Error('bytes');
      const table = (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes;
      return table?.get(this.uri) ?? mockHeaderPng(mockState().width, mockState().height);
    }
    delete() {
      this.exists = false;
      (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.delete(this.uri);
    }
    create() {
      this.exists = true;
    }
    write(bytes: Uint8Array) {
      this.exists = true;
      (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.set(this.uri, bytes);
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///doc' } } };
});

jest.mock('@/images/files', () => ({
  removeImages: async () => {},
  tempImageRelative: (ext?: string) => `images/tmp/still.${ext === 'png' ? 'png' : 'jpg'}`,
  writeImageBytes: async (path: string, bytes: Uint8Array) => {
    mockWritten.push({ path, bytes });
  },
}));

import { pngHasTransparentPixel } from '@/images/still';
import { storePickedStill } from '@/images/pick';

function roundedCornerPng(width: number, height: number, radius: number): { bytes: Uint8Array; clear: number } {
  const { zlibSync } = require('fflate') as typeof import('fflate');
  const stride = width * 4;
  const raw = new Uint8Array(height * (stride + 1));
  let clear = 0;
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = y * (stride + 1) + 1 + x * 4;
      const corner =
        (x < radius && y < radius) ||
        (x >= width - radius && y < radius) ||
        (x < radius && y >= height - radius) ||
        (x >= width - radius && y >= height - radius);
      raw[offset] = 210;
      raw[offset + 1] = 214;
      raw[offset + 2] = 208;
      raw[offset + 3] = corner ? 0 : 255;
      if (corner) clear += 1;
    }
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return { bytes: mockConcat([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), mockChunk('IHDR', ihdr), mockChunk('IDAT', zlibSync(raw)), mockChunk('IEND', new Uint8Array())]), clear };
}

function prepare(alpha: number, width: number, height: number) {
  mockCalls.length = 0;
  mockWritten.length = 0;
  (globalThis as { __gyProbe?: ProbeState }).__gyProbe = { alpha, width, height };
  (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes = new Map();
}

describe('文件头带 alpha 的大图直接存 PNG', () => {
  it('1080×2400 的截图即使像素看起来不透明，也不再用 128 探测图改存 JPEG', async () => {
    prepare(255, 1080, 2400);
    const stored = await storePickedStill('file:///shot.png', 1080, 2400);
    expect(stored.path).toMatch(/\.png$/);
    expect(mockWritten[0]?.bytes[0]).toBe(137);
    expect(mockCalls.filter((call) => call.op === 'manipulate')).toHaveLength(1);
    expect(mockCalls.filter((call) => call.op === 'resize').map((call) => call.size)).toEqual([{ height: 1920 }]);
    const saves = mockCalls.filter((call) => call.op === 'save');
    expect(saves.map((call) => call.format)).toEqual(['png']);
    expect(saves[0]?.height).toBe(1920);
    expect(mockCalls.some((call) => call.format === 'jpeg')).toBe(false);
  });

  it('透明贴纸保存透明 PNG，不在 JS 里铺白', async () => {
    prepare(0, 2400, 2400);
    const stored = await storePickedStill('file:///sticker.png', 2400, 2400);
    expect(stored.path).toMatch(/\.png$/);
    expect(mockWritten[0]?.bytes[0]).toBe(137);
    expect(mockCalls.filter((call) => call.op === 'manipulate')).toHaveLength(1);
    expect(mockCalls.filter((call) => call.op === 'resize').map((call) => call.size)).toEqual([{ width: 1920 }]);
    expect(mockCalls.filter((call) => call.op === 'save').map((call) => call.format)).toEqual(['png']);
    expect(mockCalls.some((call) => call.format === 'jpeg')).toBe(false);
  });

  it('只有 ≤10px 透明圆角、探测图已全不透明时，仍存透明 PNG，不留探测图', async () => {
    const width = 1920;
    const height = 400;
    const radius = 10;
    const fixture = roundedCornerPng(width, height, radius);
    expect(radius).toBeLessThanOrEqual(10);
    expect(fixture.clear).toBe(radius * radius * 4);
    expect(pngHasTransparentPixel(fixture.bytes)).toBe(true);
    prepare(255, width, height);
    (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.set('file:///rounded.png', fixture.bytes);
    const stored = await storePickedStill('file:///rounded.png', width, height);
    expect(stored.path).toMatch(/\.png$/);
    expect(mockWritten[0]?.bytes[0]).toBe(137);
    expect(mockCalls.filter((call) => call.op === 'save').map((call) => call.format)).toEqual(['png']);
    expect(mockCalls.some((call) => call.op === 'save' && ((call.width ?? 999) <= 128 || (call.height ?? 999) <= 128))).toBe(false);
    const left = [...((globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.keys() ?? [])];
    expect(left.filter((uri) => uri.includes('/cache/') || uri.includes('strip') || uri.includes('probe') || uri.startsWith('file:///out-'))).toEqual([]);
  });

  it('读出保存结果失败时也删掉临时文件', async () => {
    prepare(255, 1080, 2400);
    (globalThis as { __gyThrowBytes?: boolean }).__gyThrowBytes = true;
    await expect(storePickedStill('file:///shot.png', 1080, 2400)).rejects.toBeTruthy();
    const left = [...((globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes?.keys() ?? [])];
    expect(left.filter((uri) => uri.startsWith('file:///out-'))).toEqual([]);
    (globalThis as { __gyThrowBytes?: boolean }).__gyThrowBytes = false;
  });
});
