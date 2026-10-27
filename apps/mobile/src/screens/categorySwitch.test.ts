/* eslint-disable @typescript-eslint/no-require-imports */
import { builtinCategories, type Category } from '@guanyue/shared';
import { createElement, useState } from 'react';

const mockGate = { result: true as boolean | 'throw' };
const mockDb = {};

jest.mock('react-native', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => {
    const C = React.forwardRef((props: { children?: unknown }, ref: unknown) => h(name, { ...props, ref }, props.children));
    C.displayName = name;
    return C;
  };
  const Pressable = React.forwardRef((props: any, ref: any) => {
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    ScrollView: host('ScrollView'),
    Pressable,
    Platform: { OS: 'android', select: (options: { android?: unknown; default?: unknown }) => options.android ?? options.default },
    StyleSheet: { create: (styles: unknown) => styles, flatten: (style: unknown) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (value: number) => value },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: unknown) => h('Icon', props) };
});
jest.mock('expo-router', () => ({ router: { back() {}, push() {} } }));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/db/repository', () => ({
  countWorksByCategory: async () => new Map(),
  setCategoryHidden: async () => {
    if (mockGate.result === 'throw') throw new Error('nope');
    return mockGate.result;
  },
}));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { CategoryManager } = require('@/screens/CategoryManager');
const { CategoryStateProvider } = require('@/category/catalog');
const { ToastProvider } = require('@/components/ui');
const { ThemeProvider } = require('@/theme/Theme');
const { FontScaleProvider } = require('@/theme/scale');
const { resetWorksSession } = require('@/list/session');

type Node = { props: { accessibilityLabel?: string; accessibilityState?: { checked?: boolean }; onPress?: () => void; children?: unknown } };
type Tree = { root: { findAll: (pred: (node: Node) => boolean) => Node[] }; unmount: () => void };

function texts(tree: Tree): string[] {
  return tree.root
    .findAll((node) => (node as { type?: string }).type === 'Text')
    .map((node) => ([] as unknown[]).concat(node.props.children).filter((child) => typeof child === 'string').join(''));
}

function mangaSwitch(tree: Tree): Node {
  const node = tree.root.findAll((item) => item.props.accessibilityLabel === '在筛选和类型里显示 漫画' && typeof item.props.onPress === 'function')[0];
  if (!node) throw new Error('没有找到漫画开关');
  return node;
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function Host() {
  const [categories, setCategories] = useState<readonly Category[]>(builtinCategories());
  (Host as unknown as { set?: typeof setCategories }).set = setCategories;
  return createElement(
    ThemeProvider,
    { forced: 'light' },
    createElement(
      FontScaleProvider,
      { forced: 1 },
      createElement(ToastProvider, null, createElement(CategoryStateProvider, { value: { categories, ready: true } }, createElement(CategoryManager))),
    ),
  );
}

describe('分类显示开关', () => {
  let tree: Tree | null = null;

  beforeEach(() => {
    mockGate.result = true;
    resetWorksSession();
  });

  afterEach(() => {
    act(() => {
      tree?.unmount();
    });
    tree = null;
  });

  it('成功后先停在新位置，等分类数据刷新再清掉临时状态', async () => {
    await act(async () => {
      tree = TR.create(createElement(Host));
    });
    await settle();
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(true);
    act(() => {
      mangaSwitch(tree!).props.onPress?.();
    });
    await settle();
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(false);
    await act(async () => {
      (Host as unknown as { set: (next: readonly Category[]) => void }).set(builtinCategories().map((category) => (category.id === 'MANGA' ? { ...category, hidden: true } : category)));
    });
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(false);
    await act(async () => {
      (Host as unknown as { set: (next: readonly Category[]) => void }).set(builtinCategories());
    });
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(true);
  });

  it('并发下变成最后一个时弹回，并提示至少留一个分类', async () => {
    mockGate.result = false;
    await act(async () => {
      tree = TR.create(createElement(Host));
    });
    await settle();
    act(() => {
      mangaSwitch(tree!).props.onPress?.();
    });
    await settle();
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(true);
    expect(texts(tree!)).toContain('至少留一个分类');
  });

  it('写入抛错时弹回，并提示没改成', async () => {
    mockGate.result = 'throw';
    await act(async () => {
      tree = TR.create(createElement(Host));
    });
    await settle();
    act(() => {
      mangaSwitch(tree!).props.onPress?.();
    });
    await settle();
    expect(mangaSwitch(tree!).props.accessibilityState?.checked).toBe(true);
    expect(texts(tree!)).toContain('没改成，请再试一次');
  });
});
