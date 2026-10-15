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

function layout(node: { props?: { onLayout?: (event: unknown) => void } } | null | undefined, width: number) {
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

describe('⋯ 只让开第一行', () => {
  it('详情长正文：第一行按窄宽断开，可见正文本身不缩进，后面仍是原文', () => {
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
    const note = tree.root.findByProps({ accessibilityLabel: longNote });
    layout(note.parent, 300);
    const probe = tree.root.findByProps({ testID: 'more-line-probe' });
    expect(flat(probe.parent.props.style).width).toBe(300 - MORE_LINE_RESERVE);
    const head = '今晚又翻到了那一话，芙莉莲';
    textLayout(probe, [{ text: head, width: 260 }]);
    const shown = stringsOf(note).join('');
    expect(shown.startsWith(`${head}\n`)).toBe(true);
    expect(shown.slice(head.length + 1)).toBe(longNote.slice(head.length));
    expect(flat(note.props.style).paddingRight).toBeUndefined();
    expect(flat(note.props.style).marginRight).toBeUndefined();
    expect(flat(note.props.style).width).toBeUndefined();
    const more = tree.root.findAll((node: any) => typeof node.props?.accessibilityLabel === 'string' && node.props.accessibilityLabel.startsWith('记录操作'))[0];
    const slop = more.props.hitSlop;
    const box = flat(more.props.style);
    expect(box.width + slop.left + slop.right).toBe(44);
    expect(box.height + slop.top + slop.bottom).toBe(44);
    expect(box.zIndex).toBeUndefined();
    expect(box).toMatchObject({ position: 'absolute', right: -8, top: 0, width: 28, height: 26 });
  });

  it('时间线长标题让开 36，短标题不插换行', () => {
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
    layout(column!, 280);
    const probe = longTree.root.findByProps({ testID: 'more-line-probe' });
    expect(flat(probe.parent.props.style).width).toBe(280 - MORE_LINE_RESERVE);
    textLayout(probe, [{ text: longTitle.slice(0, 12), width: 240 }]);
    const shown = stringsOf(title)[0];
    expect(shown).toBe(`${longTitle.slice(0, 12)}\n${longTitle.slice(12)}`);
    expect(flat(title.props.style).paddingRight).toBeUndefined();
    expect(flat(title.props.style).width).toBeUndefined();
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
    layout(relativeColumn(short)!, 280);
    const shortProbe = shortTree.root.findByProps({ testID: 'more-line-probe' });
    textLayout(shortProbe, [{ text: '1917', width: 42 }]);
    textLayout(short, [{ text: '1917', width: 56 }]);
    expect(stringsOf(short)[0]).toBe('1917');
    expect(stringsOf(short).join('')).not.toContain('\n');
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
    const note = tree.root.findByProps({ accessibilityLabel: longNote });
    layout(note.parent, 300);
    textLayout(note, [{ text: longNote.slice(0, 20), width: 290 }]);
    const shown = stringsOf(note).join('');
    expect(shown.includes('\n')).toBe(true);
    expect(shown.replace('\n', '')).toBe(longNote);
    const share = readFileSync(join(__dirname, '../share/ShareTicket.tsx'), 'utf8');
    expect(share).not.toContain('MORE_LINE_RESERVE');
    expect(share).not.toContain('useReservedFirstLine');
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
