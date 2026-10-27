/* eslint-disable @typescript-eslint/no-require-imports */
// qa15 — 存根大字号（SPEC §2.17.8）：详情和时间线存根的时间、日期、「已编辑」
// 单行 + adjustsFontSizeToFit。时间、「已编辑」、年份最小 0.6；月日最小 0.55。
// 62 宽存根左右各留至少 4。时间线存根只有时间，没有月日。
const mockRN: any = {};
jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const listeners = { remove() {} };
  const Pressable = React.forwardRef((props: any, ref: any) => h('Pressable', { ...props, ref }, props.children));
  Object.assign(mockRN, {
    View: host('View'), Text: host('Text'), Pressable,
    Platform: { OS: 'android', Version: 35, select: (o: any) => (o.android ?? o.native ?? o.default) },
    StyleSheet: { create: (s: any) => s, flatten: (s: any) => (Array.isArray(s) ? Object.assign({}, ...s.flat(Infinity).filter(Boolean)) : s ?? {}), hairlineWidth: 1, absoluteFill: {} },
    PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
  });
  return mockRN;
});
jest.mock('expo-file-system', () => ({
  File: class { exists = false; uri = 'file://doc/x.jpg'; delete() {} create() {} write() {} bytes() { return Promise.resolve(new Uint8Array()); } copy() { return Promise.resolve(); } },
  Directory: class { exists = true; create() {} },
  Paths: { document: { uri: 'file:///doc' }, cache: { uri: 'file:///cache' } },
}));
jest.mock('react-native-svg', () => {
  const { createElement: h } = require('react');
  const host = (n: string) => (p: any) => h(n, p, p.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (p: any) => h('Icon', p) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const { createElement } = require('react');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { ThemeProvider } = require('@/theme/Theme');
const { FontScaleProvider } = require('@/theme/scale');
const { DetailTicket, TimelineTicket } = require('@/components/rows');
const { recordStubWidth } = require('@guanyue/shared');

const FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 };
const DATE_FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.55 };
const flat = (s: any): any => mockRN.StyleSheet.flatten(s) ?? {};
const textOf = (n: any) => ([] as unknown[]).concat(n.props.children).filter((c) => typeof c === 'string').join('');

function render(node: any) {
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, createElement(FontScaleProvider, { forced: 2 }, node)));
  });
  return tree;
}

function textNode(tree: any, label: string) {
  return tree.root.findAll((n: any) => n.type === 'Text' && textOf(n) === label)[0];
}

function expectFit(node: any, fit = FIT) {
  expect(node).toBeDefined();
  expect({
    numberOfLines: node.props.numberOfLines,
    adjustsFontSizeToFit: node.props.adjustsFontSizeToFit,
    minimumFontScale: node.props.minimumFontScale,
  }).toEqual(fit);
}

function expectInset(tree: any, label: string) {
  const stub = tree.root.findAll((n: any) => n.type === 'View' && n.props.accessibilityLabel === label)[0];
  expect(stub).toBeDefined();
  const style = flat(stub.props.style);
  const left = style.paddingLeft ?? style.paddingHorizontal ?? 0;
  const right = style.paddingRight ?? style.paddingHorizontal ?? 0;
  expect(left).toBeGreaterThanOrEqual(4);
  expect(right).toBeGreaterThanOrEqual(4);
  const column = tree.root.findAll((n: any) => n.type === 'View' && flat(n.props.style).width === recordStubWidth(2));
  expect(column.length).toBeGreaterThan(0);
  expect(recordStubWidth(2)).toBe(62);
}

describe('qa15 存根大字号', () => {
  const previous = Date.parse('2025-12-30T03:24:00+08:00');
  const now = Date.parse('2026-10-05T12:00:00+08:00');

  it('详情存根：时间、年份、已编辑缩到 0.6，月日缩到 0.55，左右各留至少 4', () => {
    const t = render(createElement(DetailTicket, {
      recordedAt: previous,
      updatedAt: previous + 60_000,
      note: '看完了',
      now,
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onMore() {},
    }));
    for (const label of ['03:24', '2025年', '已编辑']) expectFit(textNode(t, label));
    expectFit(textNode(t, '12月30日'), DATE_FIT);
    expectInset(t, '2025年12月30日 03:24，已编辑');
  });

  it('详情今年日期也单行缩小到 0.55，不拆成两行', () => {
    const recordedAt = Date.parse('2026-10-15T03:24:00+08:00');
    const t = render(createElement(DetailTicket, {
      recordedAt,
      updatedAt: recordedAt,
      note: '看完了',
      now,
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onMore() {},
    }));
    expectFit(textNode(t, '03:24'));
    expectFit(textNode(t, '10月15日'), DATE_FIT);
    expect(textNode(t, '2026年')).toBeUndefined();
    expectInset(t, '10月15日 03:24');
  });

  it('时间线存根：时间单行缩到 0.6，左右各留至少 4', () => {
    const t = render(createElement(TimelineTicket, {
      title: '葬送的芙莉莲',
      type: 'MANGA',
      recordedAt: previous,
      note: '看完了',
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onOpen() {},
    }));
    expectFit(textNode(t, '03:24'));
    expect(textNode(t, '已编辑')).toBeUndefined();
    expectInset(t, '03:24，漫画');
  });
});
