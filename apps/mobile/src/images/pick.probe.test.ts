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
      const table = (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes;
      return table?.get(this.uri) ?? mockHeaderPng(mockState().width, mockState().height);
    }
    delete() {
      this.exists = false;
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

import { storePickedStill } from '@/images/pick';

function prepare(alpha: number, width: number, height: number) {
  mockCalls.length = 0;
  mockWritten.length = 0;
  (globalThis as { __gyProbe?: ProbeState }).__gyProbe = { alpha, width, height };
  (globalThis as { __gyBytes?: Map<string, Uint8Array> }).__gyBytes = new Map();
}

describe('大图只用小探测图看 alpha', () => {
  it('1080×2400 的不透明截图只扫最长边 128 的探测图，1920 那张直接转 JPEG', async () => {
    prepare(255, 1080, 2400);
    const stored = await storePickedStill('file:///shot.png', 1080, 2400);
    expect(stored.path).toMatch(/\.jpg$/);
    expect(mockWritten[0]?.bytes[0]).toBe(0xff);
    expect(mockCalls.filter((call) => call.op === 'manipulate')).toHaveLength(1);
    expect(mockCalls.filter((call) => call.op === 'resize').map((call) => call.size)).toEqual([{ height: 1920 }, { height: 128 }]);
    const saves = mockCalls.filter((call) => call.op === 'save');
    expect(saves.map((call) => call.format)).toEqual(['png', 'jpeg']);
    expect(saves[0]?.height).toBeLessThanOrEqual(128);
    expect(saves[1]?.height).toBe(1920);
  });

  it('探测图里有透明像素时保存透明 PNG，不在 JS 里铺白', async () => {
    prepare(0, 2400, 2400);
    const stored = await storePickedStill('file:///sticker.png', 2400, 2400);
    expect(stored.path).toMatch(/\.png$/);
    expect(mockWritten[0]?.bytes[0]).toBe(137);
    expect(mockCalls.filter((call) => call.op === 'manipulate')).toHaveLength(1);
    expect(mockCalls.filter((call) => call.op === 'resize').map((call) => call.size)).toEqual([{ width: 1920 }, { width: 128 }]);
    expect(mockCalls.filter((call) => call.op === 'save').map((call) => call.format)).toEqual(['png', 'png']);
    expect(mockCalls.some((call) => call.format === 'jpeg')).toBe(false);
  });
});
