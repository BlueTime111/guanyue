/* eslint-disable @typescript-eslint/no-require-imports */
// 新出错页（产品裁定）：标题「回首遇到问题，没能打开」；「重新打开」= 中号主按钮（PrimaryButton compact：minHeight 44、15/700、左右 18、圆角 14），
// 真的调用 expo-router 的 retry；技术信息小字、次要色、最多 3 行；底部留白 = insets.bottom + 16（自带 SafeAreaProvider）；
// 网页端出错页也注入 outline 重置（只注入一次）；不依赖 window.location（RN 安全）；深浅色都用主题令牌；不套 Provider 也能渲染。
import { readFileSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';

let mockScheme: 'light' | 'dark' = 'light';
const mockPlatform: any = { OS: 'android', select: (o: any) => (o[mockPlatform.OS] ?? o.native ?? o.default) };
const mockInsets = { top: 24, bottom: 34, left: 0, right: 0 };
const mockHide = jest.fn(() => Promise.resolve());
jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  const Pressable = (props: any) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    return h('Pressable', { ...props, style }, props.children);
  };
  const listeners = { remove() {} };
  return {
    Text: host('Text'), View: host('View'), Image: host('Image'), Pressable, ActivityIndicator: host('ActivityIndicator'),
    ScrollView: host('ScrollView'), Modal: (p: any) => (p.visible ? h('Modal', p, p.children) : null),
    StyleSheet: { absoluteFill: {}, create: (s: any) => s, flatten: (s: any) => (Array.isArray(s) ? Object.assign({}, ...s.flat(Infinity).filter(Boolean)) : s ?? {}) },
    Platform: mockPlatform, PixelRatio: { get: () => 3, getFontScale: () => 1, roundToNearestPixel: (n: number) => n }, useColorScheme: () => mockScheme,
    Dimensions: { get: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }), addEventListener: () => listeners },
    useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
    BackHandler: { addEventListener: () => listeners },
    AppState: { addEventListener: () => listeners },
  };
});
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: () => Promise.resolve(), hideAsync: mockHide }));
jest.mock('expo-router', () => ({ Stack: () => null }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: () => Promise.resolve() }));
jest.mock('expo-sqlite', () => ({ SQLiteProvider: (p: any) => p.children, useSQLiteContext: () => ({}) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-font', () => ({ useFonts: () => [false, null] }));
jest.mock('react-native-safe-area-context', () => {
  const { createElement: h } = require('react');
  return { SafeAreaProvider: (p: any) => h('SafeAreaProvider', null, p.children), useSafeAreaInsets: () => mockInsets };
});
jest.mock('@/components/BottomNav', () => ({ BottomNav: () => null }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (p: any) => h('Icon', p) };
});
jest.mock('@/db/migrate', () => ({ initDatabase: () => Promise.resolve() }));
jest.mock('@/dev/seed', () => ({ seedShowcase: () => Promise.resolve() }));
jest.mock('@/time/Timezone', () => ({ TimezoneProvider: (p: any) => p.children }));
jest.mock('../../assets/fonts/NotoSerifSC-Regular.otf', () => 1);
jest.mock('../../assets/images/splash-icon.png', () => 2);
jest.mock('../../assets/images/splash-icon-dark.png', () => 3);

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const { lightPalette, darkPalette } = require('@/theme/palette');

const textNodes = (r: any) => r.root.findAll((n: any) => n.type === 'Text');
const flat = (st: any): any => (Array.isArray(st) ? Object.assign({}, ...st.flat(Infinity).filter(Boolean)) : st ?? {});
const textOf = (n: any) => ([] as unknown[]).concat(n.props.children).filter((c) => typeof c === 'string').join('');
const LONG = '数据库打开失败：' + 'SQLITE_CANTOPEN '.repeat(40);

function renderPage(error: Error, retry: () => Promise<void>) {
  const { ErrorBoundary } = require('@/app/_layout');
  let r: any;
  act(() => {
    r = TR.create(createElement(ErrorBoundary, { error, retry }));
  });
  return r;
}

describe('qa11 出错页', () => {
  const prevWindow = (global as any).window;
  afterEach(() => {
    (global as any).window = prevWindow;
    mockScheme = 'light';
  });

  for (const scheme of ['light', 'dark'] as const) {
    it(`${scheme}：标题、按钮、技术信息都按主题令牌上色；底色 bg`, () => {
      mockScheme = scheme;
      const P = scheme === 'dark' ? darkPalette : lightPalette;
      const r = renderPage(new Error(LONG), async () => {});
      const root = r.root.findAll((n: any) => n.type === 'View')[0];
      expect(root.props.style.backgroundColor).toBe(P.bg);
      expect(root.props.style.paddingBottom).toBe(mockInsets.bottom + 16);
      expect(r.root.findAll((n: any) => n.type === 'SafeAreaProvider')).toHaveLength(1);
      const nodes = textNodes(r);
      const title = nodes.find((n: any) => textOf(n) === '回首遇到问题，没能打开');
      expect(title).toBeDefined();
      expect(title.props.style.color).toBe(P.text);
      const btn = r.root.findAll((n: any) => n.type === 'Pressable' && n.props.accessibilityRole === 'button');
      expect(btn).toHaveLength(1);
      const bs = flat(btn[0].props.style);
      expect(bs.backgroundColor).toBe(P.accent);
      expect(bs).toMatchObject({ minHeight: 44, paddingHorizontal: 18, borderRadius: 14 });
      expect(bs.height).toBeUndefined();
      const label = btn[0].findAll((n: any) => n.type === 'Text').find((n: any) => textOf(n) === '重新打开');
      expect(label).toBeDefined();
      expect(flat(label.props.style)).toMatchObject({ color: P.accentInk, fontSize: 15, fontWeight: '700' });
      const info = nodes.find((n: any) => textOf(n) === LONG);
      expect(info).toBeDefined();
      expect(info.props.numberOfLines).toBe(3);
      expect(info.props.style.color).toBe(P.text2);
      expect(info.props.style.fontSize).toBeLessThanOrEqual(13);
      act(() => r.unmount());
    });
  }

  it('「重新打开」调用 retry（expo-router ErrorBoundary 的 retry），每按一次调一次', () => {
    const retry = jest.fn(() => Promise.resolve());
    const r = renderPage(new Error('x'), retry);
    const btn = r.root.find((n: any) => n.type === 'Pressable' && n.props.accessibilityLabel === '重新打开');
    act(() => btn.props.onPress());
    act(() => btn.props.onPress());
    expect(retry).toHaveBeenCalledTimes(2);
    act(() => r.unmount());
  });

  it('RN 安全：window 不存在 / 没有 location 都能渲染，并收起启动图', () => {
    for (const w of [undefined, {}]) {
      (global as any).window = w;
      mockHide.mockClear();
      const r = renderPage(new Error('x'), async () => {});
      expect(textNodes(r).map(textOf)).toContain('回首遇到问题，没能打开');
      expect(mockHide).toHaveBeenCalledTimes(1);
      act(() => r.unmount());
    }
  });

  it('网页：出错页挂载时注入 outline 重置（只注入一次，内容与旧 global.css 一致）', () => {
    const prevDoc = (global as any).document;
    const els: any[] = [];
    const head = { appendChild: (e: any) => els.push(e) };
    (global as any).document = {
      head,
      createElement: (tag: string) => ({ tagName: tag, id: '', textContent: '' }),
      getElementById: (id: string) => els.find((e) => e.id === id) ?? null,
    };
    mockPlatform.OS = 'web';
    try {
      const r1 = renderPage(new Error('x'), async () => {});
      const r2 = renderPage(new Error('y'), async () => {});
      expect(els).toHaveLength(1);
      expect(els[0].tagName).toBe('style');
      const css = els[0].textContent.replace(/\s+/g, ' ');
      expect(css).toMatch(/input, textarea, button, \[role='button'\]/);
      expect(css).toMatch(/outline: none !important/);
      expect(css).toMatch(/box-shadow: none !important/);
      act(() => r1.unmount());
      act(() => r2.unmount());
    } finally {
      mockPlatform.OS = 'android';
      (global as any).document = prevDoc;
    }
  });

  it('安卓：出错页不碰 document（注入只在 web）', () => {
    const prevDoc = (global as any).document;
    const createElementSpy = jest.fn();
    (global as any).document = { head: { appendChild: jest.fn() }, createElement: createElementSpy, getElementById: () => null };
    try {
      const r = renderPage(new Error('x'), async () => {});
      expect(createElementSpy).not.toHaveBeenCalled();
      act(() => r.unmount());
    } finally {
      (global as any).document = prevDoc;
    }
  });

  it('源码：出错页组件本身不读 window / document / location；注入函数先判 Platform.OS === web 和 document 是否存在', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/_layout.tsx'), 'utf8');
    for (const name of ['function ErrorFallback', 'export function ErrorBoundary']) {
      const start = src.indexOf(name);
      expect(start).toBeGreaterThan(-1);
      const body = src.slice(start, src.indexOf('\n}\n', start));
      expect(body).not.toMatch(/\bwindow\b|\bdocument\b|location/);
    }
    const start = src.indexOf('function installWebOutlineReset');
    const body = src.slice(start, src.indexOf('\n}\n', start));
    expect(body.split('\n')[1]).toMatch(/Platform\.OS !== 'web' \|\| typeof document === 'undefined'/);
  });
});
