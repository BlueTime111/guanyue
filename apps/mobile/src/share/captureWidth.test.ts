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
  return { ShareTicket: () => h('ShareTicket') };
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
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { ThemeProvider } = require('@/theme/Theme');
const { SharePreview } = require('./SharePreview');

function flatten(style: any): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return style;
}

function renderPreview() {
  let tree: any;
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
          images: [],
        }),
      ),
      { createNodeMock: () => ({}) },
    );
  });
  return tree;
}

function shotNodes(tree: any) {
  const offscreen = tree.root.findAll((node: any) => node.type === 'View' && flatten(node.props.style).left === -4000)[0];
  const shot = offscreen.findAll((node: any) => node.props.collapsable === false)[0];
  return { offscreen, shot };
}

async function flushCapture() {
  act(() => {
    jest.advanceTimersByTime(32);
  });
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function layout(shot: { props: { onLayout: (event: unknown) => void } }, width: number, height: number) {
  shot.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
}

async function captureAt(layoutW: number, layoutH: number) {
  mockCaptureRef.mockClear();
  const tree = renderPreview();
  const { offscreen, shot } = shotNodes(tree);
  act(() => {
    layout(shot, layoutW, layoutH);
  });
  await flushCapture();
  return { offscreen, shot, tree };
}

describe('分享导出宽度', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    mockCaptureRef.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    [1080, 935],
    [390, 935],
  ])('离屏和 shot 宽 1080，layout %i×%i 时 captureRef 保持同一比例', async (layoutW, layoutH) => {
    const { offscreen, shot } = await captureAt(layoutW, layoutH);
    expect(flatten(offscreen.props.style).width).toBe(1080);
    expect(flatten(shot.props.style).width).toBe(1080);
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    const options = mockCaptureRef.mock.calls[0][1];
    expect(options.width).toBe(1080);
    expect(options.width / options.height).toBeCloseTo(layoutW / layoutH, 2);
  });

  it('先量到 1080×935 再量到 1080×0 时，导出高度仍是 935', async () => {
    mockCaptureRef.mockClear();
    const tree = renderPreview();
    const { shot } = shotNodes(tree);
    act(() => {
      layout(shot, 1080, 935);
      layout(shot, 1080, 0);
    });
    await flushCapture();
    expect(mockCaptureRef).toHaveBeenCalledTimes(1);
    expect(mockCaptureRef.mock.calls[0][1]).toEqual(expect.objectContaining({ width: 1080, height: 935 }));
  });

  it('只量到 1080×0 时不调用 captureRef', async () => {
    mockCaptureRef.mockClear();
    const tree = renderPreview();
    const { shot } = shotNodes(tree);
    act(() => {
      layout(shot, 1080, 0);
    });
    await flushCapture();
    expect(mockCaptureRef).not.toHaveBeenCalled();
  });
});
