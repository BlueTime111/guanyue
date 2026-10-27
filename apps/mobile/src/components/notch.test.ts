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

const { DetailTicket, EmptyMark, ListWorkRow, TimelineTicket } = require('@/components/rows');
const { ShareTicket } = require('@/share/ShareTicket');
const { ThemeProvider } = require('@/theme/Theme');
const { darkPalette, lightPalette } = require('@/theme/palette');
const { straightSegmentCrosses } = require('@/components/notch');
const { SHARE_CANVAS_WIDTH_PX } = require('@/image');
const { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, shareTicketOutline } = require('@/share/outline');
const { LIST_STUB_WIDTH, LIST_TEAR_RADIUS, MINI_TEAR_RADIUS, TEAR_RADIUS, recordStubWidth } = require('@guanyue/shared');
const { bottomShadowNotch, ticketOutline } = require('@/components/ticketOutline');
const { ticketElevation } = require('@/theme/elevation');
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

/** 卡片在量完之前是 overflow:hidden。子节点再带 zIndex，这台安卓会把那个子节点丢掉。 */
function expectNoZIndexInside(card: any) {
  const hits: { type: unknown; testID: unknown; zIndex: unknown }[] = [];
  const cardId = card.props?.testID;
  const walk = (node: any) => {
    for (const child of node?.children ?? []) {
      if (!child || typeof child === 'string') continue;
      const style = flat(child.props?.style);
      if (child.props?.testID !== cardId && style.zIndex != null) {
        hits.push({
          type: typeof child.type === 'string' ? child.type : child.type?.name ?? child.type?.displayName,
          testID: child.props?.testID,
          zIndex: style.zIndex,
        });
      }
      walk(child);
    }
  };
  walk(card);
  expect(hits).toEqual([]);
}

function expectClosedTicket(
  root: any,
  palette: { bg: string; card: string; cardLine: string; perf: string; ticketShadow: string },
  spec: { width: number; height: number; stub: number; radius: number; corner: number },
) {
  const card = root.findByProps({ testID: 'ticket-card' });
  const before = flat(card.props.style);
  expect(before.backgroundColor).toBe(palette.card);
  expect(before.borderWidth).toBe(1);
  expect(before.borderColor).toBe(palette.cardLine);
  expect(before.overflow).toBe('hidden');
  expect(before.elevation).toBeUndefined();
  expect(before.boxShadow).toBeUndefined();
  expect(flat(card.findByProps({ testID: 'ticket-body' }).props.style).padding).toBe(0);
  expect(root.findAll((node: any) => node.props?.testID === 'ticket-notch')).toHaveLength(0);
  TR.act(() => {
    card.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: spec.width, height: spec.height } } });
  });
  const after = flat(card.props.style);
  expect(after.backgroundColor).toBeUndefined();
  expect(after.borderWidth).toBeUndefined();
  expect(after.elevation).toBeUndefined();
  expect(after.boxShadow).toBeUndefined();
  expect(flat(card.findByProps({ testID: 'ticket-body' }).props.style).padding).toBe(1);
  const decor = card.parent.findByProps({ testID: 'ticket-decor' });
  const decorStyle = flat(decor.props.style);
  expect(decor.props.pointerEvents).toBe('none');
  expect(decorStyle.position).toBe('absolute');
  expect(after.position).toBe('relative');
  expectNoZIndexInside(card);
  const siblings = card.parent.children.filter((child: { props?: { testID?: string } }) => child?.props?.testID);
  expect(siblings.findIndex((child: { props?: { testID?: string } }) => child.props?.testID === 'ticket-decor')).toBeLessThan(
    siblings.findIndex((child: { props?: { testID?: string } }) => child.props?.testID === 'ticket-card'),
  );
  expect(siblings[siblings.length - 1].props.testID).toBe('ticket-card');
  expect(card.findAll((node: any) => node.props?.testID === 'ticket-outline')).toHaveLength(0);
  const outline = decor.findByProps({ testID: 'ticket-outline' });
  expect(outline.props.fill).toBe(palette.card);
  expect(outline.props.stroke).toBe(palette.cardLine);
  expect(outline.props.strokeWidth).toBe(1);
  expect(outline.props.d).toBe(ticketOutline(spec.width, spec.height, spec.stub, spec.radius, spec.corner));
  expect(straightSegmentCrosses(outline.props.d, 0, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
  expect(straightSegmentCrosses(outline.props.d, spec.height, spec.stub - spec.radius, spec.stub + spec.radius)).toBe(false);
  const dy = ticketElevation(palette === darkPalette ? 'dark' : 'light');
  const shadow = card.parent.findByProps({ testID: 'ticket-shadow' });
  expect(shadow.props.d).toBe(outline.props.d);
  expect(shadow.props.fill).toBe(palette.ticketShadow);
  expect(shadow.props.transform).toBe(`translate(0 ${dy})`);
  const cover = card.parent.findByProps({ testID: 'ticket-shadow-notch' });
  expect(cover.props.d).toBe(bottomShadowNotch(spec.stub, spec.height, spec.radius + dy));
  expect(cover.props.fill).toBe(palette.bg);
  expect(cover.props.transform).toBeUndefined();
  expect(decorStyle.width).toBe(spec.width);
  expect(decorStyle.height).toBe(spec.height + dy);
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
        work: { id: 'w1', title: '无职转生', type: 'MANGA', createdAt: when, entryCount: 0, latestRecordedAt: null, latestNote: null, latestCoverPath: null, latestCoverRevision: null, imageCacheRevision: 0 },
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
    const listTitle = list.root.findAll((node: any) => node.type === 'Text' && node.children?.includes('无职转生'));
    expect(listTitle.length).toBeGreaterThan(0);
    expect(listTitle.every((node: any) => {
      let host = node.parent;
      while (host) {
        if (host.props?.testID === 'ticket-card') return true;
        host = host.parent;
      }
      return false;
    })).toBe(true);
    const frame = empty.root.findByProps({ testID: 'empty-ticket-sketch' });
    expect(frame.props.width).toBe(168);
    expect(frame.props.height).toBe(120);
    const rotate = empty.root.findByProps({ testID: 'empty-ticket-rotate' });
    expect(rotate.props.transform).toBe('rotate(-6 84 56)');
    const inkOf = (node: any) => ({
      fill: node.props.fill,
      stroke: node.props.stroke,
      strokeWidth: node.props.strokeWidth,
      strokeLinecap: node.props.strokeLinecap,
      strokeLinejoin: node.props.strokeLinejoin,
    });
    const stampInk = { fill: 'none', stroke: palette.stamp, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' };
    const sketch = rotate.findByProps({ testID: 'empty-ticket-outline' });
    expect(inkOf(sketch)).toEqual(stampInk);
    expect(sketch.props.d).toBe('M30 34h108v14a8 8 0 0 0 0 16v14H30V64a8 8 0 0 0 0-16z');
    const stubLine = rotate.findByProps({ testID: 'empty-ticket-stub' });
    expect(stubLine.props.d).toBe('M62 30v52');
    expect(stubLine.props.strokeDasharray).toBe('2 3');
    expect(inkOf(stubLine)).toEqual(stampInk);
    const star = rotate.findByProps({ testID: 'empty-ticket-star' });
    expect(star.props.d).toBe('M96 46l3.5 7 7.7 1.1-5.6 5.4 1.3 7.6-6.9-3.6-6.9 3.6 1.3-7.6-5.6-5.4 7.7-1.1z');
    expect(inkOf(star)).toEqual(stampInk);
    expect(rotate.findAll((node: any) => node.props?.testID === 'empty-ticket-ring')).toHaveLength(0);
    expect(rotate.findAll((node: any) => node.props?.testID === 'empty-ticket-mark')).toHaveLength(0);
    const rings = empty.root.findAll((node: any) => node.type === 'Circle');
    expect(rings.map((ring: any) => ({ cx: ring.props.cx, cy: ring.props.cy, r: ring.props.r, ...inkOf(ring) }))).toEqual([
      { cx: 132, cy: 96, r: 10, ...stampInk },
      { cx: 132, cy: 96, r: 3, ...stampInk },
    ]);
    const mark = empty.root.findByProps({ testID: 'empty-ticket-mark' });
    expect(mark.props.d).toBe('M40 98h60');
    expect(mark.props.strokeDasharray).toBe('2 5');
    expect(inkOf(mark)).toEqual(stampInk);
    expect(empty.root.findAll((node: any) => node.type === 'Circle' && node.props.r === 1)).toHaveLength(0);
    expect(empty.root.findAll((node: any) => node.type === 'Icon')).toHaveLength(0);
    expectShareNotch(share.root, palette);
  });
});
