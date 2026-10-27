/* eslint-disable @typescript-eslint/no-require-imports */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';

type CaptureOptions = { width: number; height: number };
const mockCaptureRef = jest.fn(async (_node: unknown, _options: CaptureOptions) => 'file:///tmp/share.png');
const mockNativeSave = jest.fn(async (_uri: string, _fileName: string) => {});
const mockShareAsync = jest.fn(async (_uri: string) => {});
const mockIsAvailable = jest.fn(async () => true);
const mockLiveFiles = new Map<string, boolean>();
const mockDeletedUris: string[] = [];
const mockCopiedUris: string[] = [];
let mockCopyHold: ((uri: string) => Promise<void>) | null = null;
let mockCopyRejectExisting = false;
function defaultShareDirId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  return `id-${Math.random().toString(16).slice(2)}`;
}
let mockShareDirId: () => string = defaultShareDirId;
const mockToast = jest.fn();
const mockSaveLabels: string[] = [];

function mockUri(args: unknown[]): string {
  if (args.length === 1 && typeof args[0] === 'string' && args[0].includes('://')) return args[0];
  const parts = args.map((arg) => {
    if (typeof arg === 'string') return arg.replace(/^file:\/\/\//, '').replace(/^\/+/, '');
    if (arg && typeof arg === 'object' && 'uri' in arg) return String((arg as { uri: string }).uri).replace(/^file:\/\/\//, '').replace(/^\/+/, '');
    return '';
  });
  return `file:///${parts.filter((part) => part.length > 0).join('/')}`;
}
const mockPlatform = {
  OS: 'android',
  Version: 33 as string | number,
  select: (options: { android?: unknown; default?: unknown }) => options.android ?? options.default,
};

jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => ({ getFirstAsync: async () => null }),
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: (node: unknown, options: CaptureOptions) => mockCaptureRef(node, options),
}));

jest.mock('expo-modules-core', () => ({
  requireNativeModule: () => ({ saveToGallery: (uri: string, fileName: string) => mockNativeSave(uri, fileName) }),
}));

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref: props.ref ?? ref }, props.children));
    C.displayName = name;
    return C;
  };
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    ScrollView: host('ScrollView'),
    Modal: React.forwardRef((props: any, ref: any) => (props.visible === false ? null : h('Modal', { ...props, ref: props.ref ?? ref }, props.children))),
    ActivityIndicator: host('ActivityIndicator'),
    Pressable: React.forwardRef((props: any, ref: any) => {
      if (props.accessibilityLabel === '保存到相册' || props.accessibilityLabel === '正在保存') mockSaveLabels.push(props.accessibilityLabel);
      return h('Pressable', { ...props, ref: props.ref ?? ref }, props.children);
    }),
    Platform: mockPlatform,
    StyleSheet: { create: (styles: any) => styles, flatten: (style: any) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: any) => h('Icon', props) };
});
jest.mock('@/components/ui', () => {
  const actual = jest.requireActual('@/components/ui');
  const { createElement: h } = require('react');
  return {
    ...actual,
    useToast: () => {
      const real = actual.useToast();
      return (input: { message: string; tone: string }) => {
        mockToast(input);
        real(input);
      };
    },
    PrimaryButton: (props: any) => h('PrimaryButton', props),
  };
});
jest.mock('@/components/Ticket', () => ({ SERIF: 'serif' }));
jest.mock('@/share/ShareTicket', () => {
  const { createElement: h } = require('react');
  return { ShareTicket: (props: any) => h('ShareTicket', props) };
});
jest.mock('@/images/files', () => ({ clearShareTemps() {} }));
jest.mock('@/lib/id', () => ({ createId: () => mockShareDirId() }));
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 1_700_000_000_000 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: async () => {} }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailable(),
  shareAsync: (uri: string) => mockShareAsync(uri),
}));
jest.mock('expo-file-system', () => ({
  File: class File {
    uri: string;
    constructor(...args: unknown[]) {
      this.uri = mockUri(args);
    }
    get exists() {
      return mockLiveFiles.get(this.uri) === true;
    }
    delete() {
      mockDeletedUris.push(this.uri);
      mockLiveFiles.delete(this.uri);
    }
    async copy(dest?: { uri: string }) {
      const target = dest?.uri ?? this.uri;
      if (mockCopyRejectExisting && mockLiveFiles.get(target) === true) throw new Error('exists');
      mockLiveFiles.set(target, true);
      mockCopiedUris.push(target);
      if (mockCopyHold) await mockCopyHold(target);
    }
  },
  Directory: class Directory {
    uri: string;
    constructor(...args: unknown[]) {
      this.uri = mockUri(args);
    }
    get exists() {
      return mockLiveFiles.get(this.uri) === true;
    }
    create() {
      mockLiveFiles.set(this.uri, true);
    }
    delete() {
      mockDeletedUris.push(this.uri);
      const prefix = `${this.uri}/`;
      for (const key of [...mockLiveFiles.keys()]) {
        if (key === this.uri || key.startsWith(prefix)) mockLiveFiles.delete(key);
      }
    }
  },
  Paths: { cache: 'cache' },
}));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { ThemeProvider } = require('@/theme/Theme');
const { SharePreview } = require('./SharePreview');
const { sharePngFileName } = require('./name');

const FROZEN = Date.parse('2026-10-06T13:24:05+08:00');

function flatten(style: any): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  if (typeof style === 'function') return {};
  return style;
}

function renderPreview(overrides: { note?: string; images?: string[]; title?: string; forced?: 'light' | 'dark' } = {}) {
  let tree: any;
  const props = {
    visible: true,
    onClose() {},
    title: overrides.title ?? '哆啦',
    type: 'MANGA' as const,
    note: overrides.note ?? '',
    recordedAt: 1_700_000_000_000,
    images: overrides.images ?? [],
  };
  act(() => {
    tree = TR.create(
      createElement(ThemeProvider, { forced: overrides.forced ?? 'light' }, createElement(SharePreview, props)),
      { createNodeMock: () => ({}) },
    );
  });
  tree.previewProps = props;
  tree.scheme = overrides.forced ?? 'light';
  return tree;
}

function replacePreview(tree: any, overrides: { note?: string; images?: string[]; title?: string; forced?: 'light' | 'dark'; visible?: boolean }) {
  const props = { ...tree.previewProps, ...overrides };
  delete props.forced;
  const scheme = overrides.forced ?? tree.scheme ?? 'light';
  act(() => {
    tree.update(createElement(ThemeProvider, { forced: scheme }, createElement(SharePreview, props)));
  });
  tree.previewProps = props;
  tree.scheme = scheme;
}

function shotOf(tree: any) {
  const offscreen = tree.root.findAll((node: any) => node.type === 'View' && flatten(node.props.style).left === -4000)[0];
  return offscreen.findAll((node: any) => node.props.collapsable === false)[0];
}

async function drain() {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function layoutReady(tree: any) {
  const shot = shotOf(tree);
  act(() => {
    shot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
  });
  await act(async () => {
    jest.advanceTimersByTime(32);
  });
  await drain();
}

function saveButton(tree: any) {
  return tree.root.findAll((node: any) => node.type === 'Pressable' && (node.props.accessibilityLabel === '保存到相册' || node.props.accessibilityLabel === '正在保存'))[0];
}

function loadSlot(tree: any, key: string) {
  const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onImageLoad === 'function')[0];
  listening.props.onImageLoad(key);
}

function failSlot(tree: any, key: string) {
  const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onImageError === 'function')[0];
  listening.props.onImageError(key);
}

function dirOf(fileUri: string): string {
  return fileUri.slice(0, fileUri.lastIndexOf('/'));
}

function texts(tree: any): string[] {
  return tree.root.findAll((node: any) => node.type === 'Text').map((node: any) => {
    const children = node.props.children;
    return Array.isArray(children) ? children.join('') : String(children ?? '');
  });
}

function insideHost(node: any, type: string): boolean {
  let current = node;
  while (current) {
    if (current.type === type) return true;
    current = current.parent;
  }
  return false;
}

describe('保存到相册', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    jest.spyOn(Date, 'now').mockReturnValue(FROZEN);
    mockPlatform.Version = 33;
    mockCaptureRef.mockReset();
    mockCaptureRef.mockImplementation(async () => 'file:///tmp/share.png');
    mockNativeSave.mockReset();
    mockNativeSave.mockImplementation(async () => {});
    mockShareAsync.mockReset();
    mockIsAvailable.mockReset();
    mockIsAvailable.mockImplementation(async () => true);
    mockLiveFiles.clear();
    mockDeletedUris.length = 0;
    mockCopiedUris.length = 0;
    mockCopyHold = null;
    mockCopyRejectExisting = false;
    mockShareDirId = defaultShareDirId;
    mockToast.mockClear();
    mockSaveLabels.length = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('连点只调用一次原生保存', async () => {
    let release: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const button = saveButton(tree);
    await act(async () => {
      button.props.onPress();
      button.props.onPress();
    });
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
    });
    await drain();
  });

  it('生成中点击会等生成完成，并且不重复生成', async () => {
    let finish = (_uri: string) => {};
    mockCaptureRef.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const tree = renderPreview();
    const shot = shotOf(tree);
    act(() => {
      shot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).not.toHaveBeenCalled();
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    const button = saveButton(tree);
    expect(button.props.accessibilityLabel).toBe('正在保存');
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    const label = button.findAll((node: any) => node.type === 'Text')[0];
    expect(label.props.children).toBe('保存到相册');
    expect(flatten(label.props.style).opacity).toBe(0);
    expect(button.findAll((node: any) => node.type === 'ActivityIndicator').length).toBeGreaterThan(0);
    expect(mockNativeSave).not.toHaveBeenCalled();
    await act(async () => {
      finish('file:///tmp/share.png');
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toContain('已保存到相册');
  });

  it('成功和失败使用指定提示，uri 与文件名和分享一致', async () => {
    const fileName = sharePngFileName(FROZEN, 'Asia/Shanghai');
    const tree = renderPreview();
    await layoutReady(tree);
    const bar = tree.root.findAll((node: any) => node.type === 'View' && flatten(node.props.style).borderTopWidth === 1)[0];
    act(() => {
      bar.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 120 } } });
    });
    const copy = tree.root.findAll((node: any) => node.type === 'Pressable' && node.props.accessibilityLabel === '复制文字')[0];
    await act(async () => {
      copy.props.onPress();
    });
    await drain();
    const copied = tree.root.findAll((node: any) => node.props.accessibilityLiveRegion === 'polite')[0];
    expect(insideHost(copied, 'Modal')).toBe(true);
    expect(flatten(copied.props.style).bottom).toBe(140);
    expect(texts(tree)).toContain('已复制');
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(texts(tree)).toContain('已保存到相册');
    const saved = tree.root.findAll((node: any) => node.props.accessibilityLiveRegion === 'polite')[0];
    expect(insideHost(saved, 'Modal')).toBe(true);
    expect(flatten(saved.props.style).bottom).toBe(140);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/${fileName}$`)), fileName);
    expect(mockShareAsync).toHaveBeenCalledWith(mockNativeSave.mock.calls[0][0]);
    expect(mockNativeSave.mock.calls[0][0]).toBe(mockShareAsync.mock.calls[0][0]);
  });

  it('写入相册失败时提示没有保存成功', async () => {
    mockNativeSave.mockRejectedValueOnce(new Error('disk'));
    const tree = renderPreview();
    await layoutReady(tree);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(texts(tree).filter((line) => line === '没有保存成功，请再试一次')).toHaveLength(1);
    expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
    expect(texts(tree)).not.toContain('已保存到相册');
  });

  it('自动生成失败之后，连续两次保存失败都会再提示', async () => {
    mockCaptureRef.mockImplementation(async () => {
      throw new Error('render');
    });
    const tree = renderPreview();
    await layoutReady(tree);
    expect(texts(tree).filter((line) => line === '没有生成分享图，请再试一次')).toHaveLength(1);
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await act(async () => {
        saveButton(tree).props.onPress();
      });
      await act(async () => {
        jest.advanceTimersByTime(32);
      });
      await drain();
      expect(texts(tree).filter((line) => line === '没有生成分享图，请再试一次')).toHaveLength(1);
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
    }
  });

  it('生成失败只提示没有生成分享图', async () => {
    mockCaptureRef.mockImplementation(async () => {
      throw new Error('render');
    });
    const tree = renderPreview();
    await layoutReady(tree);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(texts(tree).filter((line) => line === '没有生成分享图，请再试一次')).toHaveLength(1);
    expect(texts(tree)).not.toContain('没有保存成功，请再试一次');
    expect(mockNativeSave).not.toHaveBeenCalled();
  });

  it('图片还没加载完就保存，ready 后只截一次，再分享同一张', async () => {
    const tree = renderPreview({ images: ['a.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await drain();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    const early = saveButton(tree);
    expect(early.props.disabled).toBe(true);
    await act(async () => {
      early.props.onPress();
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockNativeSave).not.toHaveBeenCalled();
    const waiting = saveButton(tree);
    expect(waiting.props.accessibilityLabel).toBe('保存到相册');
    expect(waiting.props.disabled).toBe(true);
    expect(waiting.findAll((node: any) => node.type === 'ActivityIndicator')).toHaveLength(0);
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(saveButton(tree).props.disabled).toBe(false);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
    expect(mockShareAsync.mock.calls[0][0]).toBe(mockNativeSave.mock.calls[0][0]);
  });

  it('失败时点保存没有动作也不转圈', async () => {
    const tree = renderPreview({ images: ['bad.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    act(() => {
      failSlot(tree, 'bad.jpg-0');
    });
    const button = saveButton(tree);
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toMatchObject({ busy: false, disabled: true });
    await act(async () => {
      button.props.onPress();
    });
    await drain();
    const after = saveButton(tree);
    expect(after.props.accessibilityLabel).toBe('保存到相册');
    expect(after.props.disabled).toBe(true);
    expect(after.findAll((node: any) => node.type === 'ActivityIndicator')).toHaveLength(0);
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('失败时点过的保存，重试成功后不会补上', async () => {
    const tree = renderPreview({ images: ['a.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    act(() => {
      failSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    const retry = tree.root.findAll((node: any) => node.props.accessibilityLabel === '重试')[0];
    act(() => {
      retry.props.onPress();
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(saveButton(tree).findAll((node: any) => node.type === 'ActivityIndicator')).toHaveLength(0);
  });

  it('第二次失败时保存同样关着', async () => {
    const tree = renderPreview({ images: ['bad.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    act(() => {
      failSlot(tree, 'bad.jpg-0');
    });
    const retry = tree.root.findAll((node: any) => node.props.accessibilityLabel === '重试')[0];
    act(() => {
      retry.props.onPress();
    });
    act(() => {
      failSlot(tree, 'bad.jpg-0');
    });
    const button = saveButton(tree);
    expect(button.props.disabled).toBe(true);
    await act(async () => {
      button.props.onPress();
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('图片就绪后再保存会写入相册', async () => {
    const tree = renderPreview({ images: ['a.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(saveButton(tree).props.disabled).toBe(false);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toContain('已保存到相册');
  });

  it('正文还在测量时点保存不会排队，量完后再点才保存', async () => {
    const tree = renderPreview({ note: '想起那时候' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(saveButton(tree).findAll((node: any) => node.type === 'ActivityIndicator')).toHaveLength(0);
    const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onMeasure === 'function')[0];
    await act(async () => {
      listening.props.onMeasure(['想起那时候']);
    });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).not.toHaveBeenCalled();
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  it('同一张图再点保存不重复写入，只提示已保存', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toContain('已保存到相册');
  });

  it('主题变了就清掉缓存，再保存会重新截图', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    expect(mockNativeSave).toHaveBeenCalledTimes(2);
  });

  it('正文变了就清掉缓存，再保存会重新截图', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { note: '想起那时候' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onMeasure === 'function')[0];
    await act(async () => {
      listening.props.onMeasure(['想起那时候']);
    });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    expect(mockNativeSave).toHaveBeenCalledTimes(2);
  });

  it('保存还没完成就关掉预览，不再提示也不写入相册', async () => {
    const pending: Array<(uri: string) => void> = [];
    mockCaptureRef.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          pending.push(resolve);
        }),
    );
    const errors: string[] = [];
    const spy = jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map((item) => String(item)).join(' '));
    });
    try {
      const tree = renderPreview();
      act(() => {
        shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
      });
      await act(async () => {
        jest.advanceTimersByTime(32);
      });
      await act(async () => {
        saveButton(tree).props.onPress();
      });
      replacePreview(tree, { visible: false });
      await act(async () => {
        pending[0]?.('file:///tmp/share.png');
      });
      await drain();
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      expect(mockNativeSave).not.toHaveBeenCalled();
      expect(mockToast).not.toHaveBeenCalled();
      expect(mockSaveLabels.slice(mockSaveLabels.lastIndexOf('正在保存') + 1)).not.toContain('保存到相册');
      expect(errors.join('\n')).not.toMatch(/unmounted component|Can't perform a React state update/);
    } finally {
      spy.mockRestore();
    }
  });

  it('关掉预览后，慢生成计时不会再改界面', async () => {
    mockCaptureRef.mockImplementation(() => new Promise(() => {}));
    const tree = renderPreview();
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('相册写入过程中关掉预览，写完也不提示，按钮也不恢复', async () => {
    let release: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    mockToast.mockClear();
    mockSaveLabels.length = 0;
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(saveButton(tree).props.accessibilityLabel).toBe('正在保存');
    const marked = mockSaveLabels.length;
    replacePreview(tree, { visible: false });
    await act(async () => {
      release();
    });
    await drain();
    expect(mockToast).not.toHaveBeenCalled();
    expect(mockSaveLabels.slice(marked)).not.toContain('保存到相册');
  });

  it('相册写入失败时已经关掉预览，不再提示没有保存成功', async () => {
    let rejectSave: (error: Error) => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((_resolve, reject) => {
      rejectSave = reject;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    mockToast.mockClear();
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    await act(async () => {
      rejectSave(new Error('disk'));
    });
    await drain();
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('只加载了一张就缩成子集，剩下的槽加载完就可以保存', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg', 'c.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    replacePreview(tree, { images: ['a.jpg', 'b.jpg'] });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(saveButton(tree).props.disabled).toBe(true);
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockNativeSave).not.toHaveBeenCalled();
    await act(async () => {
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(saveButton(tree).props.disabled).toBe(false);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  it('同一份图片列表再设一次，已经加载完的仍然可以保存', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { images: ['a.jpg', 'b.jpg'] });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
  });

  it('某个序号上的图片路径变了，这一槽要重新加载才能保存', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { images: ['c.jpg', 'b.jpg'] });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(saveButton(tree).props.disabled).toBe(true);
    await act(async () => {
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(saveButton(tree).props.disabled).toBe(true);
    expect(mockNativeSave).not.toHaveBeenCalled();
    await act(async () => {
      loadSlot(tree, 'c.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockNativeSave).not.toHaveBeenCalled();
    expect(saveButton(tree).props.disabled).toBe(false);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  it('图片减成原来的子集后仍然可以保存', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { images: ['a.jpg'] });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  it('正文变了以后，两张图都重新加载完才截图', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { note: '想起那时候' });
    const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onMeasure === 'function')[0];
    await act(async () => {
      listening.props.onMeasure(['想起那时候']);
    });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    await act(async () => {
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
  });

  it('正文从空变成空白，图片不用重新加载，仍然可以保存', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'] });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { note: ' ' });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(tree.root.findByProps({ label: '分享' }).props.disabled).toBe(false);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  async function measureBody(tree: any, line: string) {
    const listening = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onMeasure === 'function')[0];
    await act(async () => {
      listening.props.onMeasure([line]);
    });
  }

  it('正文从甲改到乙再改回甲，图片重新回调之前不截图', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'], note: '甲' });
    await measureBody(tree, '甲');
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { note: '乙' });
    await measureBody(tree, '乙');
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    replacePreview(tree, { note: '甲' });
    await measureBody(tree, '甲');
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
  });

  it('单行正文和测量占位同名时，量完后换了节点仍能截图', async () => {
    const tree = renderPreview({ images: ['a.jpg'], note: 'measure' });
    const measuring = shotOf(tree);
    act(() => {
      measuring.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await measureBody(tree, 'measure');
    const laidOut = shotOf(tree);
    expect(laidOut).not.toBe(measuring);
    act(() => {
      laidOut.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
  });

  it('旧正文的图片迟到回调不能清掉新正文已经加载完的图', async () => {
    const tree = renderPreview({ images: ['a.jpg', 'b.jpg'], note: '甲' });
    await measureBody(tree, '甲');
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    const staleLoad = tree.root.findAll((node: any) => node.type === 'ShareTicket' && typeof node.props.onImageLoad === 'function')[0].props.onImageLoad;
    replacePreview(tree, { note: '乙' });
    await measureBody(tree, '乙');
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1502 } } });
    });
    await act(async () => {
      loadSlot(tree, 'a.jpg-0');
      loadSlot(tree, 'b.jpg-1');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    const afterBody = mockCaptureRef.mock.calls.length;
    expect(afterBody).toBe(1);
    await act(async () => {
      staleLoad('a.jpg-0');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(afterBody);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(saveButton(tree).props.accessibilityLabel).toBe('保存到相册');
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(mockCaptureRef).toHaveBeenCalledTimes(afterBody);
  });

  it('连续两代图写完后，上一代的缓存目录被删掉', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    expect(mockCopiedUris).toHaveLength(1);
    const firstDir = dirOf(mockCopiedUris[0]);
    expect(mockLiveFiles.get(firstDir)).toBe(true);
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCopiedUris).toHaveLength(2);
    expect(mockLiveFiles.get(firstDir)).not.toBe(true);
    expect(mockDeletedUris).toContain(firstDir);
    expect(mockLiveFiles.get(mockCopiedUris[1])).toBe(true);
  });

  it('上一代正在写入相册时先留着目录，写完再删', async () => {
    let release: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const firstDir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCopiedUris).toHaveLength(2);
    expect(mockLiveFiles.get(firstDir)).toBe(true);
    expect(mockLiveFiles.get(mockCopiedUris[1])).toBe(true);
    await act(async () => {
      release();
    });
    await drain();
    expect(mockLiveFiles.get(firstDir)).not.toBe(true);
    expect(mockLiveFiles.get(mockCopiedUris[1])).toBe(true);
  });

  it('同一秒里关掉再打开，分享图仍能生成', async () => {
    mockCopyRejectExisting = true;
    let release: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const first = mockCopiedUris[0];
    const firstDir = dirOf(first);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(first)).toBe(true);
    replacePreview(tree, { visible: true });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    const second = mockCopiedUris[mockCopiedUris.length - 1];
    expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
    expect(mockCopiedUris).toHaveLength(2);
    expect(dirOf(second)).not.toBe(firstDir);
    expect(mockLiveFiles.get(first)).toBe(true);
    expect(mockLiveFiles.get(second)).toBe(true);
    await act(async () => {
      release();
    });
    await drain();
  });

  it('同一目录里已经有文件时，复制前先删掉再写入', async () => {
    mockCopyRejectExisting = true;
    mockShareDirId = () => 'same';
    const tree = renderPreview();
    await layoutReady(tree);
    const first = mockCopiedUris[0];
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(first)).not.toBe(true);
    mockLiveFiles.set(dirOf(first), true);
    mockLiveFiles.set(first, true);
    replacePreview(tree, { visible: true });
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
    expect(mockCopiedUris).toHaveLength(2);
    expect(mockLiveFiles.get(mockCopiedUris[1])).toBe(true);
  });

  it('分享过的那一代，换代和关掉预览都不删', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    const sharedDir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
    expect(mockShareAsync.mock.calls[0][0]).toBe(mockCopiedUris[0]);
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCopiedUris).toHaveLength(2);
    const nextDir = dirOf(mockCopiedUris[1]);
    expect(nextDir).not.toBe(sharedDir);
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    expect(mockDeletedUris).not.toContain(sharedDir);
    expect(mockLiveFiles.get(nextDir)).toBe(true);
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    expect(mockDeletedUris).not.toContain(sharedDir);
    expect(mockLiveFiles.get(nextDir)).not.toBe(true);
  });

  it('分享还没结束就关掉预览，结束后也不删这一代', async () => {
    let releaseShare: () => void = () => {};
    mockShareAsync.mockImplementation(() => new Promise<void>((resolve) => {
      releaseShare = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const sharedDir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    await act(async () => {
      releaseShare();
    });
    await drain();
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    expect(mockDeletedUris).not.toContain(sharedDir);
  });

  it('还在问能不能分享时关掉预览，问完之前不删目录也不打开分享', async () => {
    let releaseAvailable: (value: boolean) => void = () => {};
    mockIsAvailable.mockImplementation(() => new Promise<boolean>((resolve) => {
      releaseAvailable = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const dir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockIsAvailable).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).not.toHaveBeenCalled();
    replacePreview(tree, { visible: false });
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(mockLiveFiles.get(dir)).toBe(true);
    expect(mockDeletedUris).not.toContain(dir);
    await act(async () => {
      releaseAvailable(true);
    });
    await drain();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(mockLiveFiles.get(dir)).not.toBe(true);
    expect(mockDeletedUris).toContain(dir);
  });

  it('分享询问和保存都没结束时关掉，先结束询问不删目录，保存写完才删', async () => {
    let releaseAvailable: (value: boolean) => void = () => {};
    let releaseSave: () => void = () => {};
    mockIsAvailable.mockImplementation(() => new Promise<boolean>((resolve) => {
      releaseAvailable = resolve;
    }));
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      releaseSave = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const dir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockIsAvailable).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    await act(async () => {
      releaseAvailable(true);
    });
    await drain();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(mockLiveFiles.get(dir)).toBe(true);
    expect(mockDeletedUris).not.toContain(dir);
    await act(async () => {
      releaseSave();
    });
    await drain();
    expect(mockLiveFiles.get(dir)).not.toBe(true);
    expect(mockDeletedUris).toContain(dir);
  });

  it('设备不能分享时留在预览，提示后仍可保存到相册', async () => {
    mockIsAvailable.mockImplementation(async () => false);
    const fileName = sharePngFileName(FROZEN, 'Asia/Shanghai');
    const tree = renderPreview();
    await layoutReady(tree);
    const dir = dirOf(mockCopiedUris[0]);
    const uri = mockCopiedUris[0];
    await act(async () => {
      tree.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(texts(tree).filter((line) => line === '这台设备不能分享')).toHaveLength(1);
    expect(texts(tree)).toContain('分享预览');
    const save = saveButton(tree);
    expect(save.props.accessibilityLabel).toBe('保存到相册');
    expect(save.props.disabled).toBe(false);
    expect(save.props.accessibilityState).toEqual({ busy: false, disabled: false });
    expect(mockLiveFiles.get(dir)).toBe(true);
    expect(mockDeletedUris).not.toContain(dir);
    await act(async () => {
      save.props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledWith(uri, fileName);
    expect(mockLiveFiles.get(dir)).toBe(true);
    expect(texts(tree)).toContain('已保存到相册');
  });

  it('保存先写完再关掉：没分享过的删掉，已经分享过的留给冷启动', async () => {
    let releaseSave: () => void = () => {};
    let releaseAvailable: (value: boolean) => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      releaseSave = resolve;
    }));
    mockIsAvailable.mockImplementation(() => new Promise<boolean>((resolve) => {
      releaseAvailable = resolve;
    }));
    const unshared = renderPreview();
    await layoutReady(unshared);
    const unsharedDir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      unshared.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    await act(async () => {
      saveButton(unshared).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    await act(async () => {
      releaseSave();
    });
    await drain();
    replacePreview(unshared, { visible: false });
    await act(async () => {
      releaseAvailable(true);
    });
    await drain();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(mockLiveFiles.get(unsharedDir)).not.toBe(true);
    expect(mockDeletedUris).toContain(unsharedDir);

    let releaseSharedSave: () => void = () => {};
    let releaseShare: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      releaseSharedSave = resolve;
    }));
    mockShareAsync.mockImplementation(() => new Promise<void>((resolve) => {
      releaseShare = resolve;
    }));
    mockIsAvailable.mockImplementation(async () => true);
    const shared = renderPreview();
    await layoutReady(shared);
    const sharedDir = dirOf(mockCopiedUris[mockCopiedUris.length - 1]);
    await act(async () => {
      shared.root.findByProps({ label: '分享' }).props.onPress();
    });
    await drain();
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveButton(shared).props.onPress();
    });
    await drain();
    await act(async () => {
      releaseSharedSave();
    });
    await drain();
    replacePreview(shared, { visible: false });
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    await act(async () => {
      releaseShare();
    });
    await drain();
    expect(mockLiveFiles.get(sharedDir)).toBe(true);
    expect(mockDeletedUris).not.toContain(sharedDir);
  });

  it('保存还没写完就关掉预览，写完才删这一代', async () => {
    let release: () => void = () => {};
    mockNativeSave.mockImplementation(() => new Promise<void>((resolve) => {
      release = resolve;
    }));
    const tree = renderPreview();
    await layoutReady(tree);
    const dir = dirOf(mockCopiedUris[0]);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(dir)).toBe(true);
    await act(async () => {
      release();
    });
    await drain();
    expect(mockLiveFiles.get(dir)).not.toBe(true);
    expect(mockDeletedUris).toContain(dir);
  });

  it('关掉预览时删掉这一代的缓存目录', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    const firstDir = dirOf(mockCopiedUris[0]);
    expect(mockLiveFiles.get(firstDir)).toBe(true);
    replacePreview(tree, { visible: false });
    expect(mockLiveFiles.get(firstDir)).not.toBe(true);
    expect(mockDeletedUris).toContain(firstDir);
  });

  it('同一秒里两代图各写各的缓存，旧清理不删新文件', async () => {
    jest.spyOn(Date, 'now').mockRestore();
    jest.setSystemTime(FROZEN);
    const pending: Array<(uri: string) => void> = [];
    mockCaptureRef.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          pending.push(resolve);
        }),
    );
    let releaseFirst: () => void = () => {};
    let copies = 0;
    mockCopyHold = async () => {
      copies += 1;
      if (copies === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
    };
    const tree = renderPreview();
    act(() => {
      shotOf(tree).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    act(() => {
      pending[0]?.('file:///tmp/old.png');
    });
    await drain();
    expect(mockCopiedUris).toHaveLength(1);
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await act(async () => {
      pending[1]?.('file:///tmp/new.png');
    });
    await drain();
    await act(async () => {
      releaseFirst();
    });
    await drain();
    const prdName = /^回首-分享-\d{4}-\d{2}-\d{2}-\d{6}\.png$/;
    expect(mockCopiedUris).toHaveLength(2);
    const names = mockCopiedUris.map((uri) => uri.split('/').pop() ?? '');
    expect(names[0]).toMatch(prdName);
    expect(names[0]).toBe(names[1]);
    expect(mockCopiedUris[0]).not.toBe(mockCopiedUris[1]);
    expect(mockLiveFiles.get(mockCopiedUris[1])).toBe(true);
    expect(mockDeletedUris).not.toContain(mockCopiedUris[1]);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(mockNativeSave.mock.calls[0][1]).toBe(names[1]);
    expect(String(mockNativeSave.mock.calls[0][1])).not.toContain('/');
    expect(mockNativeSave.mock.calls[0][0]).toBe(mockCopiedUris[1]);
    const kotlin = readFileSync(join(__dirname, '../../modules/guanyue-gallery/android/src/main/java/expo/modules/guanyuegallery/GuanyueGalleryModule.kt'), 'utf8');
    expect(kotlin).toContain('put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/回首")');
    expect(kotlin).not.toContain('Pictures/回首/');
    expect(kotlin).not.toContain('createWriteRequest');
  });

  it('截图进行中切换主题，保存会改用新图，不提示生成失败', async () => {
    const pending: Array<(uri: string) => void> = [];
    mockCaptureRef.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          pending.push(resolve);
        }),
    );
    const tree = renderPreview();
    const shot = shotOf(tree);
    act(() => {
      shot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    replacePreview(tree, { forced: 'dark' });
    await act(async () => {
      pending[0]?.('file:///tmp/old.png');
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(2);
    await act(async () => {
      pending[1]?.('file:///tmp/new.png');
    });
    await drain();
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
    expect(texts(tree)).toContain('已保存到相册');
    expect(texts(tree)).not.toContain('没有生成分享图，请再试一次');
  });

  it('截图节点还没挂上时不缓存失败，挂上之后能截成功', async () => {
    const tree = renderPreview();
    const shot = shotOf(tree);
    shot.props.ref.current = null;
    act(() => {
      shot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    shot.props.ref.current = {};
    await act(async () => {
      saveButton(tree).props.onPress();
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    await drain();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockNativeSave).toHaveBeenCalledTimes(1);
  });

  it('预览只裁外圈圆角 8，不再另画描边和阴影', async () => {
    const tree = renderPreview();
    await layoutReady(tree);
    const card = tree.root.findByProps({ testID: 'share-preview-frame' });
    const style = flatten(card.props.style);
    const scale = (390 - 48) / 1080;
    expect(style.elevation).toBeUndefined();
    expect(style.boxShadow).toBeUndefined();
    expect(style.borderWidth).toBeUndefined();
    expect(style.borderColor).toBeUndefined();
    expect(style.borderRadius).toBe(8);
    expect(style.overflow).toBe('hidden');
    expect(style.width).toBe(1080 * scale);
    expect(style.height).toBe(1440 * scale);
  });

  it('Android 9 不渲染保存到相册，复制文字仍在', async () => {
    mockPlatform.Version = 28;
    const tree = renderPreview();
    expect(saveButton(tree)).toBeUndefined();
    const copy = tree.root.findAll((node: any) => node.type === 'Pressable' && node.props.accessibilityLabel === '复制文字')[0];
    expect(copy).toBeTruthy();
    expect(flatten(copy.props.style({ pressed: false })).flex).toBe(1);
    expect(mockNativeSave).not.toHaveBeenCalled();
  });
});
