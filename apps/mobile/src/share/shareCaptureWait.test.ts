/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement } from 'react';

type CaptureOptions = { width: number; height: number };
const mockCaptureRef = jest.fn(async (_node: unknown, _options: CaptureOptions) => 'file:///tmp/share.png');

jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => ({ getFirstAsync: async () => null }),
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: (node: unknown, options: CaptureOptions) => mockCaptureRef(node, options),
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
    Modal: host('Modal'),
    ActivityIndicator: host('ActivityIndicator'),
    Pressable: host('Pressable'),
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten: (style: any) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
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
  const { createElement: h } = require('react');
  return {
    PrimaryButton: (props: any) => h('PrimaryButton', props),
    QuietButton: (props: any) => h('QuietButton', props),
    ToastProvider: ({ children }: { children?: unknown }) => children,
    useToast: () => () => {},
  };
});
jest.mock('@/components/Ticket', () => ({ SERIF: 'serif' }));
jest.mock('@/share/ShareTicket', () => {
  const { createElement: h } = require('react');
  return { ShareTicket: (props: any) => h('ShareTicket', props) };
});
jest.mock('@/images/files', () => ({ clearShareTemps() {} }));
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 1_700_000_000_000 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: async () => {} }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => {} }));
jest.mock('expo-file-system', () => ({
  File: class File {
    uri: string;
    exists = false;
    constructor(...args: unknown[]) {
      this.uri = String(args[args.length - 1] ?? 'file:///tmp/out.png');
    }
    delete() {}
    async copy() {}
  },
  Directory: class Directory {
    uri: string;
    exists = false;
    constructor(...args: unknown[]) {
      this.uri = String(args[args.length - 1] ?? 'dir');
    }
    create() {
      this.exists = true;
    }
    delete() {
      this.exists = false;
    }
  },
  Paths: { cache: 'cache' },
}));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { ThemeProvider } = require('@/theme/Theme');
const { SharePreview, SHARE_IMAGE_FAILED_BANNER, SHARE_IMAGE_LOAD_TIMEOUT_MS, SHARE_IMAGE_MISSING_BANNER, SHARE_IMAGE_RETRY_LABEL } = require('./SharePreview');

function previewElement(images: string[]) {
  return createElement(
    ThemeProvider,
    { forced: 'light' },
    createElement(SharePreview, {
      visible: true,
      onClose() {},
      title: '葬送的芙莉莲',
      type: 'MANGA',
      note: '',
      recordedAt: 1_700_000_000_000,
      images,
    }),
  );
}

function renderPreview(images: string[]) {
  let tree: {
    root: { findAll: (predicate: (node: { type: string; props: Record<string, unknown> }) => boolean) => Array<{ props: Record<string, unknown> }> };
    update: (element: unknown) => void;
  };
  act(() => {
    tree = TR.create(previewElement(images), { createNodeMock: () => ({}) });
  });
  return tree!;
}

function shotOf(tree: ReturnType<typeof renderPreview>) {
  return tree.root.findAll((node) => node.props.collapsable === false)[0];
}

function loadSlot(tree: ReturnType<typeof renderPreview>, key: string) {
  const listening = tree.root.findAll((node) => node.type === 'ShareTicket' && typeof node.props.onImageLoad === 'function')[0];
  (listening?.props.onImageLoad as (slot: string) => void)(key);
}

function failSlot(tree: ReturnType<typeof renderPreview>, key: string) {
  const listening = tree.root.findAll((node) => node.type === 'ShareTicket' && typeof node.props.onImageError === 'function')[0];
  (listening?.props.onImageError as (slot: string) => void)(key);
}

function texts(tree: ReturnType<typeof renderPreview>): string[] {
  return tree.root.findAll((node) => node.type === 'Text').map((node) => (typeof node.props.children === 'string' ? node.props.children : ''));
}

function shareButton(tree: ReturnType<typeof renderPreview>) {
  return tree.root.findAll((node) => node.props.label === '分享')[0];
}

function layout(tree: ReturnType<typeof renderPreview>, height = 1440) {
  act(() => {
    (shotOf(tree)?.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height } } });
  });
}

async function flushFrame() {
  await act(async () => {
    jest.advanceTimersByTime(32);
  });
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe('分享截图时机', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    mockCaptureRef.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('share capture waits for all images to load', async () => {
    const tree = renderPreview(['a.png', 'b.png']);
    layout(tree);
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    act(() => {
      loadSlot(tree, 'a.png-0');
    });
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    act(() => {
      loadSlot(tree, 'b.png-1');
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    await flushFrame();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(shareButton(tree)?.props.disabled).toBe(false);
  });

  it('超时不算加载完成，不截图', async () => {
    const tree = renderPreview(['slow.png']);
    layout(tree, 900);
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS - 1);
    });
    expect(texts(tree)).not.toContain(SHARE_IMAGE_MISSING_BANNER);
    expect(mockCaptureRef).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(texts(tree)).toContain(SHARE_IMAGE_MISSING_BANNER);
    expect(texts(tree)).toContain(SHARE_IMAGE_RETRY_LABEL);
    expect(shareButton(tree)?.props.disabled).toBe(true);
    const banner = tree.root.findAll((node) => node.props.accessibilityRole === 'alert')[0];
    expect(banner?.props.accessibilityLiveRegion).toBe('polite');
    await flushFrame();
    act(() => {
      loadSlot(tree, 'slow.png-0');
    });
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('同一组图片重新渲染不重置超时', async () => {
    const tree = renderPreview(['slow.png']);
    layout(tree, 900);
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS - 1);
    });
    act(() => {
      tree.update(previewElement(['slow.png']));
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(texts(tree)).toContain(SHARE_IMAGE_MISSING_BANNER);
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('onError 不算完成，立刻失败且不截图', async () => {
    const tree = renderPreview(['bad.png']);
    layout(tree);
    act(() => {
      failSlot(tree, 'bad.png-0');
    });
    expect(texts(tree)).toContain(SHARE_IMAGE_MISSING_BANNER);
    expect(shareButton(tree)?.props.disabled).toBe(true);
    expect(mockCaptureRef).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS);
    });
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });

  it('重试后全部加载才截一次', async () => {
    const tree = renderPreview(['a.png', 'b.png']);
    layout(tree);
    act(() => {
      failSlot(tree, 'a.png-0');
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    const retry = tree.root.findAll((node) => node.props.accessibilityLabel === SHARE_IMAGE_RETRY_LABEL)[0];
    act(() => {
      (retry?.props.onPress as () => void)();
    });
    expect(texts(tree)).not.toContain(SHARE_IMAGE_MISSING_BANNER);
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    act(() => {
      loadSlot(tree, 'a.png-0');
    });
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    act(() => {
      loadSlot(tree, 'b.png-1');
    });
    await flushFrame();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS);
    });
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
  });

  it('第二次失败换文案，不再自动截图', async () => {
    const tree = renderPreview(['bad.png']);
    layout(tree);
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS);
    });
    expect(texts(tree)).toContain(SHARE_IMAGE_MISSING_BANNER);
    const retry = tree.root.findAll((node) => node.props.accessibilityLabel === SHARE_IMAGE_RETRY_LABEL)[0];
    act(() => {
      (retry?.props.onPress as () => void)();
    });
    act(() => {
      failSlot(tree, 'bad.png-0');
    });
    expect(texts(tree)).toContain(SHARE_IMAGE_FAILED_BANNER);
    expect(texts(tree)).not.toContain(SHARE_IMAGE_RETRY_LABEL);
    expect(tree.root.findAll((node) => node.props.accessibilityRole === 'alert')[0]?.props.accessibilityLiveRegion).toBe('polite');
    expect(tree.root.findAll((node) => node.props.accessibilityLabel === SHARE_IMAGE_RETRY_LABEL)).toHaveLength(0);
    expect(shareButton(tree)?.props.disabled).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS);
    });
    act(() => {
      loadSlot(tree, 'bad.png-0');
    });
    await flushFrame();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });
});
