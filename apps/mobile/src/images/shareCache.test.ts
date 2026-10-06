const mockNodes = new Map<string, 'dir' | 'file'>();

function mockUri(base: { uri?: string } | string, parts: string[]): string {
  const root = typeof base === 'string' ? base : (base.uri ?? '');
  return [root.replace(/\/$/, ''), ...parts].filter((part) => part.length > 0).join('/');
}

jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(base: { uri?: string } | string, ...parts: string[]) {
      this.uri = mockUri(base, parts);
    }
    get exists() {
      return mockNodes.get(this.uri) === 'dir';
    }
    list() {
      const prefix = `${this.uri}/`;
      const children: (Directory | File)[] = [];
      for (const [uri, kind] of mockNodes) {
        if (!uri.startsWith(prefix)) continue;
        const rest = uri.slice(prefix.length);
        if (rest.length === 0 || rest.includes('/')) continue;
        children.push(kind === 'dir' ? new Directory(uri) : new File(uri));
      }
      return children;
    }
    create() {
      mockNodes.set(this.uri, 'dir');
    }
    delete() {
      const prefix = `${this.uri}/`;
      for (const uri of [...mockNodes.keys()]) {
        if (uri === this.uri || uri.startsWith(prefix)) mockNodes.delete(uri);
      }
    }
  }
  class File {
    uri: string;
    constructor(base: { uri?: string } | string, ...parts: string[]) {
      this.uri = mockUri(base, parts);
    }
    get exists() {
      return mockNodes.get(this.uri) === 'file';
    }
    delete() {
      mockNodes.delete(this.uri);
    }
  }
  return {
    Directory,
    File,
    Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///doc' } },
  };
});

const { sweepStartupImages } = require('./files');

describe('冷启动清掉分享缓存目录', () => {
  beforeEach(() => {
    mockNodes.clear();
    mockNodes.set('file:///cache', 'dir');
    mockNodes.set('file:///cache/share-0-0', 'dir');
    mockNodes.set('file:///cache/share-0-0/观阅-分享-2026-10-06-132405.png', 'file');
    mockNodes.set('file:///cache/share-abc', 'dir');
    mockNodes.set('file:///cache/keep-me', 'dir');
    mockNodes.set('file:///cache/观阅-分享-2026-10-05-123456.png', 'file');
    mockNodes.set('file:///cache/notes.txt', 'file');
  });

  it('删掉 share- 开头的缓存目录，别的目录和文件留着', async () => {
    await sweepStartupImages([]);
    expect(mockNodes.has('file:///cache/share-0-0')).toBe(false);
    expect(mockNodes.has('file:///cache/share-0-0/观阅-分享-2026-10-06-132405.png')).toBe(false);
    expect(mockNodes.has('file:///cache/share-abc')).toBe(false);
    expect(mockNodes.has('file:///cache/观阅-分享-2026-10-05-123456.png')).toBe(false);
    expect(mockNodes.has('file:///cache/keep-me')).toBe(true);
    expect(mockNodes.has('file:///cache/notes.txt')).toBe(true);
  });
});
