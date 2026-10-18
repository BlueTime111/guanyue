const mockReleases: string[] = [];

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      return {
        async renderAsync() {
          return {
            width: 100,
            height: 80,
            release() {
              mockReleases.push('rendered');
            },
            async saveAsync() {
              throw new Error('save failed');
            },
          };
        },
        resize() {},
        release() {
          mockReleases.push('context');
        },
      };
    },
  },
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => ({
    canceled: false,
    assets: [{ uri: 'file:///picked.jpg', width: 100, height: 80 }],
  }),
}));

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    exists = false;
    constructor(uri: string) {
      this.uri = uri;
    }
    async bytes() {
      return Uint8Array.from([1, 2, 3, 4]);
    }
    delete() {}
    create() {}
    write() {}
  }
  class Directory {
    exists = true;
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } } };
});

import { pickRecordImages } from '@/images/pick';

describe('选图保存失败', () => {
  it('saveAsync 抛错时仍然 release 渲染结果，并记成读取失败', async () => {
    mockReleases.length = 0;
    const result = await pickRecordImages(1);
    expect(result).toEqual({ images: [], overflow: false, failure: 'read' });
    expect(mockReleases).toEqual(['rendered', 'context']);
  });
});
