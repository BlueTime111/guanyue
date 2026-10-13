/* eslint-disable @typescript-eslint/no-require-imports */
import { createElement, type ReactNode } from 'react';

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
  return { __esModule: true, default: host('Svg'), Svg: host('Svg'), Circle: host('Circle'), Path: host('Path') };
});
jest.mock('@/components/Icon', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: any) => h('Icon', props) };
});
jest.mock('@/images/files', () => ({ imageDisplayUri: (path: string) => path }));
jest.mock('@/theme/font', () => ({ useSerif: () => 'serif' }));

const { DetailTicket, EmptyMark, ListWorkRow, TimelineTicket } = require('@/components/rows');
const { ShareTicket } = require('@/share/ShareTicket');
const { ThemeProvider } = require('@/theme/Theme');
const { darkPalette, lightPalette } = require('@/theme/palette');
const { straightSegmentCrosses } = require('@/components/notch');
const { SHARE_CANVAS_WIDTH_PX } = require('@/image');
const { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, shareTicketOutline } = require('@/share/outline');
const { LIST_STUB_WIDTH, LIST_TEAR_RADIUS, MINI_TEAR_RADIUS, TEAR_RADIUS, recordStubWidth } = require('@guanyue/shared');
const { EMPTY_TICKET, emptyTicketPerforation, ticketOutline } = require('@/components/ticketOutline');
const { PERFORATION_CENTER_SPACING, PERFORATION_DIAMETER } = require('@guanyue/shared');
const TR = require('react-test-renderer');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  if (style && typeof style === 'object') return style as Record<string, unknown>;
  return {};
}

function renderIn(scheme: 'light' | 'dark', node: ReactNode) {
  let tree: { root: any };
  TR.act(() => {
    tree = TR.create(createElement(ThemeProvider, { forced: scheme }, node));
  });
  return tree!;
}

function expectClosedTicket(
  root: any,
  palette: { card: string; cardLine: string; perf: string },
  spec: { width: number; height: number; stub: number; radius: number; corner: number },
) {
  const card = root.findByProps({ testID: 'ticket-card' });
  const style = flat(card.props.style);
  expect(style.backgroundColor).toBeUndefined();
  expect(style.borderWidth).toBeUndefined();
  expect(style.borderColor).toBeUndefined();
  expect(style.overflow).toBe('hidden');
  expect(root.findAll((node: any) => node.props?.testID === 'ticket-notch')).toHaveLength(0);
  TR.act(() => {
    card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: spec.width, height: spec.height } } });
  });
  const outline = card.findByProps({ testID: 'ticket-outline' });
  expect(outline.props.fill).toBe(palette.card);
  expect(outline.props.stroke).toBe(palette.cardLine);
  expect(outline.props.strokeWidth).toBe(1);
  expect(outline.props.d).toBe(ticketOutline(spec.width, spec.height, spec.stub, spec.radius, spec.corner));
  expect(straightSegmentCrosses(outline.props.d, 0, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
  expect(straightSegmentCrosses(outline.props.d, spec.height, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
  const dots = card.findAll((node: any) => node.type === 'Circle');
  expect(dots.length).toBeGreaterThan(0);
  for (const dot of dots) expect(dot.props.fill).toBe(palette.perf);
}

function expectShareNotch(root: any, palette: { bg: string; cardLine: string; shareMat: string; shareEdge: string }) {
  const canvas = root.findByProps({ testID: 'share-canvas' });
  const canvasStyle = flat(canvas.props.style);
  expect(canvasStyle.borderWidth).toBeUndefined();
  expect(canvasStyle.boxShadow).toBeUndefined();
  expect(canvasStyle.backgroundColor).toBe(palette.shareMat);
  const stub = root.findByProps({ testID: 'share-stub' });
  const tearY = flat(stub.props.style).top as number;
  const height = canvasStyle.height as number;
  expect(tearY).toBe(height - 252);
  const outline = root.findByProps({ testID: 'share-outline' });
  const notch = SHARE_NOTCH_RADIUS;
  expect(outline.props.d).toBe(shareTicketOutline(height, tearY));
  expect(outline.props.fill).toBe(palette.bg);
  expect(outline.props.stroke).toBe(palette.shareEdge);
  expect(outline.props.strokeWidth).toBe(2);
  expect(outline.props.d).toContain(`A ${notch} ${notch} 0 0 0 ${SHARE_OUTER_PX} ${tearY - notch}`);
  expect(outline.props.d).toContain(`A ${notch} ${notch} 0 0 0 ${SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX} ${tearY + notch}`);
  expect(straightSegmentCrosses(outline.props.d, tearY, SHARE_OUTER_PX, SHARE_OUTER_PX + notch)).toBe(false);
  expect(straightSegmentCrosses(outline.props.d, tearY, SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX - notch, SHARE_CANVAS_WIDTH_PX - SHARE_OUTER_PX)).toBe(false);
  const solid = root.findAll((node: any) => node.type === 'Path' && node.props.fill === palette.cardLine);
  expect(solid).toHaveLength(0);
  const edgeDiscs = root.findAll((node: any) => node.type === 'Circle' && (node.props.cx === 0 || node.props.cx === SHARE_CANVAS_WIDTH_PX));
  expect(edgeDiscs).toHaveLength(0);
}

const when = 1_759_600_000_000;

describe('票根缺口', () => {
  it.each(['light', 'dark'] as const)('TKT-01 %s 列表、记录、迷你、详情、空状态和分享图的描边都不穿过缺口', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
    const recordSpec = { width: 358, height: 120, stub: recordStubWidth(1), radius: TEAR_RADIUS, corner: 12 };
    const miniSpec = { width: 358, height: 48, stub: recordStubWidth(1), radius: MINI_TEAR_RADIUS, corner: 10 };
    const timeline = renderIn(
      scheme,
      createElement(TimelineTicket, {
        title: '无职转生',
        type: 'MANGA',
        recordedAt: when,
        note: '快来',
        timeZone: 'Asia/Shanghai',
        expanded: false,
        onToggle() {},
        onOpen() {},
      }),
    );
    const mini = renderIn(
      scheme,
      createElement(TimelineTicket, {
        title: '无职转生',
        type: 'MANGA',
        recordedAt: when,
        note: '',
        timeZone: 'Asia/Shanghai',
        expanded: false,
        onToggle() {},
        onOpen() {},
      }),
    );
    const detail = renderIn(
      scheme,
      createElement(DetailTicket, {
        recordedAt: when,
        updatedAt: when,
        note: '快来',
        now: when,
        timeZone: 'Asia/Shanghai',
        expanded: false,
        onToggle() {},
        onMore() {},
      }),
    );
    const detailMini = renderIn(
      scheme,
      createElement(DetailTicket, {
        recordedAt: when,
        updatedAt: when,
        note: '',
        now: when,
        timeZone: 'Asia/Shanghai',
        expanded: false,
        onToggle() {},
        onMore() {},
      }),
    );
    const list = renderIn(
      scheme,
      createElement(ListWorkRow, {
        work: { id: 'w1', title: '无职转生', type: 'MANGA', createdAt: when, entryCount: 0, latestRecordedAt: null, latestNote: null },
        sortAdded: false,
        now: when,
        timeZone: 'Asia/Shanghai',
        onPress() {},
      }),
    );
    const empty = renderIn(scheme, createElement(EmptyMark, { ticket: true, title: '添加你的第一部作品', body: '漫画、电影、剧集都可以。' }));
    const share = renderIn(
      scheme,
      createElement(ShareTicket, {
        palette,
        title: '无职转生',
        type: 'MANGA',
        clock: '15:34',
        date: '10月7日',
        note: '快来',
        layout: { lines: ['快来'], fullInApp: false },
        images: ['images/e1/photo.jpg'],
      }),
    );
    expectClosedTicket(timeline.root, palette, recordSpec);
    expectClosedTicket(mini.root, palette, miniSpec);
    expectClosedTicket(detail.root, palette, { ...recordSpec, width: 342 });
    expectClosedTicket(detailMini.root, palette, { ...miniSpec, width: 342 });
    expectClosedTicket(list.root, palette, { width: 358, height: 76, stub: LIST_STUB_WIDTH, radius: LIST_TEAR_RADIUS, corner: 10 });
    const sketch = empty.root.findByProps({ testID: 'empty-ticket-outline' });
    expect(sketch.props.fill).toBe('none');
    expect(sketch.props.stroke).toBe(palette.stamp);
    expect(sketch.props.strokeWidth).toBe(EMPTY_TICKET.stroke);
    expect(sketch.props.d).toBe(ticketOutline(EMPTY_TICKET.width, EMPTY_TICKET.height, EMPTY_TICKET.stub, EMPTY_TICKET.radius, EMPTY_TICKET.corner));
    expect(straightSegmentCrosses(sketch.props.d, 0, EMPTY_TICKET.stub - EMPTY_TICKET.radius, EMPTY_TICKET.stub + EMPTY_TICKET.radius)).toBe(false);
    expect(straightSegmentCrosses(sketch.props.d, EMPTY_TICKET.height, EMPTY_TICKET.stub - EMPTY_TICKET.radius, EMPTY_TICKET.stub + EMPTY_TICKET.radius)).toBe(false);
    const sketchDots = empty.root.findAll((node: any) => node.type === 'Circle');
    const perforation = emptyTicketPerforation(PERFORATION_CENTER_SPACING);
    expect(sketchDots).toHaveLength(4);
    expect(sketchDots.map((dot: any) => ({ x: dot.props.cx, y: dot.props.cy }))).toEqual(perforation);
    for (const dot of sketchDots) {
      expect(dot.props.cx).toBe(EMPTY_TICKET.stub);
      expect(dot.props.r).toBe(PERFORATION_DIAMETER / 2);
      expect(dot.props.fill).toBe(palette.stamp);
    }
    for (const dot of perforation) {
      expect(dot.y).toBeGreaterThan(EMPTY_TICKET.radius);
      expect(dot.y).toBeLessThan(EMPTY_TICKET.height - EMPTY_TICKET.radius);
    }
    expect(empty.root.findAll((node: any) => node.type === 'Icon')).toHaveLength(0);
    expectShareNotch(share.root, palette);
  });
});
