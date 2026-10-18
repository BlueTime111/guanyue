/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement } from 'react';

type CaptureOptions = { width: number; height: number };
const mockCaptureRef = jest.fn(async (_node: unknown, _options: CaptureOptions) => 'file:///tmp/share.png');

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
const { SharePreview, SHARE_IMAGE_LOAD_TIMEOUT_MS } = require('./SharePreview');

function renderPreview(images: string[]) {
  let tree: { root: { findAll: (predicate: (node: { type: string; props: Record<string, unknown> }) => boolean) => Array<{ props: Record<string, unknown> }> } };
  act(() => {
    tree = TR.create(
      createElement(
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
      ),
      { createNodeMock: () => ({}) },
    );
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
    act(() => {
      (shotOf(tree)?.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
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
  });

  it('加载失败沿用原回调放行，超时后不再干等', async () => {
    const failed = renderPreview(['bad.png']);
    act(() => {
      (shotOf(failed)?.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 1440 } } });
    });
    act(() => {
      loadSlot(failed, 'bad.png-0');
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    await flushFrame();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);

    mockCaptureRef.mockClear();
    const hung = renderPreview(['slow.png']);
    act(() => {
      (shotOf(hung)?.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { x: 0, y: 0, width: 1080, height: 900 } } });
    });
    await act(async () => {
      jest.advanceTimersByTime(SHARE_IMAGE_LOAD_TIMEOUT_MS - 1);
    });
    expect(mockCaptureRef).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await flushFrame();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
  });
});
