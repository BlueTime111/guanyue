/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement } from 'react';

const pushed: string[] = [];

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
  const Pressable = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      measureInWindow(cb: (x: number, y: number, w: number, h: number) => void) {
        const style = flatten(props.style);
        cb(0, 80, Number(style.width ?? 48), Number(style.height ?? 48));
      },
    }));
    const style = typeof props.style === 'function' ? props.style({ pressed: false }) : props.style;
    const children = typeof props.children === 'function' ? props.children({ pressed: false }) : props.children;
    return h('Pressable', { ...props, style, ref }, children);
  });
  const listeners = { remove() {} };
  return {
    View: host('View'),
    Text: host('Text'),
    TextInput: host('TextInput'),
    FlatList: host('FlatList'),
    ScrollView: host('ScrollView'),
    Pressable,
    Modal: (props: any) => (props.visible ? h('Modal', props, props.children) : null),
    ActivityIndicator: host('ActivityIndicator'),
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }), addEventListener: () => listeners },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => listeners },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    BackHandler: { addEventListener: () => listeners },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => false,
      addEventListener: () => listeners,
    },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) }));
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: any) => h('Icon', props) };
});
jest.mock('@/components/rows', () => {
  const React = require('react');
  const h = React.createElement;
  return {
    EmptyMark: ({ title, body, action }: { title: string; body: string; action?: unknown }) =>
      h('View', null, h('Text', null, title), h('Text', null, body), action),
    ListWorkRow: () => null,
    SectionLabel: () => null,
    DateHeader: () => null,
    TimelineTicket: () => null,
  };
});
jest.mock('react-native-svg', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('expo-router', () => ({
  router: {
    push(path: string) {
      pushed.push(path);
    },
    replace() {},
  },
  useFocusEffect() {},
}));
jest.mock('expo-sqlite', () => {
  const db = {};
  return { useSQLiteContext: () => db };
});
jest.mock('@/db/repository', () => ({
  listWorkSummaries: async () => [],
  queryTimeline: async () => [],
  deleteEntry: async () => [],
  getMeta: async () => null,
  setMeta: async () => {},
  readImageCacheRevision: async () => 0,
}));
jest.mock('@/images/files', () => ({ removeImages: async () => {} }));
jest.mock('@/share/SharePreview', () => ({ SharePreview: () => null }));
jest.mock('@/time/Timezone', () => ({ usePhoneTime: () => ({ timeZone: 'Asia/Shanghai', now: 1_700_000_000_000 }) }));

const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function press(tree: any, label: string) {
  const node = tree.root.findAll((item: any) => item.props.accessibilityLabel === label && typeof item.props.onPress === 'function')[0];
  if (!node) throw new Error(`没有找到 ${label}`);
  act(() => {
    node.props.onPress();
  });
}

function pressBackup(tree: any) {
  const matches = tree.root.findAll((item: any) => item.type === 'Pressable' && typeof item.props.onPress === 'function' && item.findAll((child: any) => child.props.children === '数据与备份').length > 0);
  const row = matches[matches.length - 1];
  expect(row).toBeTruthy();
  act(() => {
    row.props.onPress();
  });
}

describe('路由目录里不能放测试', () => {
  it('src/app 下没有 *.test，否则开发版会把它当成页面并弹出黄色警告条', () => {
    const { readdirSync } = require('fs');
    const { join } = require('path');
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const next = join(dir, entry.name);
        if (entry.isDirectory()) walk(next);
        else if (/\.test\.[jt]sx?$/.test(entry.name)) found.push(next);
      }
    };
    walk(join(process.cwd(), 'src/app'));
    expect(found).toEqual([]);
  });
});

describe('A49 空库也能恢复备份', () => {
  beforeEach(() => {
    pushed.length = 0;
  });

  it('A49 空库首页能找到「更多」并进入数据与备份，同时没有「调整」', async () => {
    const { default: WorksScreen } = require('../app/index');
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(WorksScreen));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const more = tree.root.findAll((item: any) => item.props.accessibilityLabel === '更多')[0];
    expect(more).toBeTruthy();
    expect(more.props.style).toEqual(expect.objectContaining({ width: 48, height: 48 }));
    expect(tree.root.findAll((item: any) => String(item.props.accessibilityLabel ?? '').startsWith('调整')).length).toBe(0);

    press(tree, '更多');
    const backup = tree.root.findAll((item: any) => item.props.children === '数据与备份' || item.props.accessibilityLabel === '数据与备份');
    expect(backup.length).toBeGreaterThan(0);
    pressBackup(tree);
    expect(pushed).toEqual(['/settings']);
  });

  it('A49 时间线空状态能找到「更多」并进入数据与备份', async () => {
    const { default: TimelineScreen } = require('../app/timeline');
    let tree: any;
    await act(async () => {
      tree = TR.create(createElement(TimelineScreen));
    });
    await act(async () => {
      await Promise.resolve();
    });

    const emptyTitle = tree.root.findAll((item: any) => item.props.children === '还没有记录');
    expect(emptyTitle.length).toBeGreaterThan(0);
    const more = tree.root.findAll((item: any) => item.props.accessibilityLabel === '更多')[0];
    expect(more).toBeTruthy();
    expect(more.props.style).toEqual(expect.objectContaining({ width: 48, height: 48 }));

    press(tree, '更多');
    pressBackup(tree);
    expect(pushed).toEqual(['/settings']);
  });
});
