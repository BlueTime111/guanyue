/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement } from 'react';

const nav = { pathname: '/' };

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: any, ref: any) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const flatten = (style: any): Record<string, unknown> => {
    if (!style) return {};
    if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
    return style;
  };
  const Pressable = React.forwardRef((props: any, ref: any) => h('Pressable', { ...props, ref }, props.children));
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    Pressable,
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten, hairlineWidth: 1 },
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
jest.mock('expo-router', () => ({
  usePathname: () => nav.pathname,
  router: { replace() {} },
}));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const { ThemeProvider } = require('@/theme/Theme');
const { paletteFor } = require('@/theme/palette');

function flatten(style: any): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return style;
}

function render(pathname: string, scheme: 'light' | 'dark') {
  nav.pathname = pathname;
  const { BottomNav } = require('./BottomNav');
  let tree: any;
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: scheme }, createElement(BottomNav)));
  });
  return tree;
}

describe('底部导航去掉选中胶囊', () => {
  for (const scheme of ['light', 'dark'] as const) {
    for (const pathname of ['/', '/timeline'] as const) {
      const selectedLabel = pathname === '/' ? '作品' : '时间线';
      const idleLabel = pathname === '/' ? '时间线' : '作品';

      it(`${scheme} ${pathname} 没有 accentSoft 底，选中文字是 accent 700`, () => {
        const palette = paletteFor(scheme);
        const tree = render(pathname, scheme);
        const backgrounds = tree.root.findAll((node: any) => flatten(node.props.style).backgroundColor === palette.accentSoft);
        expect(backgrounds).toHaveLength(0);

        const selected = tree.root.findAll((node: any) => node.type === 'Text' && node.props.children === selectedLabel)[0];
        expect(flatten(selected.props.style)).toEqual(expect.objectContaining({ color: palette.accent, fontWeight: '700' }));

        const idle = tree.root.findAll((node: any) => node.type === 'Text' && node.props.children === idleLabel)[0];
        expect(flatten(idle.props.style)).toEqual(expect.objectContaining({ color: palette.tabIdle, fontWeight: '500' }));

        const tabs = tree.root.findAll((node: any) => node.type === 'Pressable');
        expect(tabs).toHaveLength(2);
        for (const tab of tabs) {
          expect(tab.props.accessibilityRole).toBe('tab');
          expect(tab.props.android_ripple).toBeUndefined();
          expect(typeof tab.props.style).toBe('function');
          const resting = flatten(tab.props.style({ pressed: false }));
          const pressed = flatten(tab.props.style({ pressed: true }));
          expect(resting.opacity).toBe(1);
          expect(pressed.opacity).toBe(0.6);
          expect(resting.backgroundColor).toBeUndefined();
          expect(pressed.backgroundColor).toBeUndefined();
        }
        const selectedTab = tabs.find((node: any) => node.props.accessibilityLabel === selectedLabel);
        expect(selectedTab.props.accessibilityState).toEqual({ selected: true });
        const icon = selectedTab.findAll((node: any) => node.type === 'Icon')[0];
        expect(icon.props.color).toBe(palette.accent);
      });
    }
  }
});
