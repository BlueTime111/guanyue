/* eslint-disable @typescript-eslint/no-require-imports */
// qa10 — vc4 原生 UI 回归（Leon 截图 4 个问题）+ 方案 A「彻底移除 NativeWind」验收。
//
// 运行方式：复制到 apps/mobile/src/__qa3__/，`npx jest --testMatch '<rootDir>/src/__qa3__/qa10-native.test.ts'`。
// Platform.OS = 'android'。
//
// 两种渲染模式（自动选择，文件自包含，不依赖 nativewind 是否安装）：
//  - 「生产包装模式」：react-native-css-interop 能解析 且 babel.config.js 仍配置 jsxImportSource 'nativewind'
//    → 用真实的 css-interop 原生运行时注册 View/Text/Pressable…，并把 react/jsx-runtime 换成生产包同款包装
//      （jest.config 用的是普通 babel-preset-expo，且 wrap-jsx 在 NODE_ENV=test 时跳过注册，所以必须手动接上）。
//      d15e5b5 上会复现：函数式 style 的 Pressable 变成 {}。
//  - 「纯 RN 模式」：否则直接渲染 RN 组件（移除 NativeWind 之后的情况）。
//
// 令牌取自 src/theme/palette.ts（= SPEC v0.3.3 §1.1）：accent #345E48 · accent-press #2A4C3A · accent-ink #FFFFFF ·
// danger #B23A2E · danger-press #962F25 · danger-ink #FFFFFF · surface-2 #F1EEE6 · surface-pressed #E8E4DA · text-2 #5E5A50。
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

function mockInteropEnabled(): boolean {
  const fs = require('fs');
  const path = require('path');
  try {
    require.resolve('react-native-css-interop/dist/runtime/native/api');
  } catch {
    return false;
  }
  const babelPath = path.join(process.cwd(), 'babel.config.js');
  if (!fs.existsSync(babelPath)) return false;
  return /jsxImportSource['"]?\s*:\s*['"]nativewind['"]/.test(fs.readFileSync(babelPath, 'utf8'));
}

const mockRN: any = {};
jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  // 与 RN 真 Pressable 一致：style / children 可以是函数，用 { pressed } 调用。
  // 额外把按下态样式放到 stylePressed，供按下态断言使用（收到的 style 已被包装改坏时，按下态也一样是坏的）。
  const Pressable = React.forwardRef((props: any, ref: any) => {
    const isFn = typeof props.style === 'function';
    const style = isFn ? props.style({ pressed: false }) : props.style;
    const stylePressed = isFn ? props.style({ pressed: true }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    const childrenPressed = typeof props.children === 'function' ? props.children({ pressed: true }) : children;
    return h('Pressable', { ...props, style, stylePressed, childrenPressed, ref }, children);
  });
  Pressable.displayName = 'Pressable';
  const FlatList = (props: any) => {
    const removeClipped = props.removeClippedSubviews ?? true; // RN 0.86 FlatList：安卓默认 true
    const header = props.ListHeaderComponent ? h('View', { key: 'header' }, props.ListHeaderComponent) : null;
    const items = (props.data ?? []).map((item: any, index: number) => h('View', { key: props.keyExtractor ? props.keyExtractor(item, index) : index }, props.renderItem({ item, index })));
    return h('FlatList', { ...props, removeClippedSubviews: removeClipped, data: undefined, renderItem: undefined }, header, ...items);
  };
  const listeners = { remove() {} };
  Object.assign(mockRN, {
    View: host('View'), Text: host('Text'), TextInput: host('TextInput'), Image: host('Image'), ScrollView: host('ScrollView'),
    Modal: (p: any) => (p.visible ? h('Modal', p, p.children) : null), Switch: host('Switch'), ActivityIndicator: host('ActivityIndicator'),
    StatusBar: host('StatusBar'), ImageBackground: host('ImageBackground'), KeyboardAvoidingView: host('KeyboardAvoidingView'),
    TouchableHighlight: host('TouchableHighlight'), TouchableOpacity: host('TouchableOpacity'), TouchableWithoutFeedback: host('TouchableWithoutFeedback'),
    VirtualizedList: FlatList, FlatList, Pressable,
    Platform: { OS: 'android', Version: 35, select: (o: any) => (o.android ?? o.native ?? o.default) },
    StyleSheet: { create: (s: any) => s, flatten: (s: any) => (Array.isArray(s) ? Object.assign({}, ...s.flat(Infinity).filter(Boolean)) : s ?? {}), hairlineWidth: 1, absoluteFill: {} },
    PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n: number) => n, getPixelSizeForLayoutSize: (n: number) => n * 3 },
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', setColorScheme() {}, addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    AccessibilityInfo: { isReduceMotionEnabled: () => Promise.resolve(false), addEventListener: () => listeners },
    I18nManager: { isRTL: false },
    PlatformColor: (...c: string[]) => ({ semantic: c }),
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
  });
  return mockRN;
});

// 生产 JSX 包装（仅「生产包装模式」）：每个元素先查 interopComponents。
function mockWrap(real: any) {
  if (!mockInteropEnabled()) return real;
  const wrap = (fn: any) => (type: any, props: any, ...rest: any[]) => {
    const { interopComponents } = require('react-native-css-interop/dist/runtime/native/api');
    if (props && props.cssInterop === false) delete props.cssInterop;
    else type = interopComponents.get(type) ?? type;
    return fn.call(real, type, props, ...rest);
  };
  return { ...real, jsx: wrap(real.jsx), jsxs: wrap(real.jsxs), jsxDEV: real.jsxDEV ? wrap(real.jsxDEV) : undefined };
}
jest.mock('react/jsx-runtime', () => mockWrap(jest.requireActual('react/jsx-runtime')));
jest.mock('react/jsx-dev-runtime', () => mockWrap(jest.requireActual('react/jsx-dev-runtime')));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 32, bottom: 48, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (p: any) => h('Icon', p) };
});
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));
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
jest.mock('react-native-svg', () => {
  const { createElement: h } = require('react');
  const host = (n: string) => (p: any) => h(n, p, p.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path'), G: host('G') };
});

const { createElement } = require('react');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const INTEROP = mockInteropEnabled();
const api = INTEROP ? require('react-native-css-interop/dist/runtime/native/api') : null;
if (api) {
  // 与 react-native-css-interop/dist/runtime/components.js 相同的注册（原生）。
  for (const name of ['Image', 'Pressable', 'Switch', 'Text', 'TouchableHighlight', 'TouchableOpacity', 'TouchableWithoutFeedback', 'View']) {
    api.cssInterop(mockRN[name], { className: 'style' });
  }
  api.cssInterop(mockRN.TextInput, { className: { target: 'style', nativeStyleToProp: { textAlign: true } } });
  api.remapProps(mockRN.FlatList, { className: 'style', contentContainerClassName: 'contentContainerStyle' });
}
// 测试文件里直接 createElement 的元素也走同一条路径（与源码 JSX 一致）。
const wrapType = (t: any) => (api ? api.interopComponents.get(t) ?? t : t);

const ROOT = process.cwd(); // apps/mobile
const SRC = join(ROOT, 'src');
const { lightPalette: P, darkPalette: DARK } = require('@/theme/palette');
const { ThemeProvider } = require('@/theme/Theme');
const ui = require('@/components/ui');

function render(el: any, scheme: 'light' | 'dark' = 'light') {
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: scheme }, el));
  });
  return tree;
}
const flat = (s: any): any => mockRN.StyleSheet.flatten(s) ?? {};
const hosts = (tree: any, type: string) => tree.root.findAll((n: any) => n.type === type);
const buttons = (tree: any) => hosts(tree, 'Pressable').filter((n: any) => n.props.accessibilityRole === 'button');
function hostChildren(node: any): any[] {
  const out: any[] = [];
  const walk = (n: any) => n.children.forEach((c: any) => {
    if (typeof c === 'string') return;
    if (typeof c.type === 'string') out.push(c);
    else walk(c);
  });
  walk(node);
  return out;
}
function textsIn(node: any): { text: string; color: string }[] {
  return node.findAll((n: any) => n.type === 'Text').map((n: any) => ({
    text: [].concat(n.props.children).filter((c: any) => typeof c === 'string').join(''),
    color: flat(n.props.style).color,
  }));
}
const isNoBg = (v: unknown) => v === undefined || v === 'transparent';

const WEB_ONLY_KEYS = ['cursor', 'transition', 'transitionProperty', 'outline', 'outlineStyle', 'userSelect', 'whiteSpace', 'textOverflow', 'backdropFilter', 'gridTemplateColumns', 'boxSizing', 'WebkitLineClamp'];
function webOnlyHits(tree: any): string[] {
  const hits: string[] = [];
  tree.root.findAll((n: any) => typeof n.type === 'string').forEach((n: any) => {
    const s = flat(n.props.style);
    for (const [k, v] of Object.entries(s)) {
      if (WEB_ONLY_KEYS.includes(k)) hits.push(`${n.type}.${k}`);
      if (k === 'position' && (v === 'fixed' || v === 'sticky')) hits.push(`${n.type}.position=${v}`);
      if (k === 'display' && !['flex', 'none', 'contents'].includes(String(v))) hits.push(`${n.type}.display=${v}`);
      if (typeof v === 'string' && /calc\(|\d(vh|vw|rem|em)\b|var\(--/.test(v)) hits.push(`${n.type}.${k}=${v}`);
    }
  });
  return hits;
}

/** settings.tsx 里未导出的备份页 Row：取出 Pressable 的 style 箭头函数源码（若修复后改成对象 style，请同步改这里的正则），用 palette 求值（纯对象字面量，无 TS 语法）。 */
function settingsRowStyleFn(): ((s: { pressed: boolean }) => any) | null {
  const src = readFileSync(join(SRC, 'app/settings.tsx'), 'utf8');
  const start = src.indexOf('function Row(');
  if (start < 0) return null;
  const body = src.slice(start, src.indexOf('\n}\n', start));
  const m = body.match(/<Pressable[^>]*?style=\{(\(\{\s*pressed\s*\}\)\s*=>\s*\(\{[\s\S]*?\}\))\}/);
  if (!m) return null;
  return new Function('palette', `return ${m[1]};`)(P);
}

describe('qa10 前置：渲染模式', () => {
  it(`当前模式：${INTEROP ? '生产包装模式（css-interop 原生运行时已接上）' : '纯 RN 模式（未检测到 NativeWind 包装）'}`, () => {
    if (INTEROP) {
      expect(api.interopComponents.get(mockRN.Pressable)).toBeDefined();
      expect(api.interopComponents.get(mockRN.View)).toBeDefined();
    } else {
      expect(INTEROP).toBe(false);
    }
  });
  it('对照组：对象 style 的 Pressable（首页 FAB 写法）原样保留', () => {
    const t = render(createElement(wrapType(mockRN.Pressable), { style: { backgroundColor: P.accent, height: 52 } }, createElement(wrapType(mockRN.Text), null, 'x')));
    expect(flat(hosts(t, 'Pressable')[0].props.style)).toMatchObject({ backgroundColor: P.accent, height: 52 });
  });
});

describe('qa10 方案 A：NativeWind 已彻底移除', () => {
  it('(a) babel.config.js 没有 jsxImportSource "nativewind"，也没有 "nativewind/babel" 预设', () => {
    const babel = readFileSync(join(ROOT, 'babel.config.js'), 'utf8');
    expect(babel).not.toMatch(/jsxImportSource['"]?\s*:\s*['"]nativewind/);
    expect(babel).not.toMatch(/['"]nativewind\/babel['"]/);
  });
  it('(b) metro.config.js 没有 withNativeWind', () => {
    const metro = readFileSync(join(ROOT, 'metro.config.js'), 'utf8');
    expect(metro).not.toMatch(/withNativeWind|nativewind\/metro/);
  });
  it('(c) package.json dependencies/devDependencies 不含 nativewind、react-native-css-interop、tailwindcss', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const names = Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) });
    expect(names.filter((n) => ['nativewind', 'react-native-css-interop', 'tailwindcss'].includes(n))).toEqual([]);
  });
  it('(d) 源码不 import global.css / nativewind，且没有 nativewind-env.d.ts 类型文件', () => {
    const hits: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((n: string) => {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== '__qa3__' && n !== 'node_modules') walk(p); return; }
      if (!/\.(tsx?|jsx?)$/.test(n)) return;
      readFileSync(p, 'utf8').split('\n').forEach((l: string, i: number) => {
        if (/(import|require)\s*\(?\s*['"][^'"]*global\.css['"]|from\s+['"][^'"]*global\.css['"]|['"](nativewind|react-native-css-interop)(\/[^'"]*)?['"]/.test(l)) hits.push(`${p.slice(ROOT.length + 1)}:${i + 1}`);
      });
    });
    walk(SRC);
    if (existsSync(join(ROOT, 'nativewind-env.d.ts'))) hits.push('nativewind-env.d.ts');
    expect(hits).toEqual([]);
  });
  it('(e) 没有 tailwind.config.* 文件', () => {
    expect(readdirSync(ROOT).filter((n) => /^tailwind\.config\./.test(n))).toEqual([]);
  });
});

describe('qa10 Bug1 底部主按钮', () => {
  it('PrimaryButton：底 accent、高 52、圆角 14、内容居中', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '创建作品', onPress() {} }));
    const s = flat(hosts(t, 'Pressable')[0].props.style);
    expect(s.backgroundColor).toBe(P.accent);
    expect(s.height ?? s.minHeight).toBe(52);
    expect(s.borderRadius).toBe(14);
    expect(s.alignItems).toBe('center');
    expect(s.justifyContent).toBe('center');
    expect(s.flexDirection).toBe('row');
  });
  for (const file of ['screens/WorkForm.tsx', 'screens/RecordForm.tsx']) {
    it(`${file} 主按钮在 KeyboardAvoidingView 里，键盘上方 12、收起 insets.bottom + 16`, () => {
      const src = readFileSync(join(SRC, file), 'utf8');
      expect(src).toContain('behavior="padding"');
      expect(src).toContain('keyboardShouldPersistTaps="handled"');
      expect(src).toMatch(/paddingBottom:\s*dockedButtonGap\(keyboardHeight,\s*insets\.bottom\)/);
      expect(src).not.toMatch(/position:\s*'fixed'/);
    });
  }
});

describe('qa10 按下态（SPEC §1.2.1 / §2.2）', () => {
  it('PrimaryButton（创建作品/保存、保存记录、添加记录、空库添加作品共用）：静止 accent，按下 accent-press', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '保存记录', icon: 'check', onPress() {} }));
    const b = hosts(t, 'Pressable')[0];
    expect(flat(b.props.style).backgroundColor).toBe(P.accent);
    expect(flat(b.props.stylePressed).backgroundColor).toBe(P.accentPress);
  });
  it('确认这些按钮都用 PrimaryButton（共用上面的按下态）', () => {
    const uses: [string, RegExp][] = [
      ['screens/WorkForm.tsx', /<PrimaryButton label=\{mode === 'new' \? '创建作品' : '保存'\}/],
      ['screens/RecordForm.tsx', /<PrimaryButton label="保存记录"/],
      ['app/work/[id]/index.tsx', /<PrimaryButton label="添加记录"/],
    ];
    for (const [f, re] of uses) expect([f, re.test(readFileSync(join(SRC, f), 'utf8'))]).toEqual([f, true]);
  });
  it('PrimaryButton danger：静止 danger，按下 danger-press', () => {
    const t = render(createElement(ui.PrimaryButton, { label: '删除', danger: true, onPress() {} }));
    const b = hosts(t, 'Pressable')[0];
    expect(flat(b.props.style).backgroundColor).toBe(P.danger);
    expect(flat(b.props.stylePressed).backgroundColor).toBe(P.dangerPress);
  });
  it('QuietButton（ui.tsx ~149）：按下 surface-pressed', () => {
    const t = render(createElement(ui.QuietButton, { label: '取消', onPress() {} }));
    expect(flat(hosts(t, 'Pressable')[0].props.stylePressed).backgroundColor).toBe(P.surfacePressed);
  });
  it('AnchoredMenu 菜单项（ui.tsx ~392）：静止透明，按下 surface-pressed', () => {
    const t = render(createElement(ui.AnchoredMenu, { visible: true, anchor: null, onClose() {}, items: [{ label: '数据与备份', icon: 'db', onPress() {} }] }));
    const row = buttons(t)[0];
    expect(isNoBg(flat(row.props.style).backgroundColor)).toBe(true);
    expect(flat(row.props.stylePressed).backgroundColor).toBe(P.surfacePressed);
  });
  it('ActionSheet 行（ui.tsx ~335）：静止透明，按下 surface-pressed', () => {
    const t = render(createElement(ui.ActionSheet, { visible: true, caption: '无职转生', onClose() {}, items: [{ label: '编辑作品', icon: 'pen', onPress() {} }] }));
    const row = buttons(t).find((n: any) => textsIn(n).some((x) => x.text === '编辑作品'));
    expect(row).toBeDefined();
    expect(isNoBg(flat(row.props.style).backgroundColor)).toBe(true);
    expect(flat(row.props.stylePressed).backgroundColor).toBe(P.surfacePressed);
  });
  it('备份页 Row（settings.tsx:257）：静止透明，按下 surface-pressed（源码求值）', () => {
    const fn = settingsRowStyleFn();
    expect(fn).not.toBeNull();
    // 生产包装模式下，函数式 style 会被包装替换成 {}（源码求值看不到这一层），因此这里同样判失败。
    expect({ wrapperStripsFunctionStyle: INTEROP }).toEqual({ wrapperStripsFunctionStyle: false });
    expect(isNoBg(fn!({ pressed: false }).backgroundColor)).toBe(true);
    expect(fn!({ pressed: true }).backgroundColor).toBe(P.surfacePressed);
  });
  function ticketCard(tree: any) {
    const cards = hosts(tree, 'View').filter((n: any) => n.props.testID === 'ticket-card');
    expect(cards).toHaveLength(1);
    return cards[0];
  }
  function ticketOutlineOf(card: any) {
    let host = card.parent;
    while (host) {
      const found = host.findAll((n: any) => n.props?.testID === 'ticket-outline')[0];
      if (found) return found;
      host = host.parent;
    }
    return undefined;
  }
  function expectWholeTicket(card: any, palette: any, fill: string, variant: 'list' | 'mini' | 'record' = 'list') {
    const already = Boolean(ticketOutlineOf(card));
    if (!already) {
      const style = flat(card.props.style);
      expect(style.backgroundColor).toBe(fill);
      expect(style.borderWidth).toBe(1);
      expect(style.borderColor).toBe(palette.cardLine);
      expect(style.elevation).toBeUndefined();
      expect(style.boxShadow).toBeUndefined();
      expect(flat(card.findByProps({ testID: 'ticket-body' }).props.style).padding).toBe(0);
    }
    const columns = card.findAll((n: any) => {
      if (n.type !== 'View') return false;
      const column = flat(n.props.style);
      return column.flex === 1 || (typeof column.width === 'number' && column.paddingTop != null);
    });
    expect(columns).toHaveLength(2);
    for (const column of columns) expect(flat(column.props.style).backgroundColor).toBeUndefined();
    if (!already) {
      act(() => {
        card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 88 } } });
      });
    }
    const { LIST_STUB_WIDTH, LIST_TEAR_RADIUS, MINI_TEAR_RADIUS, TEAR_RADIUS, recordStubWidth } = require('@guanyue/shared');
    const { straightSegmentCrosses } = require('@/components/notch');
    const { bottomShadowNotch, ticketOutline } = require('@/components/ticketOutline');
    const spec = variant === 'mini'
      ? { stub: recordStubWidth(1), radius: MINI_TEAR_RADIUS, corner: 10 }
      : variant === 'record'
        ? { stub: recordStubWidth(1), radius: TEAR_RADIUS, corner: 12 }
        : { stub: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS, corner: 10 };
    expect(flat(card.props.style).backgroundColor).toBeUndefined();
    expect(flat(card.props.style).borderWidth).toBeUndefined();
    expect(flat(card.props.style).elevation).toBeUndefined();
    expect(flat(card.props.style).boxShadow).toBeUndefined();
    expect(flat(card.findByProps({ testID: 'ticket-body' }).props.style).padding).toBe(1);
    let decorHost = card.parent;
    let decor: any;
    while (decorHost && !decor) {
      decor = decorHost.findAll((n: any) => n.props?.testID === 'ticket-decor')[0];
      decorHost = decor ? decorHost : decorHost.parent;
    }
    expect(decor).toBeDefined();
    expect(decor.props.pointerEvents).toBe('none');
    expect(flat(decor.props.style).position).toBe('absolute');
    expect(flat(card.props.style).position).toBe('relative');
    const zHits: { type: unknown; testID: unknown; zIndex: unknown }[] = [];
    const cardId = card.props?.testID;
    const walkZ = (node: any) => {
      for (const child of node?.children ?? []) {
        if (!child || typeof child === 'string') continue;
        const style = flat(child.props?.style);
        if (child.props?.testID !== cardId && style.zIndex != null) zHits.push({ type: typeof child.type === 'string' ? child.type : child.type?.name, testID: child.props?.testID, zIndex: style.zIndex });
        walkZ(child);
      }
    };
    walkZ(card);
    expect(zHits).toEqual([]);
    expect(card.findAll((n: any) => n.props?.testID === 'ticket-outline')).toHaveLength(0);
    const outline = decor.findByProps({ testID: 'ticket-outline' });
    expect(outline.props.fill).toBe(fill);
    expect(outline.props.stroke).toBe(palette.cardLine);
    expect(outline.props.strokeWidth).toBe(1);
    expect(outline.props.d).toBe(ticketOutline(320, 88, spec.stub, spec.radius, spec.corner));
    let shadowHost = card.parent;
    let shadow: any;
    while (shadowHost && !shadow) {
      shadow = shadowHost.findAll((n: any) => n.props?.testID === 'ticket-shadow')[0];
      shadowHost = shadow ? shadowHost : shadowHost.parent;
    }
    expect(shadow).toBeDefined();
    expect(shadow.props.fill).toBe(palette.ticketShadow);
    expect(shadow.props.d).toBe(outline.props.d);
    const dy = palette === P ? 1 : 2;
    expect(shadow.props.transform).toBe(`translate(0 ${dy})`);
    let coverHost = card.parent;
    let cover: any;
    while (coverHost && !cover) {
      cover = coverHost.findAll((n: any) => n.props?.testID === 'ticket-shadow-notch')[0];
      coverHost = cover ? coverHost : coverHost.parent;
    }
    expect(cover).toBeDefined();
    expect(cover.props.d).toBe(bottomShadowNotch(spec.stub, 88, spec.radius + dy));
    expect(cover.props.fill).toBe(palette.bg);
    expect(straightSegmentCrosses(outline.props.d, 0, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
    expect(straightSegmentCrosses(outline.props.d, 88, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
    const dots = card.findAll((n: any) => n.type === 'Circle');
    expect(dots.length).toBeGreaterThan(0);
    for (const dot of dots) expect(dot.props.fill).toBe(palette.perf);
  }
  function homeRow(scheme: 'light' | 'dark') {
    const { ListWorkRow } = require('@/components/rows');
    const palette = scheme === 'dark' ? DARK : P;
    const work = { id: 'w1', title: '无职转生', type: 'MOVIE', createdAt: 1759500000000, entryCount: 0, latestRecordedAt: null, latestNote: null, latestCoverPath: null, latestCoverRevision: null, imageCacheRevision: 0 };
    const t = render(createElement(ListWorkRow, { work, sortAdded: false, now: 1759600000000, timeZone: 'Asia/Shanghai', onPress() {} }), scheme);
    const row = hosts(t, 'Pressable')[0];
    let pressed: any;
    act(() => {
      pressed = TR.create(createElement(ThemeProvider, { forced: scheme }, row.props.childrenPressed));
    });
    return { row, palette, resting: ticketCard(t), pressed: ticketCard(pressed) };
  }
  it('首页作品票根按下时整张换 surface-pressed，缺口、描边、打孔、阴影和首字块不动', () => {
    const light = homeRow('light');
    expect(isNoBg(flat(light.row.props.style).backgroundColor)).toBe(true);
    expect(isNoBg(flat(light.row.props.stylePressed).backgroundColor)).toBe(true);
    expectWholeTicket(light.resting, P, P.card);
    expectWholeTicket(light.pressed, P, P.surfacePressed);
    const mark = (card: any) => card.findAll((n: any) => n.type === 'View' && flat(n.props.style).width === 40 && flat(n.props.style).height === 40)[0];
    expect(flat(mark(light.resting).props.style).backgroundColor).toBe(P.movieBg);
    expect(flat(mark(light.pressed).props.style).backgroundColor).toBe(P.movieBg);
    expect(flat(light.resting.props.style).boxShadow).toBe(flat(light.pressed.props.style).boxShadow);
    const dark = homeRow('dark');
    expectWholeTicket(dark.resting, DARK, DARK.card);
    expectWholeTicket(dark.pressed, DARK, DARK.surfacePressed);
    expect(flat(mark(dark.pressed).props.style).backgroundColor).toBe(DARK.movieBg);
  });
  it('可按的迷你票根和记录票根也是整张换底', () => {
    const { TimelineTicket } = require('@/components/rows');
    const mini = render(createElement(TimelineTicket, {
      title: '葬送的芙莉莲', type: 'MANGA', recordedAt: 1759600000000, note: '', timeZone: 'Asia/Shanghai', expanded: false, onToggle() {}, onOpen() {},
    }));
    const miniRow = hosts(mini, 'Pressable')[0];
    let miniPressed: any;
    act(() => {
      miniPressed = TR.create(createElement(ThemeProvider, { forced: 'light' }, miniRow.props.childrenPressed));
    });
    expect(isNoBg(flat(miniRow.props.style).backgroundColor)).toBe(true);
    expect(isNoBg(flat(miniRow.props.stylePressed).backgroundColor)).toBe(true);
    expect(flat(miniRow.props.style).borderRadius).toBeUndefined();
    expectWholeTicket(ticketCard(mini), P, P.card, 'mini');
    expectWholeTicket(ticketCard(miniPressed), P, P.surfacePressed, 'mini');
    const record = render(createElement(TimelineTicket, {
      title: '葬送的芙莉莲', type: 'MANGA', recordedAt: 1759600000000, note: '看完了', timeZone: 'Asia/Shanghai', expanded: false, onToggle() {}, onOpen() {},
    }));
    act(() => {
      ticketCard(record).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 88 } } });
    });
    expect(ticketOutlineOf(ticketCard(record)).props.fill).toBe(P.card);
    const name = hosts(record, 'Pressable').find((n: any) => n.props.accessibilityLabel === '打开作品 葬送的芙莉莲');
    act(() => { name.props.onPressIn(); });
    expectWholeTicket(ticketCard(record), P, P.surfacePressed, 'record');
    act(() => { name.props.onPressOut(); });
    expect(ticketOutlineOf(ticketCard(record)).props.fill).toBe(P.card);
  });
});

describe('qa10 对话框按钮（UI设计 新 diff 行）', () => {
  function dialog(danger: boolean) {
    const t = render(createElement(ui.Dialog, { visible: true, title: '删除《无职转生》？', body: 'b', cancelLabel: '取消', confirmLabel: danger ? '删除' : '重新选择', danger, onCancel() {}, onConfirm() {} }));
    const all = buttons(t);
    const confirm = all.find((n: any) => textsIn(n).some((x) => x.text === (danger ? '删除' : '重新选择')));
    const cancel = all.find((n: any) => textsIn(n).some((x) => x.text === '取消'));
    return { confirm, cancel };
  }
  it('确认（非破坏）：高 44、圆角 14、底 accent、字 accent-ink', () => {
    const { confirm } = dialog(false);
    expect(confirm).toBeDefined();
    const s = flat(confirm.props.style);
    expect([s.height ?? s.minHeight, s.borderRadius, s.backgroundColor]).toEqual([44, 14, P.accent]);
    expect(textsIn(confirm).find((x) => x.text === '重新选择')!.color).toBe(P.accentInk);
  });
  it('确认（破坏性）：高 44、圆角 14、底 danger、字 danger-ink（浅色下 = accent-ink #FFFFFF）', () => {
    const { confirm } = dialog(true);
    expect(confirm).toBeDefined();
    const s = flat(confirm.props.style);
    expect([s.height ?? s.minHeight, s.borderRadius, s.backgroundColor]).toEqual([44, 14, P.danger]);
    const color = textsIn(confirm).find((x) => x.text === '删除')!.color;
    expect(color).toBe(P.dangerInk);
    expect(color).toBe(P.accentInk);
  });
  it('取消（SPEC §2.10 = 次按钮 secondary）：高 44、圆角 14、底 surface-2、字 text', () => {
    const { cancel } = dialog(true);
    expect(cancel).toBeDefined();
    const s = flat(cancel.props.style);
    expect([s.height ?? s.minHeight, s.borderRadius, s.backgroundColor]).toEqual([44, 14, P.surface2]);
    expect(textsIn(cancel).find((x) => x.text === '取消')!.color).toBe(P.text);
  });
  // UI设计 更正后第 7 行 / SPEC §2.10：两个等分、间距 10、44 高；左 = 次按钮，右 = 确认（破坏性 danger-fill，否则 primary）。
  // danger-fill / primary 是 SPEC §2.2 的按钮变体名，不是 palette.ts 的颜色令牌：
  //   primary     = 底 accent（#345E48 / 深 #86BC9A）+ 字 accent-ink（#FFFFFF / #0F2418）
  //   danger-fill = 底 danger（#B23A2E / 深 #F38D86）+ 字 danger-ink（#FFFFFF / #2B0B09）
  const VARIANT = {
    primary: { bg: P.accent, fg: P.accentInk },
    'danger-fill': { bg: P.danger, fg: P.dangerInk },
  } as const;
  for (const danger of [false, true]) {
    const variant = danger ? 'danger-fill' : 'primary';
    const confirmLabel = danger ? '删除' : '重新选择';
    it(`按钮行（${danger ? '破坏性' : '非破坏'}）：两按钮等宽（flex 1 / 相同 flexGrow）、间距 10、都 44 高；左 = 次按钮「取消」，右 = 确认（${variant}）`, () => {
      const t = render(createElement(ui.Dialog, { visible: true, title: 't', body: 'b', cancelLabel: '取消', confirmLabel, danger, onCancel() {}, onConfirm() {} }));
      const rowNode = hosts(t, 'View').find((n: any) => {
        const s = flat(n.props.style);
        if (s.flexDirection !== 'row') return false;
        const kids = hostChildren(n);
        return kids.length === 2 && textsIn(kids[0]).some((x) => x.text === '取消') && textsIn(kids[1]).some((x) => x.text === confirmLabel);
      });
      expect(rowNode).toBeDefined();
      expect(flat(rowNode.props.style).gap).toBe(10);
      const [left, right] = hostChildren(rowNode);
      const grow = (n: any) => { const s = flat(n.props.style); return s.flex ?? s.flexGrow; };
      expect(grow(left)).toBeGreaterThan(0);
      expect(grow(left)).toBe(grow(right));
      const leftBtn = left.type === 'Pressable' ? left : left.find((n: any) => n.type === 'Pressable');
      const rightBtn = right.type === 'Pressable' ? right : right.find((n: any) => n.type === 'Pressable');
      for (const b of [leftBtn, rightBtn]) { const s = flat(b.props.style); expect(s.height ?? s.minHeight).toBe(44); }
      expect(flat(leftBtn.props.style).backgroundColor).toBe(P.surface2);
      expect(textsIn(leftBtn).find((x) => x.text === '取消')!.color).toBe(P.text);
      expect(flat(rightBtn.props.style).backgroundColor).toBe(VARIANT[variant].bg);
      expect(textsIn(rightBtn).find((x) => x.text === confirmLabel)!.color).toBe(VARIANT[variant].fg);
    });
  }
  // UI 澄清：primary / danger-fill 是 SPEC §2.2 的按钮样式名，不是令牌。
  //   primary     = 底 accent、字 accent-ink、按下 accent-press
  //   danger-fill = 底 danger、字 danger-ink 且 fontWeight '700'、按下 danger-press
  //   取消（次按钮 secondary）= 底 surface-2、字 text、按下 surface-pressed
  const STYLE = {
    primary: { bg: P.accent, fg: P.accentInk, pressed: P.accentPress },
    'danger-fill': { bg: P.danger, fg: P.dangerInk, pressed: P.dangerPress },
  } as const;
  for (const danger of [false, true]) {
    const name = danger ? 'danger-fill' : 'primary';
    const label = danger ? '删除' : '重新选择';
    it(`对话框确认按钮 = ${name}：静止底 ${danger ? 'danger' : 'accent'}、字 ${danger ? 'danger-ink' : 'accent-ink'}${danger ? '（fontWeight 700）' : ''}、按下 ${danger ? 'danger-press' : 'accent-press'}`, () => {
      const t = render(createElement(ui.Dialog, { visible: true, title: 't', body: 'b', cancelLabel: '取消', confirmLabel: label, danger, onCancel() {}, onConfirm() {} }));
      const btn = buttons(t).find((n: any) => textsIn(n).some((x) => x.text === label));
      expect(btn).toBeDefined();
      expect(flat(btn.props.style).backgroundColor).toBe(STYLE[name].bg);
      expect(flat(btn.props.stylePressed).backgroundColor).toBe(STYLE[name].pressed);
      const textNode = btn.findAll((n: any) => n.type === 'Text').find((n: any) => ([] as unknown[]).concat(n.props.children).includes(label));
      expect(flat(textNode.props.style).color).toBe(STYLE[name].fg);
      if (danger) expect(flat(textNode.props.style).fontWeight).toBe('700');
    });
  }
  it('对话框取消按钮（secondary）：静止底 surface-2、按下 surface-pressed', () => {
    const t = render(createElement(ui.Dialog, { visible: true, title: 't', body: 'b', cancelLabel: '取消', confirmLabel: '删除', danger: true, onCancel() {}, onConfirm() {} }));
    const btn = buttons(t).find((n: any) => textsIn(n).some((x) => x.text === '取消'));
    expect(btn).toBeDefined();
    expect(flat(btn.props.style).backgroundColor).toBe(P.surface2);
    expect(flat(btn.props.stylePressed).backgroundColor).toBe(P.surfacePressed);
  });
});

describe('qa10 Bug2/3 下拉与「更多」菜单', () => {
  const anchor = { x: 32, y: 426, width: 329, height: 52 };
  function menu(items: any[]) {
    return render(createElement(ui.AnchoredMenu, { visible: true, anchor, onClose() {}, items }));
  }
  it('菜单容器：底 surface、圆角 14、elevation 8、上下内边距 6', () => {
    const t = menu([{ label: '数据与备份', icon: 'db', onPress() {} }]);
    const box = hosts(t, 'View').map((n: any) => flat(n.props.style)).find((s: any) => s.position === 'absolute');
    expect(box).toMatchObject({ backgroundColor: P.surface, borderRadius: 14, elevation: 8, paddingVertical: 6 });
  });
  it('「更多」菜单项：一行（flexDirection row），图标与文字在同一行容器，左右 16、高 48', () => {
    const t = menu([{ label: '数据与备份', icon: 'db', onPress() {} }]);
    const rows = buttons(t);
    expect(rows).toHaveLength(1);
    const s = flat(rows[0].props.style);
    expect(s).toMatchObject({ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 });
    expect(s.height).toBeUndefined();
    expect(hostChildren(rows[0]).map((n) => n.type)).toEqual(['Icon', 'Text']);
  });
  it('类型下拉：选中项「电影」的 图标 + 文字 + ✓ 在同一行', () => {
    const t = menu([
      { label: '漫画', icon: 'manga', onPress() {} },
      { label: '电影', icon: 'film', selected: true, onPress() {} },
      { label: '剧集', icon: 'tv', onPress() {} },
    ]);
    const movie = buttons(t)[1];
    expect(flat(movie.props.style).flexDirection).toBe('row');
    expect(hostChildren(movie).map((n) => n.type)).toEqual(['Icon', 'Text', 'Icon']);
  });
  it('WorkForm 类型下拉选项带类型图标（SPEC §2.7：漫画/电影/剧集各带图标 18）', () => {
    const src = readFileSync(join(SRC, 'screens/WorkForm.tsx'), 'utf8');
    const block = src.slice(src.indexOf('<AnchoredMenu'), src.indexOf('/>', src.indexOf('<AnchoredMenu')));
    expect(block).toMatch(/icon:/);
  });
  it('锚定：类型下拉按触发框测得的位置对齐（left = anchor.x，宽 = anchor.width），不是固定 right:16', () => {
    const t = menu([{ label: '漫画', icon: 'manga', onPress() {} }]);
    const box = hosts(t, 'View').map((n: any) => flat(n.props.style)).find((s: any) => s.position === 'absolute');
    expect(box.top).toBe(anchor.y + anchor.height + 4);
    expect(box.left).toBe(anchor.x);
    expect(box.width ?? box.minWidth).toBe(anchor.width);
  });
});

describe('qa10 面板行 / 备份行 排版（UI设计 新 diff 行）', () => {
  it('ActionSheet 行：flexDirection row，图标 + 文字同一行，间距 14，minHeight 52，上下 14，顶对齐第一行', () => {
    const t = render(createElement(ui.ActionSheet, { visible: true, caption: '无职转生', onClose() {}, items: [{ label: '编辑作品', icon: 'pen', onPress() {} }, { label: '删除作品', icon: 'trash', danger: true, onPress() {} }] }));
    const rows = buttons(t).filter((n: any) => textsIn(n).some((x) => x.text === '编辑作品' || x.text === '删除作品'));
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const s = flat(row.props.style);
      expect([s.flexDirection, s.gap, s.minHeight, s.paddingVertical]).toEqual(['row', 14, 52, 14]);
      expect(s.height).toBeUndefined();
      expect(s.alignItems).toBe('flex-start');
      expect(s.justifyContent).toBeUndefined();
      expect(hostChildren(row).map((n) => n.type)).toEqual(['Icon', 'Text']);
    }
  });
  it('备份页 Row：flexDirection row，间距 12，行高 64（源码求值）；图标块与文字是同一 Pressable 的直接子节点', () => {
    const fn = settingsRowStyleFn();
    expect(fn).not.toBeNull();
    // 生产包装模式下，函数式 style 会被包装替换成 {}（源码求值看不到这一层），因此这里同样判失败。
    expect({ wrapperStripsFunctionStyle: INTEROP }).toEqual({ wrapperStripsFunctionStyle: false });
    const s = fn!({ pressed: false });
    expect([s.flexDirection, s.gap, s.height ?? s.minHeight]).toEqual(['row', 12, 64]);
    const src = readFileSync(join(SRC, 'app/settings.tsx'), 'utf8');
    const row = src.slice(src.indexOf('function Row('), src.indexOf('\n}\n', src.indexOf('function Row(')));
    expect(row).toMatch(/<Pressable[\s\S]*?>\s*<View[^>]*>\s*<Icon name=\{icon\}[\s\S]*?<\/View>\s*<View style=\{\{ flex: 1 \}\}>\s*<Text/);
  });
});

describe('qa10 Bug4 首页列表', () => {
  const work = { id: 'w1', title: '无职转生', type: 'MOVIE', createdAt: 1759500000000, entryCount: 0, latestRecordedAt: null, latestNote: null, latestCoverPath: null, latestCoverRevision: null, imageCacheRevision: 0 };
  it('ListWorkRow 渲染 1 张卡（含作品名），外层行保留 marginHorizontal 16 / 圆角 10', () => {
    const { ListWorkRow } = require('@/components/rows');
    const t = render(createElement(ListWorkRow, { work, sortAdded: false, now: 1759600000000, timeZone: 'Asia/Shanghai', onPress() {} }));
    expect(textsIn(t.root).map((x) => x.text)).toContain('无职转生');
    const row = hosts(t, 'Pressable')[0];
    expect(flat(row.props.style)).toMatchObject({ marginHorizontal: 16, marginBottom: 8, borderRadius: 10 });
  });
  for (const file of ['app/index.tsx', 'app/timeline.tsx']) {
    it(`${file}：带 stickyHeaderIndices 的 FlatList 显式 removeClippedSubviews={false}（安卓默认 true）`, () => {
      const src = readFileSync(join(SRC, file), 'utf8');
      const lists = src.split('<FlatList').slice(1).map((s) => s.slice(0, s.indexOf('renderItem')));
      const sticky = lists.filter((s) => /stickyHeaderIndices/.test(s));
      expect(sticky.length).toBeGreaterThan(0);
      for (const s of sticky) expect(s).toMatch(/removeClippedSubviews=\{false\}/);
    });
  }
});

describe('qa10 原生样式里没有 web 专用键', () => {
  it('主按钮 / 次按钮 / Chip / 菜单 / 列表行 的扁平样式无 web 专用键值', () => {
    const { ListWorkRow } = require('@/components/rows');
    const t = render(createElement(wrapType(mockRN.View), null,
      createElement(ui.PrimaryButton, { label: 'a', onPress() {} }),
      createElement(ui.QuietButton, { label: 'b', onPress() {} }),
      createElement(ui.Chip, { label: 'c', selected: true, onPress() {} }),
      createElement(ui.AnchoredMenu, { visible: true, anchor: null, onClose() {}, items: [{ label: 'd', icon: 'db', onPress() {} }] }),
      createElement(ListWorkRow, { work: { id: 'w', title: 't', type: 'MANGA', createdAt: 0, entryCount: 0, latestRecordedAt: null, latestNote: null, latestCoverPath: null, latestCoverRevision: null, imageCacheRevision: 0 }, sortAdded: true, now: 0, timeZone: 'UTC', onPress() {} })));
    expect(webOnlyHits(t)).toEqual([]);
  });
});
