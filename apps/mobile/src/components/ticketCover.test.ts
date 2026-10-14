/* eslint-disable @typescript-eslint/no-require-imports */
// 08b927a 上，量完尺寸后整张轮廓 Svg 才插入，且没有 zIndex。
// 安卓按插入顺序把它画在正文和表单上面。这里要求正文始终在树上，并且叠在轮廓之上。
import { createElement } from 'react';

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const listeners = { remove() {} };
  const Pressable = React.forwardRef((props: any, ref: any) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const ScrollView = React.forwardRef((props: any, ref: any) => h('ScrollView', { ...props, ref }, props.children));
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    Image: host('Image'),
    ScrollView,
    Pressable,
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    Modal: (props: any) => (props.visible ? h('Modal', props, props.children) : null),
    ActivityIndicator: host('ActivityIndicator'),
    Keyboard: { addListener: () => listeners },
    Platform: { OS: 'android', Version: 35, select: (options: any) => options.android ?? options.native ?? options.default },
    StyleSheet: {
      create: (styles: any) => styles,
      flatten: (style: any) => (Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style ?? {}),
      hairlineWidth: 1,
      absoluteFill: {},
    },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 2, fontScale: 1 }),
  };
});
jest.mock('react-native-svg', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), G: host('G'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 32, bottom: 48, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: any) => h('Icon', props) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));
jest.mock('expo-router', () => ({
  router: { back() {}, replace() {} },
  useNavigation: () => ({ addListener: () => () => {}, dispatch() {} }),
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }) }));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: async () => ({ uri: 'file://crop.jpg' }),
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => {
  class File {
    exists = false;
    uri = 'file://doc/images/x.jpg';
    delete() {}
    create() {}
    write() {}
    bytes() { return Promise.resolve(new Uint8Array()); }
    copy() { return Promise.resolve(); }
  }
  class Directory {
    exists = true;
    create() {}
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } } };
});
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 0 }) }));
jest.mock('@/db/repository', () => ({
  getWork: async () => ({ id: 'w1', title: '葬送的芙莉莲', type: 'MOVIE', createdAt: 1, updatedAt: 1 }),
  getEntry: async () => null,
  entryExists: async () => false,
  insertEntry: async () => {},
  updateEntryNote: async () => {},
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path, removeImages: async () => {} }));

const { ListWorkRow } = require('@/components/rows');
const { RecordForm } = require('@/screens/RecordForm');
const { ThemeProvider } = require('@/theme/Theme');
const { FontScaleProvider } = require('@/theme/scale');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  if (style && typeof style === 'object') return style as Record<string, unknown>;
  return {};
}

function textsOf(node: { children?: unknown[] }): string[] {
  const found: string[] = [];
  const walk = (current: { children?: unknown[] } | string | null | undefined) => {
    if (current == null) return;
    if (typeof current === 'string') {
      found.push(current);
      return;
    }
    for (const child of current.children ?? []) walk(child as { children?: unknown[] });
  };
  walk(node);
  return found;
}

function expectContentAboveOutline(card: any, bodyId: string, layerId: string, punchId: string, visibleText: string) {
  const body = card.findByProps({ testID: bodyId });
  const bodyStyle = flat(body.props.style);
  expect(textsOf(body)).toEqual(expect.arrayContaining([visibleText]));
  expect(bodyStyle.opacity ?? 1).not.toBe(0);
  expect(bodyStyle.display).not.toBe('none');
  expect(bodyStyle.height).not.toBe(0);
  expect(bodyStyle.width).not.toBe(0);
  expect(bodyStyle.position).toBe('relative');
  const layer = card.findByProps({ testID: layerId });
  const layerStyle = flat(layer.props.style);
  expect(layerStyle.position).toBe('absolute');
  expect(layerStyle.zIndex).toBe(0);
  expect(bodyStyle.zIndex).toBeGreaterThan(Number(layerStyle.zIndex));
  const punch = card.findByProps({ testID: punchId });
  const punchStyle = flat(punch.props.style);
  expect(punchStyle.zIndex).toBeGreaterThan(Number(layerStyle.zIndex));
  expect(layer.parent).toBe(body.parent);
}

describe('票根轮廓不能盖住正文', () => {
  const trees: any[] = [];
  afterEach(() => {
    act(() => {
      for (const tree of trees) tree.unmount();
    });
    trees.length = 0;
  });

  it('列表票根在测量前就画出标题，量完后标题仍在轮廓之上', () => {
    let tree: any;
    act(() => {
      tree = TR.create(
        createElement(
          ThemeProvider,
          { forced: 'light' },
          createElement(ListWorkRow, {
            work: { id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 1, entryCount: 1, latestRecordedAt: 1_759_600_000_000, latestNote: '今晚又翻到了那一话' },
            sortAdded: false,
            now: 1_759_600_000_000,
            timeZone: 'Asia/Shanghai',
            onPress() {},
          }),
        ),
      );
    });
    trees.push(tree);
    const card = () => tree.root.findByProps({ testID: 'ticket-card' });
    expectContentAboveOutline(card(), 'ticket-body', 'ticket-outline-layer', 'ticket-punch', '葬送的芙莉莲');
    expect(card().findAll((node: any) => node.props?.testID === 'ticket-outline')).toHaveLength(0);
    act(() => {
      card().props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 76 } } });
    });
    expectContentAboveOutline(card(), 'ticket-body', 'ticket-outline-layer', 'ticket-punch', '葬送的芙莉莲');
    expect(textsOf(card().findByProps({ testID: 'ticket-body' }))).toEqual(expect.arrayContaining(['今晚又翻到了那一话']));
    const outline = card().findByProps({ testID: 'ticket-outline' });
    expect(outline.parent.props.testID).toBe('ticket-outline-layer');
    expect(flat(outline.parent.props.style).zIndex).toBe(0);
  });

  it('记下这一刻在测量前就画出输入框，量完后表单仍在轮廓之上', async () => {
    let tree: any;
    await act(async () => {
      tree = TR.create(
        createElement(
          ThemeProvider,
          { forced: 'light' },
          createElement(FontScaleProvider, { forced: 1 }, createElement(RecordForm, { workId: 'w1' })),
        ),
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    trees.push(tree);
    const card = () => tree.root.findByProps({ testID: 'admission-card' });
    expect(tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' })).toBeTruthy();
    expect(textsOf(card().findByProps({ testID: 'admission-body' }))).toEqual(expect.arrayContaining(['葬送的芙莉莲']));
    expect(flat(card().findByProps({ testID: 'admission-body' }).props.style).opacity ?? 1).not.toBe(0);
    expect(card().findAll((node: any) => node.props?.testID === 'admission-outline')).toHaveLength(0);
    expect(flat(card().props.style).backgroundColor).toBeTruthy();
    const row = card().findByProps({ testID: 'admission-punch' });
    act(() => {
      row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 120, width: 358, height: 16 } } });
      card().props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 400 } } });
    });
    expect(tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' }).props.value).toBe('');
    expect(textsOf(card().findByProps({ testID: 'admission-body' }))).toEqual(expect.arrayContaining(['写一句话']));
    expect(card().findAll((node: any) => node.props?.testID === 'admission-outline')).toHaveLength(0);
    expect(flat(card().props.style).backgroundColor).toBeTruthy();
  });
});
