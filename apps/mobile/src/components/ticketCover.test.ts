/* eslint-disable @typescript-eslint/no-require-imports */
// 166ef4a 把 zIndex 套在卡片里面，列表标题仍然画不出来。
// 0c28a99 在安卓上拿掉轮廓，缺口和描边也一起没了。这两笔都不在这条分支上。
// 这里守住还成立的部分：正文和输入框从第一帧就在树上，量完后轮廓在卡片前面的装饰层里，卡片内部不再有 zIndex。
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
  readImageCacheRevision: async () => 0,
}));
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path, removeImages: async () => {} }));

const { DetailTicket, ListWorkRow, TimelineTicket } = require('@/components/rows');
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

function describeNode(node: any) {
  return {
    type: typeof node.type === 'string' ? node.type : node.type?.name ?? node.type?.displayName,
    testID: node.props?.testID,
    zIndex: flat(node.props?.style).zIndex,
  };
}

function zIndexInside(card: { children?: unknown[]; props?: { testID?: string } }) {
  const hits: ReturnType<typeof describeNode>[] = [];
  const cardId = card.props?.testID;
  const walk = (node: { children?: unknown[] } | string | null | undefined) => {
    if (!node || typeof node === 'string') return;
    for (const child of node.children ?? []) {
      if (!child || typeof child === 'string') continue;
      const host = child as { children?: unknown[]; props?: { style?: unknown; testID?: string } };
      // forwardRef 的宿主会把卡片自己的 props 再挂一层。那是卡片，不是卡片里的子节点。
      if (host.props?.testID !== cardId && flat(host.props?.style).zIndex != null) hits.push(describeNode(host));
      walk(host);
    }
  };
  walk(card);
  return hits;
}

function expectNoZIndexInside(card: { children?: unknown[] }) {
  expect(zIndexInside(card)).toEqual([]);
}

function expectBodyVisible(card: { findByProps: (props: { testID: string }) => any }, bodyId: string, visibleText: string) {
  const body = card.findByProps({ testID: bodyId });
  const bodyStyle = flat(body.props.style);
  expect(textsOf(body)).toEqual(expect.arrayContaining([visibleText]));
  expect(bodyStyle.opacity ?? 1).not.toBe(0);
  expect(bodyStyle.display).not.toBe('none');
  expect(bodyStyle.height).not.toBe(0);
  expect(bodyStyle.width).not.toBe(0);
}

function ownerAmong(parent: { children?: unknown[] }, target: unknown) {
  return (parent.children ?? []).find((child) => {
    if (child === target) return true;
    if (!child || typeof child === 'string' || typeof (child as { findAll?: unknown }).findAll !== 'function') return false;
    return (child as { findAll: (predicate: (node: unknown) => boolean) => unknown[] }).findAll((node) => node === target).length > 0;
  });
}

function stackingParent(target: { parent?: any }, text: string) {
  let current = target.parent;
  while (current) {
    const kids = (current.children ?? []).filter((child: unknown) => child && typeof child !== 'string');
    const button = kids.find((child: any) => child === target || child.findAll?.((node: unknown) => node === target).length);
    const note = kids.find((child: any) => child !== button && textsOf(child).includes(text));
    if (button && note) return { kids, button, note };
    current = current.parent;
  }
  throw new Error('没有找到叠在正文上的按钮');
}

function expectDecorBeforeCard(card: any, decorId: string, outlineId: string) {
  expect(card.findAll((node: any) => node.props?.testID === outlineId)).toHaveLength(0);
  const decor = card.parent.findByProps({ testID: decorId });
  const siblings = card.parent.children.filter((child: { props?: { testID?: string } }) => child?.props?.testID);
  expect(siblings.findIndex((child: { props?: { testID?: string } }) => child.props?.testID === decorId)).toBeLessThan(
    siblings.findIndex((child: { props?: { testID?: string } }) => child.props?.testID === card.props.testID),
  );
  expect(siblings[siblings.length - 1].props.testID).toBe(card.props.testID);
  expect(decor.findByProps({ testID: outlineId })).toBeTruthy();
  return decor;
}

describe('票根轮廓不能盖住正文', () => {
  const trees: any[] = [];
  afterEach(() => {
    act(() => {
      for (const tree of trees) tree.unmount();
    });
    trees.length = 0;
  });

  it('列表票根在测量前就画出标题，量完后轮廓在卡片前面', () => {
    let tree: any;
    act(() => {
      tree = TR.create(
        createElement(
          ThemeProvider,
          { forced: 'light' },
          createElement(ListWorkRow, {
            work: { id: 'w1', title: '葬送的芙莉莲', type: 'MANGA', createdAt: 1, entryCount: 1, latestRecordedAt: 1_759_600_000_000, latestNote: '今晚又翻到了那一话', latestCoverPath: null, latestCoverRevision: null, imageCacheRevision: 0 },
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
    expectBodyVisible(card(), 'ticket-body', '葬送的芙莉莲');
    expect(textsOf(card().findByProps({ testID: 'ticket-body' }))).toEqual(expect.arrayContaining(['今晚又翻到了那一话']));
    expect(tree.root.findAll((node: any) => node.props?.testID === 'ticket-outline')).toHaveLength(0);
    expectNoZIndexInside(card());
    act(() => {
      card().props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 76 } } });
    });
    expectBodyVisible(card(), 'ticket-body', '葬送的芙莉莲');
    expect(textsOf(card().findByProps({ testID: 'ticket-body' }))).toEqual(expect.arrayContaining(['今晚又翻到了那一话']));
    expectNoZIndexInside(card());
    const decor = expectDecorBeforeCard(card(), 'ticket-decor', 'ticket-outline');
    const { ticketElevation } = require('@/theme/elevation');
    expect(flat(decor.props.style).width).toBe(358);
    expect(flat(decor.props.style).height).toBe(76 + ticketElevation('light'));
  });

  it('详情的 ⋯ 和作品名点击层靠子节点顺序叠在正文上，不再带 zIndex', () => {
    let opened = 0;
    let tree: any;
    act(() => {
      tree = TR.create(
        createElement(
          ThemeProvider,
          { forced: 'light' },
          createElement(TimelineTicket, {
            title: '葬送的芙莉莲',
            type: 'MANGA',
            recordedAt: 1_759_600_000_000,
            note: '今晚又翻到了那一话',
            timeZone: 'Asia/Shanghai',
            expanded: false,
            onToggle() {},
            onOpen() {
              opened += 1;
            },
            onMore() {},
          }),
        ),
      );
    });
    trees.push(tree);
    const card = tree.root.findByProps({ testID: 'ticket-card' });
    const link = card.findByProps({ accessibilityLabel: '打开作品 葬送的芙莉莲' });
    const title = link.parent.children.find((child: { type?: string; children?: unknown[] }) => child?.type === 'Text' && textsOf(child).includes('葬送的芙莉莲'));
    expect(link.parent.children.indexOf(link)).toBeGreaterThan(link.parent.children.indexOf(title));
    expect(flat(link.props.style).zIndex).toBeUndefined();
    const more = card.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('记录操作'))[0];
    const column = link.parent;
    const moreOwner = ownerAmong(column, more);
    expect(column.children.indexOf(moreOwner)).toBe(column.children.length - 1);
    expect(column.children.indexOf(moreOwner)).toBeGreaterThan(column.children.indexOf(link));
    expect(flat(more.props.style).zIndex).toBeUndefined();
    expectNoZIndexInside(card);
    act(() => {
      link.props.onPress();
    });
    expect(opened).toBe(1);

    let detail: any;
    act(() => {
      detail = TR.create(
        createElement(
          ThemeProvider,
          { forced: 'light' },
          createElement(DetailTicket, {
            recordedAt: 1_759_600_000_000,
            updatedAt: 1_759_600_000_000,
            note: '今晚又翻到了那一话',
            now: 1_759_600_000_000,
            timeZone: 'Asia/Shanghai',
            expanded: false,
            onToggle() {},
            onMore() {},
          }),
        ),
      );
    });
    trees.push(detail);
    const detailCard = detail.root.findByProps({ testID: 'ticket-card' });
    const detailMore = detailCard.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('记录操作'))[0];
    const stacked = stackingParent(detailMore, '今晚又翻到了那一话');
    expect(stacked.kids.indexOf(stacked.button)).toBe(stacked.kids.length - 1);
    expect(stacked.kids.indexOf(stacked.button)).toBeGreaterThan(stacked.kids.indexOf(stacked.note));
    expect(flat(detailMore.props.style).zIndex).toBeUndefined();
    expect(textsOf(detailCard.findByProps({ testID: 'ticket-body' }))).toEqual(expect.arrayContaining(['今晚又翻到了那一话']));
    expectNoZIndexInside(detailCard);
  });

  it('记下这一刻在测量前就画出输入框，量完后轮廓在卡片前面并带上真实尺寸', async () => {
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
    const field = () => tree.root.findByProps({ accessibilityLabel: '写一句话，选填，最多 1000 个字' });
    expect(field()).toBeTruthy();
    expectBodyVisible(card(), 'admission-body', '葬送的芙莉莲');
    expect(tree.root.findAll((node: any) => node.props?.testID === 'admission-outline')).toHaveLength(0);
    expectNoZIndexInside(card());
    const row = tree.root.findAll((node: any) => node.type === 'View' && node.props.onLayout && flat(node.props.style).height === 16)[0];
    act(() => {
      row.props.onLayout({ nativeEvent: { layout: { x: 0, y: 120, width: 358, height: 16 } } });
      card().props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 400 } } });
    });
    expect(field().props.value).toBe('');
    expectBodyVisible(card(), 'admission-body', '写一句话');
    expectNoZIndexInside(card());
    const decor = expectDecorBeforeCard(card(), 'admission-decor', 'admission-outline');
    expect(flat(decor.props.style).width).toBe(358);
    expect(flat(decor.props.style).height).toBe(400);
  });
});
