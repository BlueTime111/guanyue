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
  return {
    View: host('View'),
    Text: host('Text'),
    Image: host('Image'),
    Pressable: host('Pressable'),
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

const { DetailTicket, TimelineTicket } = require('@/components/rows');
const { ShareTicket } = require('@/share/ShareTicket');
const { ThemeProvider } = require('@/theme/Theme');
const { darkPalette, lightPalette } = require('@/theme/palette');
const { innerNotchArc, straightSegmentCrosses } = require('@/components/notch');
const { SHARE_CANVAS_WIDTH_PX } = require('@/image');
const { SHARE_NOTCH_RADIUS, SHARE_OUTER_PX, shareTicketOutline } = require('@/share/outline');
const { TEAR_RADIUS } = require('@guanyue/shared');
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

function borderedCard(root: any) {
  return root.findAll((node: any) => {
    if (node.type !== 'View') return false;
    const style = flat(node.props.style);
    return style.borderWidth === 1 && style.overflow === 'hidden' && (style.borderRadius === 12 || style.borderRadius === 10);
  })[0];
}

function inside(node: any, ancestor: any): boolean {
  let current = node.parent;
  while (current) {
    if (current === ancestor) return true;
    current = current.parent;
  }
  return false;
}

function expectTicketNotch(root: any, palette: { bg: string; cardLine: string }) {
  const card = borderedCard(root);
  expect(card).toBeDefined();
  const strokes = root.findAll((node: any) => node.type === 'Path' && node.props.fill === 'none' && node.props.stroke === palette.cardLine);
  const fills = root.findAll((node: any) => node.type === 'Path' && node.props.fill === palette.bg && node.props.stroke === 'none');
  expect(strokes).toHaveLength(2);
  expect(fills).toHaveLength(2);
  const radius = TEAR_RADIUS;
  expect(strokes.map((node: any) => node.props.d).sort()).toEqual(
    [innerNotchArc(radius, 0, radius, 'top'), innerNotchArc(radius, radius, radius, 'bottom')].sort(),
  );
  for (const stroke of strokes) {
    expect(inside(stroke, card)).toBe(false);
    expect(straightSegmentCrosses(stroke.props.d, 0, 0, radius * 2)).toBe(false);
    expect(straightSegmentCrosses(stroke.props.d, radius, 0, radius * 2)).toBe(false);
  }
  const overlays = root.findAll((node: any) => node.type === 'View' && node.props.testID === 'ticket-notch');
  expect(overlays).toHaveLength(2);
  const cardElevation = flat(card.props.style).elevation;
  for (const overlay of overlays) {
    const style = flat(overlay.props.style);
    expect(style.left).toBe(56 - radius + 1);
    expect(overlay.props.pointerEvents).toBe('none');
    expect(style.elevation).toBeGreaterThanOrEqual(cardElevation as number);
    expect(style.zIndex).toBeGreaterThanOrEqual(1);
    expect(style.backgroundColor).toBeUndefined();
    expect(style.borderWidth).toBeUndefined();
    expect(style.borderColor).toBeUndefined();
    expect(style.borderRadius).toBeUndefined();
  }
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
  it.each(['light', 'dark'] as const)('TKT-01 %s 时间线、详情和分享图的描边都不穿过缺口', (scheme) => {
    const palette = scheme === 'dark' ? darkPalette : lightPalette;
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
    expectTicketNotch(timeline.root, palette);
    expectTicketNotch(detail.root, palette);
    expectShareNotch(share.root, palette);
  });
});
