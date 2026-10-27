/* eslint-disable @typescript-eslint/no-require-imports */
import { builtinCategories, type Category } from '@guanyue/shared';
import { createElement, useState } from 'react';

const mockNav = { backs: 0 };
const mockGate = {
  works: 0,
  deleteResult: 'deleted' as 'deleted' | 'rejected',
  moveResult: 'moved' as 'moved' | 'rejected',
};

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
    TextInput: host('TextInput'),
    ScrollView: host('ScrollView'),
    KeyboardAvoidingView: host('KeyboardAvoidingView'),
    Pressable,
    Modal: (props: { visible?: boolean; children?: unknown }) => (props.visible ? h('Modal', props, props.children) : null),
    ActivityIndicator: host('ActivityIndicator'),
    Keyboard: { addListener: () => listeners },
    Platform: { OS: 'android', select: (options: { android?: unknown; default?: unknown }) => options.android ?? options.default },
    StyleSheet: { create: (styles: unknown) => styles, flatten: (style: unknown) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (value: number) => value },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: unknown) => h('Icon', props) };
});
jest.mock('expo-router', () => ({
  router: {
    back() {
      mockNav.backs += 1;
    },
    navigate() {},
    push() {},
  },
}));
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => ({}) }));
jest.mock('@/db/repository', () => ({
  countWorksByCategory: async () => new Map(mockGate.works > 0 ? [['show', mockGate.works]] : []),
  deleteEmptyCategory: async () => mockGate.deleteResult,
  moveWorksAndDeleteCategory: async () => mockGate.moveResult,
  insertCategory: async () => {},
  updateCategory: async () => {},
}));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { CategoryForm } = require('@/screens/CategoryForm');
const { CategoryStateProvider } = require('@/category/catalog');
const { ToastProvider } = require('@/components/ui');
const { ThemeProvider } = require('@/theme/Theme');
const { FontScaleProvider } = require('@/theme/scale');

const show: Category = { id: 'show', name: '演出', color: 'indigo', icon: 'ticket', builtin: false, hidden: false, createdAt: 10 };

type Tree = {
  root: { findAll: (pred: (node: { type?: string; props: { accessibilityLabel?: string; onPress?: () => void; children?: unknown } }) => boolean) => { type?: string; props: { accessibilityLabel?: string; onPress?: () => void; children?: unknown } }[] };
  unmount: () => void;
};

function texts(tree: Tree): string[] {
  return tree.root
    .findAll((node) => node.type === 'Text')
    .map((node) => ([] as unknown[]).concat(node.props.children).filter((child) => typeof child === 'string').join(''))
    .filter((text) => text.length > 0);
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function press(tree: Tree, label: string) {
  const node = tree.root.findAll((item) => item.props.accessibilityLabel === label && typeof item.props.onPress === 'function')[0];
  if (!node) throw new Error(`没有找到 ${label}`);
  act(() => {
    node.props.onPress?.();
  });
}

function Host({ initial, categoryId, ready = true }: { initial: readonly Category[]; categoryId: string; ready?: boolean }) {
  const [state, setState] = useState({ categories: initial, ready });
  (Host as unknown as { drop?: () => void; set?: typeof setState }).drop = () => setState({ categories: builtinCategories(), ready: true });
  (Host as unknown as { set?: typeof setState }).set = setState;
  return createElement(
    ThemeProvider,
    { forced: 'light' },
    createElement(
      FontScaleProvider,
      { forced: 1 },
      createElement(
        ToastProvider,
        null,
        createElement(CategoryStateProvider, { value: state }, createElement(CategoryForm, { mode: 'edit', categoryId })),
      ),
    ),
  );
}

describe('分类编辑页离开之后', () => {
  let tree: Tree | null = null;

  beforeEach(() => {
    mockNav.backs = 0;
    mockGate.works = 0;
    mockGate.deleteResult = 'deleted';
    mockGate.moveResult = 'moved';
  });

  afterEach(() => {
    act(() => {
      tree?.unmount();
    });
    tree = null;
  });

  it('删除成功后列表重读，不再提示没有这个分类，也不再返回一次', async () => {
    await act(async () => {
      tree = TR.create(createElement(Host, { initial: [...builtinCategories(), show], categoryId: 'show' }));
    });
    press(tree!, '删除这个分类');
    await settle();
    press(tree!, '删除');
    await settle();
    expect(texts(tree!)).toContain('已删除「演出」');
    expect(texts(tree!)).not.toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
    await act(async () => {
      (Host as unknown as { drop: () => void }).drop();
    });
    expect(texts(tree!)).toContain('已删除「演出」');
    expect(texts(tree!)).not.toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
  });

  it('挪走成功后列表重读，不再提示没有这个分类，也不再返回一次', async () => {
    mockGate.works = 2;
    await act(async () => {
      tree = TR.create(createElement(Host, { initial: [...builtinCategories(), show], categoryId: 'show' }));
    });
    press(tree!, '删除这个分类');
    await settle();
    press(tree!, '全部挪到…');
    await settle();
    press(tree!, '挪到漫画，0 部');
    await settle();
    press(tree!, '挪走并删除');
    await settle();
    expect(texts(tree!)).toContain('已挪到「漫画」');
    expect(texts(tree!)).not.toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
    await act(async () => {
      (Host as unknown as { drop: () => void }).drop();
    });
    expect(texts(tree!)).toContain('已挪到「漫画」');
    expect(texts(tree!)).not.toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
  });

  it('深链打开内置分类时按没有这个分类处理，并且只返回一次', async () => {
    await act(async () => {
      tree = TR.create(createElement(Host, { initial: builtinCategories(), categoryId: 'MANGA' }));
    });
    await settle();
    expect(texts(tree!)).toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
    await act(async () => {
      (Host as unknown as { set: (next: { categories: readonly Category[]; ready: boolean }) => void }).set({ categories: builtinCategories(), ready: true });
    });
    expect(mockNav.backs).toBe(1);
  });

  it('分类还没读出来时，不把内置分类当成没有', async () => {
    await act(async () => {
      tree = TR.create(createElement(Host, { initial: builtinCategories(), categoryId: 'MANGA', ready: false }));
    });
    await settle();
    expect(texts(tree!)).not.toContain('没有这个分类');
    expect(mockNav.backs).toBe(0);
    await act(async () => {
      (Host as unknown as { set: (next: { categories: readonly Category[]; ready: boolean }) => void }).set({ categories: builtinCategories(), ready: true });
    });
    expect(texts(tree!)).toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
  });

  it('不存在的分类在目录就绪后提示并返回一次', async () => {
    await act(async () => {
      tree = TR.create(createElement(Host, { initial: builtinCategories(), categoryId: 'gone', ready: false }));
    });
    await settle();
    expect(mockNav.backs).toBe(0);
    await act(async () => {
      (Host as unknown as { set: (next: { categories: readonly Category[]; ready: boolean }) => void }).set({ categories: builtinCategories(), ready: true });
    });
    expect(texts(tree!)).toContain('没有这个分类');
    expect(mockNav.backs).toBe(1);
  });
});
