/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement, type ReactNode } from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';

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
  Pressable.displayName = 'Pressable';
  return {
    View: host('View'),
    Text: host('Text'),
    Image: host('Image'),
    Pressable,
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: { create: (styles: any) => styles, flatten: (style: any) => style ?? {}, hairlineWidth: 1 },
    PixelRatio: { get: () => 2, getFontScale: () => 1, roundToNearestPixel: (n: number) => n },
    AppState: { currentState: 'active', addEventListener: () => listeners },
    useColorScheme: () => 'light',
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
  };
});
jest.mock('react-native-svg', () => {
  const React = require('react');
  const h = React.createElement;
  const host = (name: string) => (props: any) => h(name, props, props.children);
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), G: host('G'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: any) => h('Icon', props) };
});
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));

const { DetailTicket, TimelineTicket } = require('@/components/rows');
const { ThemeProvider } = require('@/theme/Theme');
const { MORE_LINE_RESERVE } = require('@/list/foldYield');
const TR = require('react-test-renderer');
const { act } = TR;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const when = 1_759_600_000_000;
const longTitle = '夜航船一部用来检查圆角和缺口的超长标题还要再长一点';
const longNote = '今晚又翻到了那一话，芙莉莲还是什么都没说。'.repeat(4);

function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  if (style && typeof style === 'object') return style as Record<string, unknown>;
  return {};
}

function renderIn(node: ReactNode) {
  let tree: { root: any };
  act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: 'light' }, node));
  });
  return tree!;
}

type Host = {
  parent?: Host;
  props?: {
    onLayout?: (event: unknown) => void;
    accessible?: boolean;
    focusable?: boolean;
    accessibilityLabel?: string;
    importantForAccessibility?: string;
    style?: unknown;
  };
};

function layout(node: Host | null | undefined, width: number) {
  act(() => {
    node?.props?.onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } });
  });
}

function textLayout(node: { props: { onTextLayout?: (event: unknown) => void } }, lines: { text: string; width: number }[]) {
  act(() => {
    node.props.onTextLayout?.({ nativeEvent: { lines: lines.map((line) => ({ ...line, height: 26 })) } });
  });
}

function stringsOf(node: { children?: unknown[] } | string | null | undefined): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  return (node.children ?? []).flatMap((child) => stringsOf(child as { children?: unknown[] }));
}

/** forwardRef 的宿主和组件各算一层。栏宽写在 position:relative 的那层上。 */
function relativeColumn(node: { parent?: any; props?: { style?: unknown; onLayout?: (event: unknown) => void } } | null) {
  let current = node;
  while (current && flat(current.props?.style).position !== 'relative') current = current.parent;
  return current;
}

/** findAll(type==='Text') 命中宿主。forwardRef 外面一层才是带 marginRight 的 View 宿主。 */
function around(textHost: { parent?: any } | null | undefined) {
  return textHost?.parent?.parent;
}

/** 标题盒子负责量宽。读屏不该停在这一层。 */
function layoutHost(node: Host | null | undefined): Host | null | undefined {
  let current: Host | null | undefined = node;
  while (current && typeof current.props?.onLayout !== 'function') current = current.parent;
  return current;
}

function isScreenReaderStop(node: any): boolean {
  // forwardRef 组件和它渲染出的宿主带着同一份 props。只数宿主，避免把一层控件算成两下。
  if (typeof node?.type !== 'string') return false;
  if (node?.props?.accessible === false) return false;
  const importance = node?.props?.importantForAccessibility;
  if (importance === 'no' || importance === 'no-hide-descendants') return false;
  if (node?.props?.accessible === true) return true;
  if (typeof node?.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.length > 0) return true;
  return node?.type === 'Pressable' || node?.type === 'Text';
}

/** 会把标题读出来的无障碍节点。时间线上应当只有「打开作品」那一层。 */
function titleStops(root: { findAll: (predicate: (node: any) => boolean) => any[] }, title: string) {
  return root.findAll((node: any) => {
    if (!isScreenReaderStop(node)) return false;
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string' && label.includes(title)) return true;
    const text = stringsOf(node).join('').replace('\u00A0', '');
    return text.length > 0 && title.includes(text);
  });
}

/** 可见正文。折开之后后半段不一定仍以同一句开头，所以按原文的一段来认。 */
function noteParts(tree: { root: any }, source: string) {
  return tree.root.findAll((node: any) => {
    if (node.type !== 'Text') return false;
    const style = flat(node.props?.style);
    if (style.opacity === 0 || style.position === 'absolute') return false;
    const value = stringsOf(node).join('');
    return value.length > 0 && source.includes(value);
  });
}

describe('⋯ 只让开第一行', () => {
  it('详情长正文：第一行的盒子右缩 36，正文样式本身不缩进，后面仍是原文', () => {
    const tree = renderIn(createElement(DetailTicket, {
      recordedAt: when,
      updatedAt: when,
      note: longNote,
      now: when,
      timeZone: 'Asia/Shanghai',
      expanded: true,
      onToggle() {},
      onMore() {},
    }));
    const head = '今晚又翻到了那一话，芙莉莲';
    const first = noteParts(tree, longNote)[0];
    expect(flat(around(first)?.props?.style).marginRight).toBe(MORE_LINE_RESERVE);
    textLayout(first, [{ text: head, width: 260 }]);
    const parts = noteParts(tree, longNote);
    expect(stringsOf(parts[0]).join('')).toBe(head);
    expect(stringsOf(parts[1]).join('')).toBe(longNote.slice(head.length));
    expect(flat(parts[0].props.style).paddingRight).toBeUndefined();
    expect(flat(parts[0].props.style).marginRight).toBeUndefined();
    expect(flat(parts[1].props.style).marginRight).toBeUndefined();
    expect(flat(parts[1].props.style).paddingRight).toBeUndefined();
    expect(parts[0].props.accessible).toBe(false);
    expect(parts[1].props.accessible).toBe(false);
    const spoken = tree.root.findAll((node: any) => node.props?.accessibilityLabel === longNote)[0];
    expect(spoken).toBeTruthy();
    expect(spoken.type === 'Text').toBe(false);
    const more = tree.root.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('记录操作'))[0];
    const slop = more.props.hitSlop;
    const box = flat(more.props.style);
    expect(box.width + slop.left + slop.right).toBe(44);
    expect(box.height + slop.top + slop.bottom).toBe(44);
    expect(box.zIndex).toBeUndefined();
    expect(box).toMatchObject({ position: 'absolute', right: -8, top: 0, width: 28, height: 26 });
  });

  it('时间线长标题让开 36，短标题不拆成两段', () => {
    const longTree = renderIn(createElement(TimelineTicket, {
      title: longTitle,
      type: 'MANGA',
      recordedAt: when,
      note: '今晚看完了。',
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onOpen() {},
      onMore() {},
    }));
    const title = longTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).includes(longTitle))[0];
    const column = relativeColumn(title);
    expect(flat(around(title)?.props?.style).marginRight).toBe(MORE_LINE_RESERVE);
    const titleBox = layoutHost(title);
    expect(titleBox?.props?.accessible).toBe(false);
    expect(titleBox?.props?.focusable).toBe(false);
    expect(titleBox?.props?.accessibilityLabel).toBeUndefined();
    layout(titleBox, 300);
    textLayout(title, [{ text: longTitle.slice(0, 12), width: 240 }]);
    const headText = longTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('') === longTitle.slice(0, 12))[0];
    const tailText = longTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('').includes(longTitle.slice(12)))[0];
    expect(headText).toBeTruthy();
    expect(stringsOf(tailText).join('')).toContain(longTitle.slice(12));
    const lines = [headText, tailText];
    expect(flat(lines[0].props.style).paddingRight).toBeUndefined();
    expect(flat(lines[1].props.style).marginRight).toBeUndefined();
    expect(flat(around(headText)?.props?.style).width).toBe(300 - MORE_LINE_RESERVE);
    expect(flat(lines[1].props.style).width).toBe(300);
    const more = longTree.root.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('记录操作'))[0];
    expect(flat(more.props.style).zIndex).toBeUndefined();
    expect(relativeColumn(more)).toBe(column);

    const shortTree = renderIn(createElement(TimelineTicket, {
      title: '1917',
      type: 'MOVIE',
      recordedAt: when,
      note: '一镜到底',
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onOpen() {},
      onMore() {},
    }));
    const short = shortTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).includes('1917'))[0];
    textLayout(short, [{ text: '1917', width: 42 }]);
    expect(stringsOf(short).join('')).toBe('1917\u00A0');
    expect(stringsOf(short).join('')).not.toContain('\n');
    expect(shortTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('') === '1917'.slice(2)).length).toBe(0);

    const mixed = 'Re:Zero，从零开始——Starting Life in Another World';
    const mixedTree = renderIn(createElement(TimelineTicket, {
      title: mixed,
      type: 'SERIES',
      recordedAt: when,
      note: '第一集。',
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onOpen() {},
      onMore() {},
    }));
    const mixedTitle = mixedTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('').includes(mixed))[0];
    const cut = 'Re:Zero，从零开始——Start';
    textLayout(mixedTitle, [{ text: cut, width: 240 }]);
    const mixedHead = mixedTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('') === cut)[0];
    const mixedTail = mixedTree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('').includes(mixed.slice(cut.length)))[0];
    expect(stringsOf(mixedHead).join('') + stringsOf(mixedTail).join('').replace('\u00A0', '')).toBe(mixed);
    expect(mixedHead.props.accessible).toBe(false);
    expect(mixedTail.props.accessible).toBe(false);
    expect(mixedHead.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(mixedTail.props.importantForAccessibility).toBe('no-hide-descendants');
    const stops = titleStops(mixedTree.root, mixed);
    expect(stops).toHaveLength(1);
    expect(stops[0].type).toBe('Pressable');
    expect(stops[0].props.accessibilityLabel).toBe(`打开作品 ${mixed}`);
    expect(flat(stops[0].props.style).zIndex).toBeUndefined();
  });

  it('时间线标题只停一次，详情正文没有叠成两层', () => {
    const title = 'Re:Zero，从零开始——Starting Life in Another World';
    const tree = renderIn(createElement(TimelineTicket, {
      title,
      type: 'SERIES',
      recordedAt: when,
      note: '第一集。',
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onOpen() {},
      onMore() {},
    }));
    const stops = titleStops(tree.root, title);
    expect(stops).toHaveLength(1);
    expect(stops[0].props.accessibilityRole).toBe('link');
    expect(stops[0].props.accessibilityLabel).toBe(`打开作品 ${title}`);
    const box = layoutHost(tree.root.findAll((node: any) => node.type === 'Text' && stringsOf(node).join('').includes(title))[0]);
    expect(box?.props?.accessible).toBe(false);
    expect(box?.props?.focusable).toBe(false);
    expect(box?.props?.accessibilityLabel).toBeUndefined();
    expect(box?.props?.importantForAccessibility).toBe('no-hide-descendants');
    expect(flat(box?.props?.style).zIndex).toBeUndefined();

    const detail = renderIn(createElement(DetailTicket, {
      recordedAt: when,
      updatedAt: when,
      note: longNote,
      now: when,
      timeZone: 'Asia/Shanghai',
      expanded: false,
      onToggle() {},
      onMore() {},
    }));
    const noteStops = detail.root.findAll((node: any) => isScreenReaderStop(node) && node.props?.accessibilityLabel === longNote);
    expect(noteStops).toHaveLength(1);
    expect(detail.root.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('打开作品')).length).toBe(0);
  });

  it('可见正文自己超宽时也会让开；分享图不走这条', () => {
    const tree = renderIn(createElement(DetailTicket, {
      recordedAt: when,
      updatedAt: when,
      note: longNote,
      now: when,
      timeZone: 'Asia/Shanghai',
      expanded: true,
      onToggle() {},
      onMore() {},
    }));
    const first = noteParts(tree, longNote)[0];
    const folder = (() => {
      let current = first;
      while (current && typeof current.props?.onLayout !== 'function') current = current.parent;
      return current;
    })();
    layout(folder, 320);
    textLayout(first, [{ text: longNote.slice(0, 20), width: 290 }]);
    const parts = noteParts(tree, longNote);
    expect(stringsOf(parts[0]).join('') + stringsOf(parts[1]).join('')).toBe(longNote);
    const measured = tree.root.findAll((node: any) => node.type === 'Text' && flat(node.props?.style).position === 'absolute' && stringsOf(node).join('') === longNote);
    expect(measured.length).toBeGreaterThan(0);
    expect(stringsOf(measured[0]).join('')).not.toContain('\n');
    const share = readFileSync(join(__dirname, '../share/ShareTicket.tsx'), 'utf8');
    expect(share).not.toContain('MORE_LINE_RESERVE');
    expect(share).not.toContain('useLeadingHead');
    const card = tree.root.findByProps({ testID: 'ticket-card' });
    const hits: unknown[] = [];
    const walk = (node: any) => {
      for (const child of node?.children ?? []) {
        if (!child || typeof child === 'string') continue;
        if (child.props?.testID !== 'ticket-card' && flat(child.props?.style).zIndex != null) hits.push(child.props.testID ?? child.type);
        walk(child);
      }
    };
    walk(card);
    expect(hits).toEqual([]);
  });
});
