const calls: { op: string; size?: unknown; format?: unknown }[] = [];

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }),
}));

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate(uri: string) {
      calls.push({ op: 'manipulate' });
      return {
        resize(size: unknown) {
          calls.push({ op: 'resize', size });
          return this;
        },
        async renderAsync() {
          calls.push({ op: 'render' });
          return {
            width: 1920,
            height: 1440,
            release() {
              calls.push({ op: 'release-image' });
            },
            async saveAsync(options: { format?: string }) {
              calls.push({ op: 'save', format: options.format });
              return { uri: 'file:///bounded.jpg', width: 1920, height: 1440 };
            },
          };
        },
        release() {
          calls.push({ op: 'release-context' });
        },
      };
    },
  },
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    exists = false;
    constructor(uri: string) {
      this.uri = uri;
    }
    async bytes() {
      const { minimalJpeg } = require('@/images/pixels');
      return this.uri === 'file:///bounded.jpg' ? minimalJpeg(1920, 1440) : minimalJpeg(4000, 3000);
    }
    delete() {}
    create() {}
    write() {}
  }
  return { File, Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///doc' } } };
});

jest.mock('@/images/files', () => ({
  removeImages: async () => {},
  tempImageRelative: () => 'images/tmp/bounded.jpg',
  writeImageBytes: async () => {},
}));

import { manipulateBounds, storePickedStill } from '@/images/pick';

describe('manipulate 缩放上限', () => {
  it('4000×3000 在第一次解码前就把最长边收到 1920', async () => {
    calls.length = 0;
    expect(manipulateBounds(4000, 3000)).toEqual({
      maxWidth: 1920,
      maxHeight: 1920,
      resize: { width: 1920 },
    });
    expect(manipulateBounds(3000, 4000).resize).toEqual({ height: 1920 });
    const stored = await storePickedStill('file:///camera.jpg', 4000, 3000);
    expect(stored.width).toBe(1920);
    expect(stored.height).toBe(1440);
    const resizeAt = calls.findIndex((call) => call.op === 'resize');
    const renderAt = calls.findIndex((call) => call.op === 'render');
    expect(calls[resizeAt]).toEqual({ op: 'resize', size: { width: 1920 } });
    expect(resizeAt).toBeGreaterThanOrEqual(0);
    expect(resizeAt).toBeLessThan(renderAt);
    expect(calls.filter((call) => call.op === 'render')).toHaveLength(1);
  });
});
